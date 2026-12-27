import datetime as dt

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app import auth
from app.database import Base, get_db
from app.main import app

TODAY = dt.date.today().isoformat()
BASE = {
    "name": "Camisa", "description": "Lino", "category": "Camisas",
    "color": "Blanco", "color_hex": "#ffffff", "price": 1000,
}


CREDENTIALS = {"username": "prueba", "password": "clave-de-prueba"}


@pytest.fixture
def anonymous(tmp_path):
    engine = create_engine(f"sqlite:///{(tmp_path / 'test.db').as_posix()}")
    Base.metadata.create_all(engine)
    session = sessionmaker(engine, expire_on_commit=False)

    def override():
        with session() as db:
            yield db

    with session() as db:
        auth.set_admin(db, **CREDENTIALS)
    auth.limiter.reset()
    app.dependency_overrides[get_db] = override
    # Not used as a context manager: that would run startup against the real database.
    yield TestClient(app)
    app.dependency_overrides.clear()
    engine.dispose()


@pytest.fixture
def client(anonymous):
    assert login(anonymous).status_code == 200
    return anonymous


def login(client, **changes):
    return client.post("/api/login", json=CREDENTIALS | changes)


def create(client, **stock):
    stock = {"S": 10, "M": 10, "L": 10, "XL": 10} | stock
    response = client.post("/api/products", json=BASE | {"initial_stock": stock})
    assert response.status_code == 201
    return response.json()["id"]


def move(client, *lines, date=TODAY):
    keys = ("product_id", "size", "type", "quantity")
    return client.post(
        "/api/movements", json={"date": date, "lines": [dict(zip(keys, x)) for x in lines]}
    )


def stock(client, product_id):
    product = client.get(f"/api/products/{product_id}").json()
    return {s["size"]: s["quantity"] for s in product["sizes"]}


def test_crud(client):
    pid = create(client)
    assert client.get("/api/products").json()[0]["total"] == 40
    assert client.put(f"/api/products/{pid}", json=BASE | {"name": "Blusa"}).json()["name"] == "Blusa"
    assert stock(client, pid)["S"] == 10
    assert client.delete(f"/api/products/{pid}").status_code == 204
    assert client.get("/api/products").json() == []
    assert client.get(f"/api/products/{pid}").status_code == 404
    assert len(client.get("/api/movements", params={"start": TODAY, "end": TODAY}).json()) == 4


@pytest.mark.parametrize("quantity, low", [(0, True), (4, True), (5, False)])
def test_alert_when_any_size_is_below_five(client, quantity, low):
    product = client.get(f"/api/products/{create(client, L=quantity)}").json()
    assert product["low_stock"] is low
    assert [s["size"] for s in product["sizes"] if s["low"]] == (["L"] if low else [])


def test_movements_change_only_their_size(client):
    pid = create(client)
    response = move(client, (pid, "M", "sold", 3), (pid, "M", "discarded", 1), (pid, "S", "received", 5))
    assert response.status_code == 201
    assert stock(client, pid) == {"S": 15, "M": 6, "L": 10, "XL": 10}


def test_overselling_rejects_whole_batch(client):
    pid = create(client)
    assert move(client, (pid, "S", "sold", 2), (pid, "M", "sold", 11)).status_code == 409
    assert stock(client, pid)["S"] == 10
    history = client.get("/api/movements", params={"start": TODAY, "end": TODAY}).json()
    assert {m["type"] for m in history} == {"initial"}


def test_repeated_lines_cannot_oversell(client):
    pid = create(client)
    assert move(client, (pid, "S", "sold", 6), (pid, "S", "discarded", 6)).status_code == 409


def test_units_received_can_be_sold_same_day(client):
    pid = create(client, S=0)
    assert move(client, (pid, "S", "sold", 4), (pid, "S", "received", 6)).status_code == 201
    assert stock(client, pid)["S"] == 2


def test_invalid_input(client):
    pid = create(client)
    tomorrow = (dt.date.today() + dt.timedelta(days=1)).isoformat()
    assert move(client, (pid, "S", "sold", 1), date=tomorrow).status_code == 422
    assert move(client, (pid, "S", "sold", 0)).status_code == 422
    assert move(client, (pid, "XXL", "sold", 1)).status_code == 422
    assert move(client, (999, "S", "sold", 1)).status_code == 404
    assert client.post("/api/products", json=BASE | {"name": "  "}).status_code == 422
    assert client.put(f"/api/products/{pid}", json=BASE | {"initial_stock": {"S": 99}}).status_code == 422


def test_every_inventory_route_needs_login(anonymous):
    public = {"/api/login", "/api/logout", "/api/session"}
    checked = 0
    for path, methods in app.openapi()["paths"].items():
        if path in public:
            continue
        for method in methods:
            url = path.replace("{product_id}", "1")
            assert anonymous.request(method, url).status_code == 401, (method, path)
            checked += 1
    assert checked == 7


def test_login_and_logout(anonymous):
    assert anonymous.get("/api/session").json() == {"username": None}
    response = login(anonymous)
    assert "httponly" in response.headers["set-cookie"].lower()
    assert anonymous.get("/api/session").json() == {"username": "prueba"}
    token = anonymous.cookies["session"]
    assert anonymous.post("/api/logout").status_code == 204
    # The old cookie must be dead on the server too, not just removed from the browser.
    anonymous.cookies.set("session", token)
    assert anonymous.get("/api/products").status_code == 401


def test_wrong_user_and_wrong_password_look_the_same(anonymous):
    wrong_password = login(anonymous, password="otra")
    wrong_user = login(anonymous, username="nadie")
    assert wrong_password.status_code == wrong_user.status_code == 401
    assert wrong_password.json() == wrong_user.json()


def test_session_expires(client, monkeypatch):
    now = auth.time.time()
    monkeypatch.setattr(auth.time, "time", lambda: now + auth.SESSION_SECONDS + 1)
    assert client.get("/api/products").status_code == 401


def test_repeated_failures_block_login(anonymous, monkeypatch):
    for _ in range(auth.MAX_FAILURES):
        assert login(anonymous, password="mala").status_code == 401
    assert login(anonymous).status_code == 429
    now = auth.time.time()
    monkeypatch.setattr(auth.time, "time", lambda: now + auth.BLOCK_SECONDS + 1)
    assert login(anonymous).status_code == 200


def test_changing_password_closes_sessions(client):
    db = next(app.dependency_overrides[get_db]())
    auth.set_admin(db, "prueba", "clave-nueva")
    db.close()
    assert client.get("/api/products").status_code == 401
    assert login(client).status_code == 401
    assert login(client, password="clave-nueva").status_code == 200


def test_history_range_includes_both_ends(client):
    pid = create(client)
    days = [(dt.date.today() - dt.timedelta(days=n)).isoformat() for n in range(5)]
    for day in days[1:]:
        assert move(client, (pid, "S", "sold", 1), date=day).status_code == 201

    def dates(start, end):
        response = client.get("/api/movements", params={"start": start, "end": end})
        return [m["date"] for m in response.json()]

    assert dates(days[3], days[1]) == [days[1], days[2], days[3]]
    assert dates(days[4], days[4]) == [days[4]]
    assert client.get("/api/movements", params={"start": days[1], "end": days[3]}).status_code == 422

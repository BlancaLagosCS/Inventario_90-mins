import datetime as dt

from sqlalchemy import create_engine, text

from app.database import init_db
from tests.test_api import BASE, anonymous, client, create, move  # noqa: F401  (fixtures)


def day(ago: int) -> str:
    return (dt.date.today() - dt.timedelta(days=ago)).isoformat()


def get(client, start, end, path="", **params):
    response = client.get(f"/api/dashboard{path}", params={"start": start, "end": end} | params)
    assert response.status_code == 200
    return response.json()


def test_totals_and_previous_period(client):
    pid = create(client)
    move(client, (pid, "S", "sold", 2), (pid, "M", "sold", 1), (pid, "S", "discarded", 1), date=day(0))
    move(client, (pid, "S", "sold", 3), date=day(6))  # first day of the current week
    move(client, (pid, "L", "sold", 4), date=day(7))  # last day of the previous week
    move(client, (pid, "L", "sold", 1), date=day(14))  # before both
    data = get(client, day(6), day(0))
    assert [data["current"][k] for k in ("income", "sold", "discarded")] == [6000, 6, 1]
    assert data["previous"]["sold"] == 4
    # History starts 14 days ago, so an 8-day period has no complete one before it.
    assert get(client, day(7), day(0))["previous"] is None
    assert data["sold_by_size"] == {"S": 5, "M": 1, "L": 0, "XL": 0}
    assert (data["stock_units"], data["stock_value"]) == (28, 28000)
    row = data["products"][0]
    assert (row["sold"], row["income"], row["discarded"], row["last_sale"]) == (6, 6000, 1, day(0))


def test_price_change_keeps_past_income(client):
    pid = create(client)
    move(client, (pid, "S", "sold", 1))
    client.put(f"/api/products/{pid}", json=BASE | {"price": 5000})
    move(client, (pid, "S", "sold", 1))
    assert get(client, day(0), day(0))["current"]["income"] == 6000


def test_deleted_product_keeps_sales_but_not_stock(client):
    pid = create(client)
    move(client, (pid, "S", "sold", 1))
    client.delete(f"/api/products/{pid}")
    data = get(client, day(0), day(0))
    assert (data["current"]["sold"], data["stock_units"]) == (1, 0)
    assert data["products"][0]["active"] is False
    assert get(client, day(9), day(8))["products"] == []


def test_daily_stock_with_backdated_movements(client):
    pid = create(client)  # 40 units, recorded today
    other = create(client)
    move(client, (pid, "S", "sold", 4), date=day(2))
    move(client, (pid, "S", "received", 1), (pid, "M", "discarded", 2), date=day(1))
    rows = get(client, day(3), day(0), "/daily", product_id=pid)
    assert [r["date"] for r in rows] == [day(3), day(2), day(1), day(0)]
    assert [(r["sold"], r["received"], r["discarded"]) for r in rows] == [(0, 0, 0), (4, 0, 0), (0, 1, 2), (0, 0, 0)]
    # The initial stock counts from the first backdated movement, for all sizes at once.
    assert [r["stock"] for r in rows] == [0, 36, 35, 35]
    assert get(client, day(0), day(0), "/daily")[0]["stock"] == 75
    client.delete(f"/api/products/{other}")
    assert get(client, day(0), day(0), "/daily")[0]["stock"] == 35


def test_forecast_needs_a_week_of_history(client):
    pid = create(client)
    move(client, (pid, "S", "sold", 5), date=day(5))
    assert get(client, day(0), day(0))["forecast"] == []
    move(client, (pid, "M", "sold", 2), date=day(9))  # history is now 10 days
    rows = get(client, day(0), day(0))["forecast"]
    # S: 5 left at 0.5 a day. M: 8 left at 0.2 a day.
    assert [(r["size"], r["days_left"]) for r in rows] == [("S", 10), ("M", 40)]


def test_invalid_periods(client):
    for start, end in ((day(0), day(1)), (day(400), day(0))):
        for path in ("", "/daily"):
            params = {"start": start, "end": end}
            assert client.get(f"/api/dashboard{path}", params=params).status_code == 422


def test_old_database_is_upgraded(tmp_path):
    engine = create_engine(f"sqlite:///{(tmp_path / 'old.db').as_posix()}")
    init_db(engine)
    with engine.begin() as c:
        for column in ("movements DROP COLUMN unit_price", "movements DROP COLUMN unit_cost", "products DROP COLUMN cost"):
            c.execute(text(f"ALTER TABLE {column}"))
        c.execute(text("INSERT INTO products VALUES (1, 'Camisa', '', 'Camisas', 'Azul', '#0000ff', 990, 1)"))
        c.execute(text("INSERT INTO product_sizes VALUES (1, 1, 'S', 5)"))
        for kind in ("initial", "sold", "discarded", "received"):
            c.execute(
                text("INSERT INTO movements (product_size_id, type, quantity, date, note) VALUES (1, :k, 1, '2026-01-01', '')"),
                {"k": kind},
            )
    init_db(engine)
    with engine.begin() as c:
        c.execute(text("UPDATE products SET price = 5000"))
    init_db(engine)  # repeating it must not touch prices already saved
    with engine.connect() as c:
        rows = dict(c.execute(text("SELECT type, unit_price FROM movements")).all())
    assert rows == {"initial": None, "sold": 990, "discarded": 990, "received": None}
    engine.dispose()


def test_cost_change_keeps_past_profit(client):
    pid = create(client)
    client.put(f"/api/products/{pid}", json=BASE | {"cost": 400})
    move(client, (pid, "S", "sold", 2), (pid, "S", "discarded", 1))
    client.put(f"/api/products/{pid}", json=BASE | {"cost": 700})
    move(client, (pid, "S", "sold", 1))
    data = get(client, day(0), day(0))
    for figures in (data["current"], data["products"][0]):
        assert (figures["income"], figures["profit"], figures["discarded_cost"]) == (3000, 1021, 400)  # 3000 / 1.19 - 1500
    assert (data["stock_cost"], data["stock_value"]) == (36 * 700, 36 * 1000)


def test_unknown_cost_is_left_out_and_counted(client):
    known, unknown = create(client), create(client)
    client.put(f"/api/products/{known}", json=BASE | {"cost": 0})  # zero is a known cost
    move(client, (unknown, "S", "sold", 3), (unknown, "S", "discarded", 1))
    current = get(client, day(0), day(0))["current"]
    assert (current["profit"], current["discarded_cost"]) == (None, None)
    move(client, (known, "S", "sold", 1))
    data = get(client, day(0), day(0))
    current = data["current"]
    assert (current["income"], current["profit"], current["net_income"]) == (4000, 840, 840)  # 1000 / 1.19
    assert (current["sold_without_cost"], current["discarded_without_cost"], data["stock_without_cost"]) == (1, 1, 1)
    assert data["stock_cost"] == 0


def test_first_cost_applies_to_earlier_movements_of_that_product_only(client):
    pid, other = create(client), create(client)
    move(client, (pid, "S", "sold", 2), (other, "S", "sold", 1))
    client.put(f"/api/products/{pid}", json=BASE | {"cost": 600})
    data = get(client, day(0), day(0))
    assert data["current"]["profit"] == 481  # 2000 / 1.19 - 1200
    assert {p["id"]: p["profit"] for p in data["products"]} == {pid: 481, other: None}
    assert client.put(f"/api/products/{pid}", json=BASE | {"cost": -1}).status_code == 422


def test_amounts_are_whole_pesos(client):
    for field in ("price", "cost"):
        assert client.post("/api/products", json=BASE | {field: 24.99}).status_code == 422
        assert client.post("/api/products", json=BASE | {field: 24990}).status_code == 201

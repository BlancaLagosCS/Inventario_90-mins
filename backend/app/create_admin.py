"""Create the admin or change their password: python -m app.create_admin"""

from getpass import getpass

from .auth import set_admin
from .database import Base, SessionLocal, engine


def main() -> None:
    username = input("Nombre de usuario: ").strip()
    if not 1 <= len(username) <= 60:
        raise SystemExit("El nombre de usuario debe tener entre 1 y 60 caracteres.")
    password = getpass("Clave (no se muestra al escribir): ")
    if not 8 <= len(password) <= 200:
        raise SystemExit("La clave debe tener entre 8 y 200 caracteres.")
    if getpass("Repite la clave: ") != password:
        raise SystemExit("Las claves no coinciden.")
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        set_admin(db, username, password)
    print(f"Usuario {username} guardado.")


if __name__ == "__main__":
    main()

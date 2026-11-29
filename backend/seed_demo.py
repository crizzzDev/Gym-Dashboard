"""Carga 8 entrenadores de demostración con su horario semanal.

Uso (desde la carpeta backend):  python seed_demo.py --confirmar

Cada entrenador recibe una contraseña aleatoria que se muestra UNA vez al final.
No lo ejecutes en producción: son cuentas de ejemplo. Sirve para ver el panel con datos;
los entrenadores reales entran por invitación.
"""
import secrets
import sys

from app.database import Base, SessionLocal, engine
from app.models import ROLE_TRAINER, Shift, TrainerProfile, User
from app.security import hash_password
from roster import DEMO_TRAINERS, DEMO_USERNAMES, build_roster


def main() -> None:
    if "--confirmar" not in sys.argv:
        raise SystemExit("Esto crea cuentas de ejemplo. Repite el comando con --confirmar si es lo que quieres.")
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        if db.query(Shift).count():
            raise SystemExit("Ya hay turnos cargados; no se toca nada.")
        ids, created = {}, []
        for index, (name, email, specialties) in enumerate(DEMO_TRAINERS):
            user = db.query(User).filter(User.email == email).first()
            if user is None:
                password = secrets.token_urlsafe(9)
                user = User(name=name, email=email, username=DEMO_USERNAMES[index], password_hash=hash_password(password), role=ROLE_TRAINER)
                db.add(user)
                db.flush()
                created.append((DEMO_USERNAMES[index], password))
            if db.get(TrainerProfile, user.id) is None:
                db.add(TrainerProfile(user_id=user.id, specialties=",".join(specialties)))
            ids[index] = user.id
        for s in build_roster():
            db.add(Shift(user_id=ids[s["trainer"]], weekday=s["weekday"], block=s["block"], post=s["post"]))
        db.commit()
    finally:
        db.close()
    print("Listo: 8 entrenadores y su horario semanal.")
    for username, password in created:
        print(f"  usuario: {username}  contraseña: {password}")


if __name__ == "__main__":
    main()

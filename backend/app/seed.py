import os

from sqlalchemy.orm import Session

from datetime import datetime, timedelta

from .billing import add_months, price_for, today_local
from .models import InventoryItem, Member, Payment, Program, User


SEED_MEMBERS = [
    {"initials": "LC", "color": "#e94560", "name": "Laura Castro",     "email": "laura@gmail.com",  "plan_tier": "Premium", "plan_activity": "CrossFit", "active": True,  "date": "12/01/25"},
    {"initials": "JR", "color": "#0891b2", "name": "Juan Rodríguez",   "email": "juan@gmail.com",   "plan_tier": "Básico",  "plan_activity": "Pesas",    "active": True,  "date": "03/03/25"},
    {"initials": "AM", "color": "#059669", "name": "Andrés Mejía",     "email": "andres@gmail.com", "plan_tier": "Premium", "plan_activity": "Spinning", "active": False, "date": "18/11/24"},
    {"initials": "VG", "color": "#d97706", "name": "Valentina Gómez",  "email": "vale@gmail.com",   "plan_tier": "Premium", "plan_activity": "Yoga",     "active": True,  "date": "05/02/25"},
    {"initials": "DR", "color": "#7c3aed", "name": "Diego Ruiz",       "email": "diego@gmail.com",  "plan_tier": "Básico",  "plan_activity": "Cardio",   "active": False, "date": "22/09/24"},
    {"initials": "SM", "color": "#be123c", "name": "Sofía Martínez",   "email": "sofia@gmail.com",  "plan_tier": "Premium", "plan_activity": "Pilates",  "active": True,  "date": "30/04/25"},
    {"initials": "CT", "color": "#e94560", "name": "Camilo Torres", "email": "camilo@gmail.com", "plan_tier": "Básico", "plan_activity": "Pesas", "active": True, "date": "14/02/25"},
    {"initials": "DP", "color": "#0891b2", "name": "Daniela Parra", "email": "daniela@gmail.com", "plan_tier": "Premium", "plan_activity": "Zumba", "active": True, "date": "09/03/25"},
    {"initials": "MV", "color": "#059669", "name": "Mateo Vargas", "email": "mateo@gmail.com", "plan_tier": "Básico", "plan_activity": "Funcional", "active": True, "date": "21/01/25"},
    {"initials": "IC", "color": "#d97706", "name": "Isabella Cano", "email": "isabella@gmail.com", "plan_tier": "Premium", "plan_activity": "Pilates", "active": True, "date": "02/05/25"},
    {"initials": "SR", "color": "#7c3aed", "name": "Santiago Rojas", "email": "santiago@gmail.com", "plan_tier": "Premium", "plan_activity": "CrossFit", "active": True, "date": "17/12/24"},
    {"initials": "MD", "color": "#be123c", "name": "Mariana Duque", "email": "mariana@gmail.com", "plan_tier": "Básico", "plan_activity": "Yoga", "active": False, "date": "11/08/24"},
    {"initials": "FO", "color": "#e94560", "name": "Felipe Ospina", "email": "felipe@gmail.com", "plan_tier": "Premium", "plan_activity": "Spinning", "active": True, "date": "28/02/25"},
    {"initials": "NH", "color": "#0891b2", "name": "Natalia Herrera", "email": "natalia@gmail.com", "plan_tier": "Básico", "plan_activity": "Cardio", "active": True, "date": "06/04/25"},
    {"initials": "EG", "color": "#059669", "name": "Esteban Giraldo", "email": "esteban@gmail.com", "plan_tier": "Premium", "plan_activity": "Pesas", "active": True, "date": "19/03/25"},
    {"initials": "PZ", "color": "#d97706", "name": "Paula Zapata", "email": "paula@gmail.com", "plan_tier": "Básico", "plan_activity": "Zumba", "active": True, "date": "25/05/25"},
    {"initials": "NA", "color": "#7c3aed", "name": "Nicolás Arango", "email": "nicolas@gmail.com", "plan_tier": "Premium", "plan_activity": "Funcional", "active": False, "date": "03/10/24"},
    {"initials": "JM", "color": "#be123c", "name": "Juliana Mesa", "email": "juliana@gmail.com", "plan_tier": "Premium", "plan_activity": "Yoga", "active": True, "date": "13/04/25"},
    {"initials": "KS", "color": "#e94560", "name": "Kevin Salazar", "email": "kevin@gmail.com", "plan_tier": "Básico", "plan_activity": "CrossFit", "active": True, "date": "08/02/25"},
    {"initials": "CB", "color": "#0891b2", "name": "Carolina Betancur", "email": "carolina@gmail.com", "plan_tier": "Premium", "plan_activity": "Pilates", "active": True, "date": "20/05/25"},
]


SEED_PROGRAMS = [
    {"logo": "CF", "color": "#e94560", "name": "CrossFit Élite",       "members_csv": "A,B,C", "budget": "$2,800,000", "completion": 80},
    {"logo": "YO", "color": "#059669", "name": "Yoga & Meditación",    "members_csv": "D,E",   "budget": "$950,000",   "completion": 60},
    {"logo": "SP", "color": "#0891b2", "name": "Spinning Pro",         "members_csv": "F,G,H", "budget": "$1,200,000", "completion": 100},
    {"logo": "PL", "color": "#7c3aed", "name": "Pilates Reforma",      "members_csv": "I,J",   "budget": "$800,000",   "completion": 45},
    {"logo": "BO", "color": "#d97706", "name": "Boxeo Funcional",      "members_csv": "K",     "budget": "$1,500,000", "completion": 30},
    {"logo": "NA", "color": "#0891b2", "name": "Natación Adultos",     "members_csv": "L,M",   "budget": "No asignado","completion": 10},
]


# (nombre, categoría, cantidad, mínimo, estado, nota)
SEED_INVENTORY = [
    ("Caminadora", "maquina", 6, 0, "ok", None),
    ("Bicicleta de spinning", "maquina", 15, 0, "ok", None),
    ("Elíptica", "maquina", 4, 0, "mantenimiento", "Revisión de la banda, vuelve el jueves"),
    ("Prensa de piernas", "maquina", 2, 0, "danado", "Cable de tensión roto, esperando repuesto"),
    ("Rack de sentadillas", "maquina", 3, 0, "ok", None),
    ("Mancuernas (par)", "accesorio", 24, 10, "ok", None),
    ("Colchonetas de yoga", "accesorio", 18, 20, "ok", "Faltan para la clase de 15 personas"),
    ("Bandas elásticas", "accesorio", 30, 10, "ok", None),
    ("Proteína en polvo (bolsa)", "suplemento", 5, 6, "ok", "Pedir al proveedor"),
    ("Creatina (frasco)", "suplemento", 12, 4, "ok", None),
    ("Agua (botella)", "suplemento", 80, 40, "ok", None),
    ("Toallas", "accesorio", 40, 25, "ok", None),
]

# Días que le quedan de membresía a cada miembro de ejemplo (negativo = vencida).
SEED_DAYS_LEFT = [20, 4, -12, 18, -35, 9, 2, 26, 15, 22, -3, 11, 6, 28, 13, -8, 17, 24, 1, 30]


def demo_mode() -> bool:
    """DEMO_MODE=1 activa los datos de ejemplo (para demos y desarrollo)."""
    return os.environ.get("DEMO_MODE", "").strip().lower() in ("1", "true", "yes", "si", "sí")


def seed_demo_if_fresh(db: Session) -> None:
    """Siembra los datos de ejemplo solo si DEMO_MODE está activo y la base es nueva.

    "Nueva" = todavía no existe ninguna cuenta. Así, cuando alguien ya usó el sistema y
    vacía la lista de miembros, un reinicio no vuelve a llenarla con datos de ejemplo.
    """
    if not demo_mode() or db.query(User).count() > 0:
        return
    seed_if_empty(db)


def seed_if_empty(db: Session) -> None:
    if db.query(Member).count() == 0:
        today = today_local()
        members = [Member(**m) for m in SEED_MEMBERS]
        for m, left in zip(members, SEED_DAYS_LEFT):
            m.paid_until = (today + timedelta(days=left)).isoformat()
        db.add_all(members)
        db.flush()
        for m in members:  # un pago de ejemplo por miembro, el más reciente hace 1-3 semanas
            left = SEED_DAYS_LEFT[m.id - 1] if m.id - 1 < len(SEED_DAYS_LEFT) else 10
            db.add(Payment(member_id=m.id, amount=price_for(m.plan_tier), months=1, method="efectivo",
                           covers_until=m.paid_until, paid_on=datetime.utcnow() - timedelta(days=max(0, 30 - left))))
    if db.query(Program).count() == 0:
        db.add_all([Program(**p) for p in SEED_PROGRAMS])
    if db.query(InventoryItem).count() == 0:
        db.add_all([InventoryItem(name=n, category=c, qty=q, min_qty=m, status=st, notes=nt) for n, c, q, m, st, nt in SEED_INVENTORY])
    db.commit()

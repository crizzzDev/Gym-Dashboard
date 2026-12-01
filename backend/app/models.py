from sqlalchemy import Column, Integer, String, Boolean, DateTime, Float, ForeignKey, UniqueConstraint
from .database import Base
from .security import utcnow


class Member(Base):
    __tablename__ = "members"

    id = Column(Integer, primary_key=True, index=True)
    initials = Column(String(4), nullable=False)
    color = Column(String(16), nullable=False)
    name = Column(String(120), nullable=False, index=True)
    email = Column(String(160), nullable=False, unique=True, index=True)
    plan_tier = Column(String(40), nullable=False, default="Básico")
    plan_activity = Column(String(40), nullable=False, default="General")
    active = Column(Boolean, nullable=False, default=True)
    date = Column(String(10), nullable=False)
    # Último día cubierto por la membresía (AAAA-MM-DD). Vacío = nunca ha pagado.
    paid_until = Column(String(10), nullable=True)


class Program(Base):
    __tablename__ = "programs"

    id = Column(Integer, primary_key=True, index=True)
    logo = Column(String(4), nullable=False)
    color = Column(String(16), nullable=False)
    name = Column(String(120), nullable=False)
    members_csv = Column(String(120), nullable=False, default="")
    budget = Column(String(40), nullable=False)
    completion = Column(Integer, nullable=False, default=0)


# Roles de las cuentas que pueden entrar al sistema.
ROLE_OWNER = "owner"      # administrador del gimnasio: todo
ROLE_TRAINER = "trainer"  # entrenador: miembros y consulta; sin configuración ni borrados
ROLE_MEMBER = "member"    # miembro del gym: reservado para la app de usuarios (segunda parte)


class User(Base):
    """Cuenta con acceso al sistema (no es lo mismo que un Member, que es el perfil del cliente)."""
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    email = Column(String(160), nullable=False, unique=True, index=True)
    # Los entrenadores entran con "Trainer" + 3 últimos dígitos de la cédula (p. ej. Trainer646); el administrador, con su correo.
    username = Column(String(20), nullable=True, unique=True, index=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(16), nullable=False, default=ROLE_TRAINER)
    active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime, nullable=False, default=utcnow)


class SessionToken(Base):
    """Sesión iniciada. Se guarda solo el hash del token que viaja en la cookie."""
    __tablename__ = "sessions"

    id = Column(Integer, primary_key=True)
    token_hash = Column(String(64), nullable=False, unique=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    expires_at = Column(DateTime, nullable=False)
    created_at = Column(DateTime, nullable=False, default=utcnow)


class Invitation(Base):
    """Invitación de un solo uso para que un entrenador cree su cuenta."""
    __tablename__ = "invitations"

    id = Column(Integer, primary_key=True)
    email = Column(String(160), nullable=False, index=True)
    name = Column(String(120), nullable=True)
    username = Column(String(20), nullable=True)  # usuario que tendrá al aceptar (Trainer + 3 dígitos)
    role = Column(String(16), nullable=False, default=ROLE_TRAINER)
    token_hash = Column(String(64), nullable=False, unique=True, index=True)
    invited_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    expires_at = Column(DateTime, nullable=False)
    accepted_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, nullable=False, default=utcnow)


class TrainerProfile(Base):
    """Datos propios del entrenador (hoy solo sus especialidades, separadas por coma)."""
    __tablename__ = "trainer_profiles"

    user_id = Column(Integer, ForeignKey("users.id"), primary_key=True)
    specialties = Column(String(160), nullable=False, default="")


class Shift(Base):
    """Un turno de 6 h: quién cubre qué área (post) un día y bloque dados. Uno por área y bloque."""
    __tablename__ = "shifts"
    __table_args__ = (UniqueConstraint("weekday", "block", "post", name="uq_shift_slot"),)

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    weekday = Column(Integer, nullable=False)       # 0 = lunes ... 5 = sábado
    block = Column(String(2), nullable=False)        # "am" 06:00-12:00 · "pm" 12:00-18:00
    post = Column(String(12), nullable=False)        # área: pesas | crossfit | pilates | yoga | cardio | spinning...


class SwapRequest(Base):
    """Un entrenador pide que lo cubran en un turno concreto (fecha + bloque + área). El administrador decide."""
    __tablename__ = "swap_requests"

    id = Column(Integer, primary_key=True)
    requester_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    class_date = Column(String(10), nullable=False, index=True)  # AAAA-MM-DD
    block = Column(String(2), nullable=False)
    post = Column(String(12), nullable=False)
    cover_id = Column(Integer, ForeignKey("users.id"), nullable=True)  # quien cubre (propuesto o elegido al aprobar)
    reason = Column(String(200), nullable=True)
    status = Column(String(10), nullable=False, default="pending")  # pending | approved | rejected | cancelled
    created_at = Column(DateTime, nullable=False, default=utcnow)
    decided_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    decided_at = Column(DateTime, nullable=True)


class MemberNote(Base):
    """Nota del equipo sobre un miembro: evolución, lesión, medidas…"""
    __tablename__ = "member_notes"

    id = Column(Integer, primary_key=True)
    member_id = Column(Integer, ForeignKey("members.id", ondelete="CASCADE"), nullable=False, index=True)
    author_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    kind = Column(String(12), nullable=False, default="nota")  # evolucion | lesion | medidas | nota
    text = Column(String(1000), nullable=False)
    weight_kg = Column(Float, nullable=True)
    created_at = Column(DateTime, nullable=False, default=utcnow, index=True)


class Reservation(Base):
    """Cupo de un miembro en una clase (fecha + bloque + área). 'waitlist' = en lista de espera."""
    __tablename__ = "reservations"
    __table_args__ = (UniqueConstraint("member_id", "class_date", "block", "area", name="uq_reservation"),)

    id = Column(Integer, primary_key=True)
    member_id = Column(Integer, ForeignKey("members.id", ondelete="CASCADE"), nullable=False, index=True)
    class_date = Column(String(10), nullable=False, index=True)  # AAAA-MM-DD
    block = Column(String(2), nullable=False)
    area = Column(String(12), nullable=False)
    status = Column(String(8), nullable=False, default="confirmed")  # confirmed | waitlist
    created_at = Column(DateTime, nullable=False, default=utcnow)
    by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)


class Attendance(Base):
    """Entrada de un miembro al gimnasio (check-in en recepción)."""
    __tablename__ = "attendance"

    id = Column(Integer, primary_key=True)
    member_id = Column(Integer, ForeignKey("members.id", ondelete="CASCADE"), nullable=False, index=True)
    checked_in_at = Column(DateTime, nullable=False, default=utcnow, index=True)
    by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)


class Payment(Base):
    """Pago de membresía registrado por el administrador."""
    __tablename__ = "payments"

    id = Column(Integer, primary_key=True)
    member_id = Column(Integer, ForeignKey("members.id", ondelete="CASCADE"), nullable=False, index=True)
    amount = Column(Integer, nullable=False)  # pesos colombianos
    months = Column(Integer, nullable=False, default=1)
    method = Column(String(16), nullable=False, default="efectivo")
    paid_on = Column(DateTime, nullable=False, default=utcnow, index=True)
    covers_until = Column(String(10), nullable=False)
    by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)


class InventoryItem(Base):
    """Máquinas, suplementos y accesorios del gimnasio."""
    __tablename__ = "inventory_items"

    id = Column(Integer, primary_key=True)
    name = Column(String(80), nullable=False)
    category = Column(String(12), nullable=False)  # maquina | suplemento | accesorio
    qty = Column(Integer, nullable=False, default=1)
    min_qty = Column(Integer, nullable=False, default=0)  # por debajo (o igual) se avisa de stock bajo
    status = Column(String(14), nullable=False, default="ok")  # ok | mantenimiento | danado
    notes = Column(String(200), nullable=True)
    updated_at = Column(DateTime, nullable=False, default=utcnow)


class AuditLog(Base):
    """Registro de quién hizo qué (solo lo ve el administrador)."""
    __tablename__ = "audit_log"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    user_name = Column(String(120), nullable=False)  # copia del nombre: el registro sobrevive si borran la cuenta
    action = Column(String(40), nullable=False)
    detail = Column(String(300), nullable=True)
    created_at = Column(DateTime, nullable=False, default=utcnow, index=True)

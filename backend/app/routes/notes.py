"""Notas del equipo sobre cada miembro (evolución, lesiones, medidas)."""
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..billing import to_local
from ..database import get_db
from ..deps import require_staff
from ..models import ROLE_OWNER, Member, MemberNote, User

router = APIRouter(prefix="/members/{member_id}/notes", tags=["notes"])

KINDS = ("nota", "evolucion", "lesion", "medidas")


class NoteIn(BaseModel):
    kind: str = "nota"
    text: str = Field(..., min_length=1, max_length=1000)
    weight_kg: Optional[float] = Field(None, ge=20, le=400)


def _member_or_404(db: Session, member_id: int) -> Member:
    m = db.get(Member, member_id)
    if m is None:
        raise HTTPException(status_code=404, detail="Miembro no encontrado")
    return m


def _out(n: MemberNote, authors: dict) -> dict:
    return {
        "id": n.id, "kind": n.kind, "text": n.text, "weight_kg": n.weight_kg,
        "author": authors.get(n.author_id, "(eliminado)"), "author_id": n.author_id,
        "created_at": to_local(n.created_at).strftime("%d/%m/%Y %H:%M"),
    }


@router.get("")
def list_notes(member_id: int, db: Session = Depends(get_db), _user: User = Depends(require_staff)):
    _member_or_404(db, member_id)
    notes = db.query(MemberNote).filter(MemberNote.member_id == member_id).order_by(MemberNote.id.desc()).limit(200).all()
    authors = {u.id: u.name for u in db.query(User).filter(User.id.in_({n.author_id for n in notes})).all()} if notes else {}
    return [_out(n, authors) for n in notes]


@router.post("", status_code=201)
def add_note(member_id: int, payload: NoteIn, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    _member_or_404(db, member_id)
    if payload.kind not in KINDS:
        raise HTTPException(status_code=422, detail="Tipo de nota no válido")
    text = payload.text.strip()
    if not text:
        raise HTTPException(status_code=422, detail="Escribe la nota")
    note = MemberNote(member_id=member_id, author_id=user.id, kind=payload.kind, text=text, weight_kg=payload.weight_kg)
    db.add(note)
    db.commit()
    db.refresh(note)
    return _out(note, {user.id: user.name})


@router.delete("/{note_id}", status_code=204)
def delete_note(member_id: int, note_id: int, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    note = db.query(MemberNote).filter(MemberNote.id == note_id, MemberNote.member_id == member_id).first()
    if note is None:
        raise HTTPException(status_code=404, detail="Nota no encontrada")
    if user.role != ROLE_OWNER and note.author_id != user.id:
        raise HTTPException(status_code=403, detail="Solo el administrador o quien la escribió puede borrarla")
    db.delete(note)
    db.commit()
    return Response(status_code=204)

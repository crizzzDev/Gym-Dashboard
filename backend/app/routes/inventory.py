"""Inventario: máquinas, suplementos y accesorios."""
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .. import audit
from ..database import get_db
from ..deps import require_owner, require_staff
from ..models import InventoryItem, User
from ..security import utcnow

router = APIRouter(prefix="/inventory", tags=["inventory"])

CATEGORIES = ("maquina", "suplemento", "accesorio")
STATUSES = ("ok", "mantenimiento", "danado")


class ItemIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    category: str
    qty: int = Field(1, ge=0, le=9999)
    min_qty: int = Field(0, ge=0, le=9999)
    status: str = "ok"
    notes: Optional[str] = Field(None, max_length=200)


class ItemPatch(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=80)
    qty: Optional[int] = Field(None, ge=0, le=9999)
    min_qty: Optional[int] = Field(None, ge=0, le=9999)
    status: Optional[str] = None
    notes: Optional[str] = Field(None, max_length=200)


def _out(i: InventoryItem) -> dict:
    return {
        "id": i.id, "name": i.name, "category": i.category, "qty": i.qty, "min_qty": i.min_qty,
        "status": i.status, "notes": i.notes, "low": i.qty <= i.min_qty and i.category != "maquina",
    }


@router.get("")
def list_items(db: Session = Depends(get_db), _user: User = Depends(require_staff)):
    return [_out(i) for i in db.query(InventoryItem).order_by(InventoryItem.category, InventoryItem.name).all()]


@router.post("", status_code=201)
def create_item(payload: ItemIn, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    if payload.category not in CATEGORIES or payload.status not in STATUSES:
        raise HTTPException(status_code=422, detail="Categoría o estado no válido")
    item = InventoryItem(name=payload.name.strip(), category=payload.category, qty=payload.qty,
                         min_qty=payload.min_qty, status=payload.status, notes=(payload.notes or "").strip() or None)
    if not item.name:
        raise HTTPException(status_code=422, detail="Escribe el nombre")
    db.add(item)
    audit.record(db, user, "inventario.crear", f"{item.name} ({item.category}, {item.qty})")
    db.commit()
    db.refresh(item)
    return _out(item)


@router.patch("/{item_id}")
def update_item(item_id: int, payload: ItemPatch, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    item = db.get(InventoryItem, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Artículo no encontrado")
    changes = []
    if payload.name is not None and payload.name.strip():
        item.name = payload.name.strip()
    if payload.qty is not None and payload.qty != item.qty:
        changes.append(f"cantidad {item.qty}→{payload.qty}")
        item.qty = payload.qty
    if payload.min_qty is not None:
        item.min_qty = payload.min_qty
    if payload.status is not None:
        if payload.status not in STATUSES:
            raise HTTPException(status_code=422, detail="Estado no válido")
        if payload.status != item.status:
            changes.append(f"estado {item.status}→{payload.status}")
        item.status = payload.status
    if payload.notes is not None:
        item.notes = payload.notes.strip() or None
    item.updated_at = utcnow()
    if changes:
        audit.record(db, user, "inventario.editar", f"{item.name}: " + ", ".join(changes))
    db.commit()
    db.refresh(item)
    return _out(item)


@router.delete("/{item_id}", status_code=204)
def delete_item(item_id: int, db: Session = Depends(get_db), user: User = Depends(require_owner)):
    item = db.get(InventoryItem, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Artículo no encontrado")
    audit.record(db, user, "inventario.borrar", item.name)
    db.delete(item)
    db.commit()
    return Response(status_code=204)

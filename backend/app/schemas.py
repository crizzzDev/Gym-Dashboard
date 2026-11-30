from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator

# Validación simple de email, sin dependencias extra (email-validator).
EMAIL_PATTERN = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"
HEX_COLOR_PATTERN = r"^#[0-9a-fA-F]{6}$"


def _clean_name(v: Optional[str]) -> Optional[str]:
    if v is None:
        return v
    v = v.strip()
    if not v:
        raise ValueError("El nombre no puede estar vacío")
    return v


def _clean_email(v: Optional[str]) -> Optional[str]:
    return v.strip().lower() if v is not None else v


def _check_plan(v: Optional[List[str]]) -> Optional[List[str]]:
    if v is None:
        return v
    if len(v) > 2:
        raise ValueError("plan debe tener como máximo 2 elementos: [plan, disciplina]")
    return [p.strip()[:40] for p in v]


class MemberBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    email: str = Field(..., max_length=160, pattern=EMAIL_PATTERN)
    plan: List[str] = Field(default_factory=lambda: ["Básico", "General"])
    active: bool = True

    @field_validator("name")
    @classmethod
    def _v_name(cls, v: str) -> str:
        return _clean_name(v)

    @field_validator("email")
    @classmethod
    def _v_email(cls, v: str) -> str:
        return _clean_email(v)

    @field_validator("plan")
    @classmethod
    def _v_plan(cls, v: List[str]) -> List[str]:
        return _check_plan(v)


class MemberCreate(MemberBase):
    initials: Optional[str] = Field(None, max_length=4)
    color: Optional[str] = Field(None, pattern=HEX_COLOR_PATTERN)
    date: Optional[str] = Field(None, max_length=10)


class MemberUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=120)
    email: Optional[str] = Field(None, max_length=160, pattern=EMAIL_PATTERN)
    plan: Optional[List[str]] = None
    active: Optional[bool] = None

    @field_validator("name")
    @classmethod
    def _v_name(cls, v: Optional[str]) -> Optional[str]:
        return _clean_name(v)

    @field_validator("email")
    @classmethod
    def _v_email(cls, v: Optional[str]) -> Optional[str]:
        return _clean_email(v)

    @field_validator("plan")
    @classmethod
    def _v_plan(cls, v: Optional[List[str]]) -> Optional[List[str]]:
        return _check_plan(v)


class MemberOut(BaseModel):
    id: int
    initials: str
    color: str
    name: str
    email: str
    plan: List[str]
    active: bool
    date: str
    code: Optional[str] = None
    paid_until: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class ProgramBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    logo: Optional[str] = Field(None, max_length=4)
    color: Optional[str] = Field(None, pattern=HEX_COLOR_PATTERN)
    members: List[str] = Field(default_factory=list)
    budget: str = Field("No asignado", max_length=40)
    completion: int = Field(0, ge=0, le=100)


class ProgramCreate(ProgramBase):
    pass


class ProgramUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=120)
    logo: Optional[str] = Field(None, max_length=4)
    color: Optional[str] = Field(None, pattern=HEX_COLOR_PATTERN)
    members: Optional[List[str]] = None
    budget: Optional[str] = Field(None, max_length=40)
    completion: Optional[int] = Field(None, ge=0, le=100)


class ProgramOut(BaseModel):
    id: int
    logo: str
    color: str
    name: str
    members: List[str]
    budget: Optional[str] = None  # los entrenadores no lo ven: llega vacío
    completion: int

    model_config = ConfigDict(from_attributes=True)


class StatsOut(BaseModel):
    total_members: int
    active_members: int
    inactive_members: int
    total_programs: int
    avg_completion: float

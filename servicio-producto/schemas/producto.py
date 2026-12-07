import math
import re
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator

DANGEROUS_PATTERN = re.compile(r"<[^>]*>|javascript:|on\w+\s*=|[\x00-\x1f\x7f]", re.IGNORECASE)


def _sanitize_text(value: str, field_name: str) -> str:
    cleaned = " ".join(value.strip().split())
    if not cleaned:
        raise ValueError(f"El campo '{field_name}' no puede estar vacío.")
    if DANGEROUS_PATTERN.search(cleaned):
        raise ValueError(
            f"El campo '{field_name}' contiene etiquetas HTML o caracteres no permitidos."
        )
    return cleaned


class ProductoCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    nombre: str = Field(..., min_length=2, max_length=20)
    descripcion: str = Field(..., min_length=3, max_length=255)
    precio: float = Field(..., ge=0, le=1_000_000)
    stock: int = Field(..., ge=0, le=1_000_000)

    @field_validator("nombre")
    @classmethod
    def validar_nombre(cls, v: str) -> str:
        cleaned = _sanitize_text(v, "nombre")
        if len(cleaned) < 2 or len(cleaned) > 20:
            raise ValueError("El nombre debe tener entre 2 y 20 caracteres.")
        return cleaned

    @field_validator("descripcion")
    @classmethod
    def validar_descripcion(cls, v: str) -> str:
        cleaned = _sanitize_text(v, "descripcion")
        if len(cleaned) < 3 or len(cleaned) > 255:
            raise ValueError("La descripción debe tener entre 3 y 255 caracteres.")
        return cleaned

    @field_validator("precio")
    @classmethod
    def validar_precio(cls, v: float) -> float:
        if not math.isfinite(v):
            raise ValueError("El precio debe ser un número finito válido.")
        return round(v, 2)


class ProductoUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    nombre: Optional[str] = Field(None, min_length=2, max_length=20)
    descripcion: Optional[str] = Field(None, min_length=3, max_length=255)
    precio: Optional[float] = Field(None, ge=0, le=1_000_000)
    stock: Optional[int] = Field(None, ge=0, le=1_000_000)

    @field_validator("nombre")
    @classmethod
    def validar_nombre(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = _sanitize_text(v, "nombre")
        if len(cleaned) < 2 or len(cleaned) > 20:
            raise ValueError("El nombre debe tener entre 2 y 20 caracteres.")
        return cleaned

    @field_validator("descripcion")
    @classmethod
    def validar_descripcion(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = _sanitize_text(v, "descripcion")
        if len(cleaned) < 3 or len(cleaned) > 255:
            raise ValueError("La descripción debe tener entre 3 y 255 caracteres.")
        return cleaned

    @field_validator("precio")
    @classmethod
    def validar_precio(cls, v: Optional[float]) -> Optional[float]:
        if v is None:
            return None
        if not math.isfinite(v):
            raise ValueError("El precio debe ser un número finito válido.")
        return round(v, 2)


class Producto(BaseModel):
    codigo: int
    nombre: str
    descripcion: str
    precio: float
    stock: int

    model_config = ConfigDict(from_attributes=True)

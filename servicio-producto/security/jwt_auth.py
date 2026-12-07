import base64
import hashlib
import hmac
import json
import os
import time
from dataclasses import dataclass
from typing import Optional

from fastapi import Depends, Header, HTTPException, status

JWT_ISSUER = os.getenv("JWT_ISSUER", "actu2as-api-gateway")


@dataclass(frozen=True)
class AuthUser:
    username: str
    role: str
    issuer: str
    iat: int
    exp: int


def _get_jwt_secret() -> bytes:
    secret = os.getenv("JWT_SECRET", "").strip()
    if len(secret) < 32:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="JWT_SECRET no está configurado correctamente en servicio-producto.",
        )
    return secret.encode("utf-8")


def _b64url_decode(segment: str) -> bytes:
    padding = "=" * (-len(segment) % 4)
    return base64.urlsafe_b64decode(segment + padding)


def verify_jwt_token(token: str) -> AuthUser:
    parts = token.split(".")
    if len(parts) != 3:
        raise ValueError("Formato de token JWT inválido.")

    header_b64, payload_b64, signature_b64 = parts
    try:
        header = json.loads(_b64url_decode(header_b64).decode("utf-8"))
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        provided_sig = _b64url_decode(signature_b64)
    except Exception as exc:
        raise ValueError("Token JWT corrupto o mal codificado.") from exc

    if not isinstance(header, dict) or header.get("alg") != "HS256" or header.get("typ") != "JWT":
        raise ValueError("Algoritmo o tipo de token JWT no permitido.")

    expected_sig = hmac.new(
        _get_jwt_secret(),
        f"{header_b64}.{payload_b64}".encode("utf-8"),
        hashlib.sha256,
    ).digest()

    if not hmac.compare_digest(expected_sig, provided_sig):
        raise ValueError("Firma del token JWT inválida.")

    if not isinstance(payload, dict):
        raise ValueError("Payload del token JWT inválido.")

    sub = payload.get("sub")
    role = payload.get("role")
    iss = payload.get("iss")
    iat = payload.get("iat")
    exp = payload.get("exp")

    if not isinstance(sub, str) or not sub.strip() or not isinstance(role, str) or not role.strip():
        raise ValueError("Claims obligatorios incompletos en el token JWT.")
    if iss != JWT_ISSUER:
        raise ValueError("Emisor (iss) del token JWT no válido.")
    if not isinstance(iat, int) or not isinstance(exp, int):
        raise ValueError("Marcas de tiempo del token JWT inválidas.")
    if exp <= int(time.time()):
        raise ValueError("El token JWT ha expirado.")

    return AuthUser(username=sub, role=role, issuer=iss, iat=iat, exp=exp)


def verificar_jwt(authorization: Optional[str] = Header(default=None)) -> AuthUser:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token JWT Bearer requerido por servicio-producto.",
        )
    token = authorization[7:].strip()
    try:
        return verify_jwt_token(token)
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(exc),
        ) from exc


def requerir_roles(*roles_permitidos: str):
    def _verificar_rol(user: AuthUser = Depends(verificar_jwt)) -> AuthUser:
        if user.role not in roles_permitidos:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"El rol {user.role} no tiene permisos para esta operación en servicio-producto.",
            )
        return user

    return _verificar_rol

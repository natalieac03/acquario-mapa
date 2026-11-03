"""Esquemas Pydantic de usuário e login, com normalização de e-mail, senha e nome."""

from __future__ import annotations

import re
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Role = Literal["admin", "coordinator", "analyst", "field"]


EMAIL_PATTERN = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


def normalize_email(value: str) -> str:
    normalized = value.strip().casefold()
    if len(normalized) > 320 or not EMAIL_PATTERN.fullmatch(normalized):
        raise ValueError("Informe um e-mail válido.")
    return normalized


def validate_password(value: str) -> str:
    if len(value) < 12:
        raise ValueError("A senha deve ter pelo menos 12 caracteres.")
    if len(value) > 128:
        raise ValueError("A senha deve ter no máximo 128 caracteres.")
    classes = sum(
        bool(pattern.search(value))
        for pattern in (
            re.compile(r"[a-z]"),
            re.compile(r"[A-Z]"),
            re.compile(r"\d"),
            re.compile(r"[^A-Za-z0-9]"),
        )
    )
    if classes < 3:
        raise ValueError("Use pelo menos três tipos: minúscula, maiúscula, número e símbolo.")
    return value


def normalize_full_name(value: str) -> str:
    normalized = " ".join(value.split())
    if not 2 <= len(normalized) <= 160:
        raise ValueError("O nome precisa ter entre 2 e 160 caracteres.")
    return normalized


class LoginRequest(BaseModel):
    email: str
    password: str = Field(min_length=1, max_length=128)

    _normalize_email = field_validator("email")(normalize_email)


class UserCreate(BaseModel):
    email: str
    full_name: str = Field(min_length=2, max_length=160)
    password: str
    role: Role = "analyst"

    _normalize_email = field_validator("email")(normalize_email)
    _normalize_full_name = field_validator("full_name")(normalize_full_name)
    _validate_password = field_validator("password")(validate_password)


class UserUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=160)
    role: Role | None = None
    is_active: bool | None = None

    @field_validator("full_name")
    @classmethod
    def normalize_optional_full_name(cls, value: str | None) -> str:
        if value is None:
            raise ValueError("O nome não pode ser nulo.")
        return normalize_full_name(value)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str

    _validate_password = field_validator("new_password")(validate_password)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    email: str
    full_name: str
    role: Role
    is_active: bool
    created_at: datetime
    last_login_at: datetime | None


class AuthResponse(BaseModel):
    user: UserOut

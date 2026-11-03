"""Cria usuários e redefine senhas pela CLI (senha do terminal ou de variável de ambiente)."""

from __future__ import annotations

import argparse
import getpass
import os

from sqlalchemy import select, update

from ..database import SessionLocal
from ..models import AuditLog, AuthSession, User, utcnow
from ..schemas import normalize_email, normalize_full_name, validate_password
from ..security import hash_password


def read_password(environment_variable: str | None) -> str:
    if environment_variable:
        value = os.getenv(environment_variable)
        if not value:
            raise SystemExit(f"A variável {environment_variable} não foi definida.")
        return validate_password(value)

    first = getpass.getpass("Senha (mínimo 12 caracteres): ")
    second = getpass.getpass("Repita a senha: ")
    if first != second:
        raise SystemExit("As senhas não coincidem.")
    return validate_password(first)


def create_user(args: argparse.Namespace) -> None:
    email = normalize_email(args.email)
    full_name = normalize_full_name(args.name)
    password = read_password(args.password_env)
    with SessionLocal() as db:
        if db.scalar(select(User.id).where(User.email == email)):
            raise SystemExit("Já existe um usuário com este e-mail.")
        user = User(
            email=email,
            full_name=full_name,
            role=args.role,
            password_hash=hash_password(password),
        )
        db.add(user)
        db.flush()
        db.add(
            AuditLog(
                user_id=user.id,
                action="system.user_created",
                resource_type="user",
                resource_id=user.id,
                metadata_json={"role": user.role, "source": "cli"},
            )
        )
        db.commit()
        print(f"Usuário criado: {user.email} ({user.role})")


def set_password(args: argparse.Namespace) -> None:
    email = normalize_email(args.email)
    password = read_password(args.password_env)
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email))
        if not user:
            raise SystemExit("Usuário não encontrado.")
        user.password_hash = hash_password(password)
        db.execute(
            update(AuthSession)
            .where(
                AuthSession.user_id == user.id,
                AuthSession.revoked_at.is_(None),
            )
            .values(revoked_at=utcnow())
        )
        db.add(
            AuditLog(
                user_id=user.id,
                action="system.password_reset",
                resource_type="user",
                resource_id=user.id,
                metadata_json={"source": "cli"},
            )
        )
        db.commit()
    print(f"Senha redefinida e sessões revogadas: {email}.")

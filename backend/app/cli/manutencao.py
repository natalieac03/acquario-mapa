"""Manutenção: expurgo de sessões e de cadastros.

LGPD: a base consentida tem prazo; vencido retention_until, o cadastro sai. Revogado sai
depois de REVOKED_RETENTION_DAYS: a revogação fica um tempo curto só para auditoria e para a
deduplicação não readmitir o mesmo cadastro na hora; depois disso, manter o registro
contraria o próprio pedido. --dry-run só conta: não apaga nem grava auditoria.
"""

from __future__ import annotations

import argparse
from datetime import date, timedelta

from sqlalchemy import delete, func, select

from ..database import SessionLocal
from ..models import AuditLog, AuthSession, CampaignRegistration, utcnow


def purge_sessions(_args: argparse.Namespace) -> None:
    with SessionLocal() as db:
        result = db.execute(
            delete(AuthSession).where(
                (AuthSession.expires_at < utcnow()) | (AuthSession.revoked_at.is_not(None))
            )
        )
        db.commit()
        print(f"Sessões removidas: {result.rowcount or 0}.")


REVOKED_RETENTION_DAYS = 30


def purge_registrations(args: argparse.Namespace) -> None:
    hoje = date.today()
    limite_revogacao = utcnow() - timedelta(days=REVOKED_RETENTION_DAYS)
    vencidos = CampaignRegistration.retention_until < hoje
    revogados_antigos = CampaignRegistration.revoked_at.is_not(None) & (
        CampaignRegistration.revoked_at < limite_revogacao
    )
    with SessionLocal() as db:

        def contar(condicao) -> int:
            consulta = select(func.count()).select_from(CampaignRegistration).where(condicao)
            return int(db.scalar(consulta) or 0)

        total_vencidos = contar(vencidos)
        total_revogados = contar(revogados_antigos & ~vencidos)
        total = contar(vencidos | revogados_antigos)
        if args.dry_run:
            print(
                f"[dry-run] Seriam apagados {total} cadastros: {total_vencidos} com "
                f"retenção vencida e {total_revogados} revogados há mais de "
                f"{REVOKED_RETENTION_DAYS} dias. Nada foi alterado."
            )
            return
        result = db.execute(delete(CampaignRegistration).where(vencidos | revogados_antigos))
        apagados = int(result.rowcount or 0)
        db.add(
            AuditLog(
                user_id=None,
                action="system.registrations_purged",
                resource_type="campaign_registration",
                metadata_json={
                    "deleted_count": apagados,
                    "expired_count": total_vencidos,
                    "revoked_count": total_revogados,
                    "revoked_retention_days": REVOKED_RETENTION_DAYS,
                    "source": "cli",
                },
            )
        )
        db.commit()
        print(
            f"Cadastros apagados: {apagados} ({total_vencidos} com retenção vencida, "
            f"{total_revogados} revogados há mais de {REVOKED_RETENTION_DAYS} dias)."
        )

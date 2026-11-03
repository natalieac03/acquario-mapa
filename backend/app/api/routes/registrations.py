"""Cadastros de apoiadores: CRUD, importação, listagem individual e resumo agregado.

A listagem INDIVIDUAL é só para coordenação e administração, sempre auditada e com teto de
MAX_LIST_LIMIT por página (quem precisa de mais pagina, e cada página fica na trilha). O
painel não a usa para desenhar o mapa: usa /summary, agregado por GROUP BY no banco, que
nunca devolve registro individual. k-anonimato: grupo (município, status, fonte) com 1 a
PRIVACY_THRESHOLD-1 cadastros sai null; o município entra em suppressed_municipality_count
e o cluster abaixo do limiar nem aparece.
"Recente" = criado nos últimos RECENT_DAYS dias; "revoked" nunca entra no agregado.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta
from typing import Annotated, Literal, get_args

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import case, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ...audit import add_audit_log
from ...database import get_db
from ...dependencies import (
    AuthContext,
    get_auth_context,
    require_csrf_roles,
    require_roles,
)
from ...models import CampaignRegistration, Municipality, utcnow
from ...schemas import (
    RegistrationClusterSummary,
    RegistrationCreate,
    RegistrationImportRequest,
    RegistrationImportResult,
    RegistrationList,
    RegistrationMunicipalitySummary,
    RegistrationOut,
    RegistrationSource,
    RegistrationStatus,
    RegistrationSummary,
    RegistrationUpdate,
)
from ...security import hash_registration_reference

router = APIRouter(prefix="/registrations", tags=["registrations"])
PRIVACY_THRESHOLD = 5
MAX_LIST_LIMIT = 1000
RECENT_DAYS = 30
RegistrationWindow = Literal["30", "90", "all"]
ActiveRegistrationStatus = Literal["pending", "contacted", "completed"]


def registration_out(
    registration: CampaignRegistration,
    municipality_name: str,
) -> RegistrationOut:
    return RegistrationOut(
        id=registration.id,
        municipality_ibge_code=registration.municipality_ibge_code,
        municipality_name=municipality_name,
        cep_prefix=registration.cep_prefix,
        neighborhood=registration.neighborhood,
        latitude=registration.latitude,
        longitude=registration.longitude,
        geocode_precision=registration.geocode_precision,
        source=registration.source,
        follow_up_status=registration.follow_up_status,
        consent_at=registration.consent_at,
        consent_channel=registration.consent_channel,
        consent_version=registration.consent_version,
        retention_until=registration.retention_until,
        data_origin=registration.data_origin,
        created_at=registration.created_at,
        updated_at=registration.updated_at,
        revoked_at=registration.revoked_at,
    )


def external_reference_hash(value: str | None) -> str | None:
    return hash_registration_reference(value.strip().casefold()) if value else None


def create_registration_record(
    payload: RegistrationCreate,
    *,
    municipality: Municipality,
    user_id: str | None,
    data_origin: str,
) -> CampaignRegistration:
    return CampaignRegistration(
        external_reference_hash=external_reference_hash(payload.external_reference),
        municipality_ibge_code=municipality.ibge_code,
        cep_prefix=payload.cep[:5],
        neighborhood=payload.neighborhood,
        latitude=None if payload.latitude is None else round(payload.latitude, 3),
        longitude=None if payload.longitude is None else round(payload.longitude, 3),
        geocode_precision=payload.geocode_precision,
        source=payload.source,
        follow_up_status=payload.follow_up_status,
        consent_at=payload.consent_at,
        consent_channel=payload.consent_channel,
        consent_version=payload.consent_version,
        retention_until=payload.retention_until,
        data_origin=data_origin,
        created_by_user_id=user_id,
    )


@dataclass
class FiltrosDaListagem:
    municipality_ibge_code: Annotated[str | None, Query(pattern=r"^\d{7}$")] = None
    source: RegistrationSource | None = None
    follow_up_status: RegistrationStatus | None = None
    include_revoked: bool = False
    include_expired: bool = False
    offset: Annotated[int, Query(ge=0)] = 0
    limit: Annotated[int, Query(ge=1, le=MAX_LIST_LIMIT)] = 500


@router.get(
    "",
    response_model=RegistrationList,
    description=(
        "Listagem INDIVIDUAL: só coordenação e administração, e sempre auditada.\n"
        "\n"
        "O painel não usa esta rota para desenhar o mapa (usa /summary, agregado);\n"
        "ela existe para conferência pontual, e cada leitura fica na trilha."
    ),
)
def list_registrations(
    request: Request,
    context: Annotated[AuthContext, Depends(require_roles("admin", "coordinator"))],
    db: Annotated[Session, Depends(get_db)],
    filtros: Annotated[FiltrosDaListagem, Depends()],
) -> RegistrationList:
    filters = []
    if filtros.municipality_ibge_code:
        filters.append(
            CampaignRegistration.municipality_ibge_code == filtros.municipality_ibge_code
        )
    if filtros.source:
        filters.append(CampaignRegistration.source == filtros.source)
    if filtros.follow_up_status:
        filters.append(CampaignRegistration.follow_up_status == filtros.follow_up_status)
    if not filtros.include_revoked:
        filters.extend(
            [
                CampaignRegistration.revoked_at.is_(None),
                CampaignRegistration.follow_up_status != "revoked",
            ]
        )
    if not filtros.include_expired:
        filters.append(CampaignRegistration.retention_until >= date.today())

    total = int(
        db.scalar(
            select(func.count()).select_from(CampaignRegistration).where(*filters)
        )
        or 0
    )
    rows = list(
        db.execute(
            select(CampaignRegistration, Municipality.name)
            .join(
                Municipality,
                Municipality.ibge_code == CampaignRegistration.municipality_ibge_code,
            )
            .where(*filters)
            .order_by(CampaignRegistration.created_at.desc())
            .offset(filtros.offset)
            .limit(filtros.limit)
        )
    )
    add_audit_log(
        db,
        request,
        action="registration.list_viewed",
        resource_type="campaign_registration",
        user_id=context.user.id,
        metadata={
            "filters": {
                "municipality_ibge_code": filtros.municipality_ibge_code,
                "source": filtros.source,
                "follow_up_status": filtros.follow_up_status,
                "include_revoked": filtros.include_revoked,
                "include_expired": filtros.include_expired,
                "offset": filtros.offset,
                "limit": filtros.limit,
            },
            "returned_count": len(rows),
            "total": total,
        },
    )
    db.commit()
    return RegistrationList(
        items=[registration_out(item, name) for item, name in rows],
        total=total,
        offset=filtros.offset,
        limit=filtros.limit,
    )


def _visivel(contagem: int) -> int | None:
    return contagem if contagem == 0 or contagem >= PRIVACY_THRESHOLD else None


@router.get(
    "/summary",
    response_model=RegistrationSummary,
    description=(
        "Agregado para o mapa: nunca devolve registro individual.\n"
        "\n"
        "Os filtros são os mesmos do painel (janela, fontes, status). Tudo é\n"
        "contado com GROUP BY no banco; nenhuma linha individual sai daqui. Grupo\n"
        "(município ou cluster) com menos de PRIVACY_THRESHOLD cadastros não tem a\n"
        "contagem revelada: o município sai com contagens null e entra em\n"
        "suppressed_municipality_count; o cluster nem aparece."
    ),
)
def registration_summary(
    _context: Annotated[AuthContext, Depends(get_auth_context)],
    db: Annotated[Session, Depends(get_db)],
    window: RegistrationWindow = "all",
    sources: Annotated[list[RegistrationSource] | None, Query()] = None,
    statuses: Annotated[list[ActiveRegistrationStatus] | None, Query()] = None,
) -> RegistrationSummary:
    agora = utcnow()
    hoje = agora.date()
    recente_desde = agora - timedelta(days=RECENT_DAYS)
    filtros = [
        CampaignRegistration.revoked_at.is_(None),
        CampaignRegistration.follow_up_status != "revoked",
        CampaignRegistration.retention_until >= hoje,
        CampaignRegistration.source.in_(sources or list(get_args(RegistrationSource))),
        CampaignRegistration.follow_up_status.in_(
            statuses or list(get_args(ActiveRegistrationStatus))
        ),
    ]
    if window != "all":
        filtros.append(CampaignRegistration.created_at >= agora - timedelta(days=int(window)))

    recente = func.sum(case((CampaignRegistration.created_at >= recente_desde, 1), else_=0))
    pendente = func.sum(case((CampaignRegistration.follow_up_status == "pending", 1), else_=0))

    por_municipio = db.execute(
        select(
            CampaignRegistration.municipality_ibge_code,
            Municipality.name,
            func.count(),
            recente,
            pendente,
        )
        .join(Municipality, Municipality.ibge_code == CampaignRegistration.municipality_ibge_code)
        .where(*filtros)
        .group_by(CampaignRegistration.municipality_ibge_code, Municipality.name)
    ).all()

    municipalities: list[RegistrationMunicipalitySummary] = []
    suppressed_municipality_count = 0
    total_active = 0
    for codigo, nome, contagem, recentes, pendentes in por_municipio:
        contagem = int(contagem)
        total_active += contagem
        oculto = _visivel(contagem) is None
        suppressed_municipality_count += int(oculto)
        municipalities.append(
            RegistrationMunicipalitySummary(
                municipality_ibge_code=codigo,
                municipality_name=nome,
                count=None if oculto else contagem,
                recent_count=None if oculto else int(recentes or 0),
                pending_count=None if oculto else int(pendentes or 0),
            )
        )
    municipalities.sort(key=lambda item: (-(item.count or 0), item.municipality_name))

    def contar_por(coluna) -> dict[str, int | None]:
        linhas = db.execute(select(coluna, func.count()).where(*filtros).group_by(coluna)).all()
        return {str(chave): _visivel(int(valor)) for chave, valor in linhas}

    por_cluster = db.execute(
        select(
            CampaignRegistration.municipality_ibge_code,
            Municipality.name,
            CampaignRegistration.neighborhood,
            CampaignRegistration.cep_prefix,
            func.count(),
            func.avg(CampaignRegistration.latitude),
            func.avg(CampaignRegistration.longitude),
            recente,
            pendente,
        )
        .join(Municipality, Municipality.ibge_code == CampaignRegistration.municipality_ibge_code)
        .where(
            *filtros,
            CampaignRegistration.latitude.is_not(None),
            CampaignRegistration.longitude.is_not(None),
        )
        .group_by(
            CampaignRegistration.municipality_ibge_code,
            Municipality.name,
            CampaignRegistration.neighborhood,
            CampaignRegistration.cep_prefix,
        )
    ).all()
    clusters: list[RegistrationClusterSummary] = []
    suppressed_cluster_count = 0
    for codigo, nome, bairro, prefixo, contagem, latitude, longitude, recentes, pendentes in (
        por_cluster
    ):
        if int(contagem) < PRIVACY_THRESHOLD:
            suppressed_cluster_count += 1
            continue
        clusters.append(
            RegistrationClusterSummary(
                municipality_ibge_code=codigo,
                municipality_name=nome,
                neighborhood=bairro,
                cep_prefix=prefixo,
                latitude=round(float(latitude), 3),
                longitude=round(float(longitude), 3),
                count=int(contagem),
                recent_count=int(recentes or 0),
                pending_count=int(pendentes or 0),
            )
        )
    clusters.sort(key=lambda item: (-item.count, item.municipality_name, item.neighborhood))

    return RegistrationSummary(
        privacy_threshold=PRIVACY_THRESHOLD,
        reference_date=hoje,
        window=window,
        recent_days=RECENT_DAYS,
        total_active=total_active,
        municipality_count=len(municipalities),
        suppressed_municipality_count=suppressed_municipality_count,
        suppressed_cluster_count=suppressed_cluster_count,
        by_status=contar_por(CampaignRegistration.follow_up_status),
        by_source=contar_por(CampaignRegistration.source),
        municipalities=municipalities,
        clusters=clusters,
    )


@router.post("", response_model=RegistrationOut, status_code=status.HTTP_201_CREATED)
def create_registration(
    payload: RegistrationCreate,
    request: Request,
    context: Annotated[
        AuthContext,
        Depends(require_csrf_roles("admin", "coordinator", "field")),
    ],
    db: Annotated[Session, Depends(get_db)],
) -> RegistrationOut:
    municipality = db.get(Municipality, payload.municipality_ibge_code)
    if not municipality:
        raise HTTPException(status_code=404, detail="Município não encontrado.")
    reference_hash = external_reference_hash(payload.external_reference)
    if reference_hash and db.scalar(
        select(CampaignRegistration.id).where(
            CampaignRegistration.external_reference_hash == reference_hash
        )
    ):
        raise HTTPException(status_code=409, detail="A referência externa já foi cadastrada.")
    registration = create_registration_record(
        payload,
        municipality=municipality,
        user_id=context.user.id,
        data_origin="manual",
    )
    db.add(registration)
    db.flush()
    add_audit_log(
        db,
        request,
        action="registration.created",
        resource_type="campaign_registration",
        resource_id=registration.id,
        user_id=context.user.id,
        metadata={
            "municipality_ibge_code": municipality.ibge_code,
            "source": registration.source,
            "has_external_reference": reference_hash is not None,
        },
    )
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=409, detail="A referência externa já foi cadastrada."
        ) from error
    db.refresh(registration)
    return registration_out(registration, municipality.name)


@router.post(
    "/import",
    response_model=RegistrationImportResult,
    status_code=status.HTTP_201_CREATED,
)
def import_registrations(
    payload: RegistrationImportRequest,
    request: Request,
    context: Annotated[
        AuthContext,
        Depends(require_csrf_roles("admin", "coordinator")),
    ],
    db: Annotated[Session, Depends(get_db)],
) -> RegistrationImportResult:
    municipality_ids = {item.municipality_ibge_code for item in payload.items}
    municipalities = {
        item.ibge_code: item
        for item in db.scalars(
            select(Municipality).where(Municipality.ibge_code.in_(municipality_ids))
        )
    }
    missing = sorted(municipality_ids - municipalities.keys())
    if missing:
        raise HTTPException(
            status_code=422,
            detail=f"Municípios inexistentes na base: {', '.join(missing)}.",
        )
    hashes = [
        external_reference_hash(item.external_reference)
        for item in payload.items
        if item.external_reference
    ]
    if len(hashes) != len(set(hashes)):
        raise HTTPException(status_code=409, detail="Há referências externas repetidas no arquivo.")
    if hashes and db.scalar(
        select(CampaignRegistration.id).where(
            CampaignRegistration.external_reference_hash.in_(hashes)
        )
    ):
        raise HTTPException(
            status_code=409, detail="Uma referência externa do arquivo já está cadastrada."
        )

    created = [
        create_registration_record(
            item,
            municipality=municipalities[item.municipality_ibge_code],
            user_id=context.user.id,
            data_origin="import",
        )
        for item in payload.items
    ]
    db.add_all(created)
    db.flush()
    add_audit_log(
        db,
        request,
        action="registration.imported",
        resource_type="campaign_registration",
        user_id=context.user.id,
        metadata={"count": len(created), "municipality_count": len(municipality_ids)},
    )
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=409, detail="O arquivo contém um cadastro já existente."
        ) from error
    for item in created:
        db.refresh(item)
    return RegistrationImportResult(
        imported_count=len(created),
        items=[
            registration_out(item, municipalities[item.municipality_ibge_code].name)
            for item in created
        ],
    )


@router.patch("/{registration_id}", response_model=RegistrationOut)
def update_registration(
    registration_id: str,
    payload: RegistrationUpdate,
    request: Request,
    context: Annotated[
        AuthContext,
        Depends(require_csrf_roles("admin", "coordinator", "field")),
    ],
    db: Annotated[Session, Depends(get_db)],
) -> RegistrationOut:
    row = db.execute(
        select(CampaignRegistration, Municipality.name)
        .join(
            Municipality,
            Municipality.ibge_code == CampaignRegistration.municipality_ibge_code,
        )
        .where(CampaignRegistration.id == registration_id)
    ).one_or_none()
    if not row:
        raise HTTPException(status_code=404, detail="Cadastro não encontrado.")
    registration, municipality_name = row
    if (
        context.user.role == "field"
        and registration.created_by_user_id != context.user.id
    ):
        raise HTTPException(
            status_code=403,
            detail="A equipe de campo só pode alterar cadastros criados por ela.",
        )
    if registration.revoked_at is not None:
        raise HTTPException(status_code=409, detail="O consentimento já foi revogado.")

    action = "registration.updated"
    if payload.revoke_consent:
        registration.revoked_at = utcnow()
        registration.follow_up_status = "revoked"
        action = "registration.consent_revoked"
    elif payload.follow_up_status:
        registration.follow_up_status = payload.follow_up_status
    add_audit_log(
        db,
        request,
        action=action,
        resource_type="campaign_registration",
        resource_id=registration.id,
        user_id=context.user.id,
        metadata={"follow_up_status": registration.follow_up_status},
    )
    db.commit()
    db.refresh(registration)
    return registration_out(registration, municipality_name)

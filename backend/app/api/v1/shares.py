from __future__ import annotations

import json
import secrets
from datetime import datetime
from typing import Annotated, Any, Literal, cast

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import desc, select, update
from sqlalchemy.engine import CursorResult
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.limiter import limiter
from app.db.database import get_session
from app.db.models import Share

router = APIRouter(tags=["shares"])
SessionDep = Annotated[AsyncSession, Depends(get_session)]


class ProjectPoint(BaseModel):
    x: float = Field(ge=-100_000, le=100_000, allow_inf_nan=False)
    y: float = Field(ge=-100_000, le=100_000, allow_inf_nan=False)


class CreateShareRequest(BaseModel):
    title: str = Field(min_length=1, max_length=80)
    tag: Literal["Art", "Math", "Logos", "Audio"] = "Art"
    points: list[ProjectPoint] = Field(min_length=3, max_length=10_000)
    config: dict[str, object] = Field(default_factory=dict, max_length=128)

    @field_validator("config")
    @classmethod
    def config_has_bounded_size(cls, value: dict[str, object]) -> dict[str, object]:
        try:
            size = len(json.dumps(value, separators=(",", ":"), allow_nan=False).encode("utf-8"))
        except (TypeError, ValueError, RecursionError) as exc:
            raise ValueError("Share configuration must contain valid JSON values.") from exc
        if size > 32_768:
            raise ValueError("Share configuration is limited to 32 KB.")
        return value


class ShareResponse(BaseModel):
    slug: str
    title: str
    tag: str
    points: list[ProjectPoint]
    config: dict[str, object]
    created_at: datetime
    likes: int


def _project(share: Share) -> ShareResponse:
    payload = json.loads(share.project_json)
    return ShareResponse(slug=share.slug, title=share.title, tag=share.tag, points=payload["points"], config=payload.get("config", {}), created_at=share.created_at, likes=share.likes)


@router.post("/shares", response_model=ShareResponse, status_code=201)
@limiter.limit("10/minute")
async def create_share(request: Request, payload: CreateShareRequest, session: SessionDep) -> ShareResponse:
    title = payload.title.strip() or "Untitled drawing"
    project = {"points": [point.model_dump() for point in payload.points], "config": payload.config}
    for attempt in range(3):
        slug = secrets.token_urlsafe(8).replace("-", "a").replace("_", "b")[:12]
        share = Share(slug=slug, title=title, tag=payload.tag, project_json=json.dumps(project, separators=(",", ":")))
        session.add(share)
        try:
            await session.commit()
        except IntegrityError:
            await session.rollback()
            if attempt == 2:
                raise HTTPException(status_code=503, detail="Could not allocate a unique share link. Try again.")
        else:
            await session.refresh(share)
            return _project(share)
    raise HTTPException(status_code=503, detail="Could not allocate a unique share link. Try again.")


@router.get("/shares/{slug}", response_model=ShareResponse)
async def get_share(slug: str, session: SessionDep) -> ShareResponse:
    share = await session.get(Share, slug)
    if share is None:
        raise HTTPException(status_code=404, detail="Shared project was not found.")
    return _project(share)


@router.get("/gallery")
async def get_gallery(
    session: SessionDep,
    sort: Literal["recent", "popular"] = "recent",
    tag: str | None = Query(default=None, max_length=24),
    limit: int = Query(default=30, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> dict[str, object]:
    statement = select(Share)
    if tag:
        statement = statement.where(Share.tag == tag)
    ordering = (desc(Share.likes), desc(Share.created_at)) if sort == "popular" else (desc(Share.created_at),)
    result = await session.scalars(statement.order_by(*ordering).offset(offset).limit(limit))
    shares = result.all()
    items = []
    for share in shares:
        payload = json.loads(share.project_json)
        points = payload.get("points", [])
        preview = points[::max(1, len(points)//48)][:48]
        items.append({"slug": share.slug, "title": share.title, "tag": share.tag, "likes": share.likes, "created_at": share.created_at, "points": preview})
    return {"items": items, "limit": limit, "offset": offset}


@router.post("/shares/{slug}/like")
@limiter.limit("30/minute")
async def like_share(request: Request, slug: str, session: SessionDep) -> dict[str, int]:
    result = await session.execute(update(Share).where(Share.slug == slug).values(likes=Share.likes + 1))
    if cast(CursorResult[Any], result).rowcount == 0:
        raise HTTPException(status_code=404, detail="Shared project was not found.")
    await session.commit()
    likes = await session.scalar(select(Share.likes).where(Share.slug == slug))
    return {"likes": likes or 0}

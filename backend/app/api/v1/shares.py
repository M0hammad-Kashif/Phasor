from __future__ import annotations

import json
import secrets
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_session
from app.db.models import Share

router = APIRouter(tags=["shares"])
SessionDep = Annotated[AsyncSession, Depends(get_session)]


class ProjectPoint(BaseModel):
    x: float = Field(ge=-100_000, le=100_000, allow_inf_nan=False)
    y: float = Field(ge=-100_000, le=100_000, allow_inf_nan=False)


class CreateShareRequest(BaseModel):
    title: str = Field(min_length=1, max_length=80)
    tag: str = Field(default="Art", max_length=24)
    points: list[ProjectPoint] = Field(min_length=3, max_length=10_000)
    config: dict[str, object] = Field(default_factory=dict)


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
async def create_share(payload: CreateShareRequest, session: SessionDep) -> ShareResponse:
    slug = secrets.token_urlsafe(6).replace("-", "a").replace("_", "b")[:10]
    title = payload.title.strip() or "Untitled drawing"
    project = {"points": [point.model_dump() for point in payload.points], "config": payload.config}
    share = Share(slug=slug, title=title, tag=payload.tag.strip()[:24] or "Art", project_json=json.dumps(project, separators=(",", ":")))
    session.add(share)
    await session.commit()
    await session.refresh(share)
    return _project(share)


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
async def like_share(slug: str, session: SessionDep) -> dict[str, int]:
    share = await session.get(Share, slug)
    if share is None:
        raise HTTPException(status_code=404, detail="Shared project was not found.")
    share.likes += 1
    await session.commit()
    return {"likes": share.likes}

from __future__ import annotations

import os
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.extract import router as extract_router

_started_at = time.monotonic()


@asynccontextmanager
async def lifespan(_: FastAPI):
    yield


app = FastAPI(title="EpiSpec Studio API", version="0.1.0", lifespan=lifespan)
origins = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in origins if origin.strip()],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)
app.include_router(extract_router, prefix="/api/v1")


@app.get("/health")
def health() -> dict[str, object]:
    return {"status": "ok", "version": app.version, "uptime_seconds": round(time.monotonic() - _started_at, 2)}

"""FastAPI application entrypoint for Render production deployment."""

from __future__ import annotations

import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .routes.compiler import router as compiler_router

app = FastAPI(
    title="EmbedCC Mini Compiler API",
    description="Embedded C-Subset Mini Compiler featuring Peephole Optimization, Dead-Code Elimination, and EduMCU-16 Pseudo-Assembly Generation.",
    version="1.0.0",
)

cors_origins = [
    origin.strip()
    for origin in os.environ.get("CORS_ORIGIN", "").split(",")
    if origin.strip()
]

if cors_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type"],
    )

app.include_router(compiler_router)


@app.get("/")
def root() -> dict:
    return {
        "service": "EmbedCC Mini Compiler API",
        "health": "/api/compiler/health",
        "docs": "/docs",
    }

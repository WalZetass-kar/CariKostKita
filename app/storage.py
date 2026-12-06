"""User-owned public avatar uploads proxied through FastAPI without service-role access."""

from __future__ import annotations

import base64
import json
import logging
import uuid
from typing import Any
from urllib.parse import quote, urlparse

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, status

from app.auth import AuthenticatedContext, get_authenticated_context
from app.config import get_settings

logger = logging.getLogger("carikostkita_api.storage")
router = APIRouter(prefix="/api/v1/me/avatar", tags=["storage"])
MAX_AVATAR_BYTES = 5 * 1024 * 1024


def _storage_project() -> tuple[str, str]:
    """Use a same-project public key so the caller JWT remains the RLS identity."""
    settings = get_settings()
    database_url, database_key = settings.require_database_auth()
    storage_url = getattr(settings, "supabase_storage_url", None) or database_url
    storage_key = getattr(settings, "supabase_storage_key", None) or database_key
    database_host = urlparse(database_url).hostname
    storage_host = urlparse(storage_url).hostname
    if not database_host or not storage_host:
        raise HTTPException(
            status_code=503,
            detail={"detail": "Storage project configuration is invalid.", "code": "STORAGE_CONFIG_INVALID"},
        )
    if database_host.lower() != storage_host.lower():
        # Fallback to database project so auth JWT and storage are on the same project
        storage_url = database_url
        storage_key = database_key
    key_parts = storage_key.split(".")
    if len(key_parts) == 3:
        try:
            encoded_payload = key_parts[1] + "=" * ((4 - len(key_parts[1]) % 4) % 4)
            key_role = json.loads(base64.urlsafe_b64decode(encoded_payload)).get("role")
        except Exception as exc:
            raise HTTPException(
                status_code=503,
                detail={"detail": "Storage API key is invalid.", "code": "STORAGE_CONFIG_INVALID"},
            ) from exc
        if key_role != "anon":
            raise HTTPException(
                status_code=503,
                detail={"detail": "Storage uploads require a public API key and caller JWT.", "code": "STORAGE_CONFIG_INVALID"},
            )
    return storage_url, storage_key


async def _upload_storage_object(
    context: AuthenticatedContext, path: str, content: bytes
) -> httpx.Response:
    """Upload with the caller's token so Supabase Storage RLS remains authoritative."""

    storage_url, storage_key = _storage_project()
    encoded_path = quote(path, safe="/")
    async with httpx.AsyncClient(timeout=20.0) as client:
        return await client.post(
            f"{storage_url.rstrip('/')}/storage/v1/object/kost-images/{encoded_path}",
            content=content,
            headers={
                "apikey": storage_key,
                "Authorization": f"Bearer {context.access_token}",
                "Content-Type": "image/jpeg",
                "x-upsert": "false",
            },
        )


@router.post("", status_code=status.HTTP_201_CREATED)
async def upload_my_avatar(
    request: Request,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Upload a JPEG into the authenticated user's own public-image folder."""

    actor_id = context.user.get("id")
    if not actor_id or not context.access_token:
        raise HTTPException(status_code=401, detail="Authentication required.")
    if request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != "image/jpeg":
        raise HTTPException(status_code=415, detail="Avatar must be a JPEG image.")
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            if int(content_length) > MAX_AVATAR_BYTES:
                raise HTTPException(status_code=413, detail="Avatar must not exceed 5 MB.")
        except ValueError as exc:
            raise HTTPException(status_code=400, detail="Invalid content length.") from exc

    chunks: list[bytes] = []
    size = 0
    async for chunk in request.stream():
        size += len(chunk)
        if size > MAX_AVATAR_BYTES:
            raise HTTPException(status_code=413, detail="Avatar must not exceed 5 MB.")
        chunks.append(chunk)
    content = b"".join(chunks)
    if len(content) < 3 or content[:3] != b"\xff\xd8\xff":
        raise HTTPException(status_code=415, detail="Avatar content is not a valid JPEG.")

    # The object key is never accepted from the caller; the RLS folder is tied to
    # the verified Auth UUID and the Supabase request still carries that user's JWT.
    path = f"{actor_id}/avatar_{uuid.uuid4().hex}.jpg"
    try:
        upstream = await _upload_storage_object(context, path, content)
    except HTTPException:
        raise
    except Exception as exc:
        logger.warning("Avatar storage upload failed")
        raise HTTPException(
            status_code=503,
            detail={"detail": "Avatar storage is temporarily unavailable.", "code": "STORAGE_UNAVAILABLE"},
        ) from exc

    if upstream.status_code in {200, 201}:
        storage_url, _ = _storage_project()
        public_url = (
            f"{storage_url.rstrip('/')}/storage/v1/object/public/kost-images/"
            f"{quote(path, safe='/')}"
        )
        return {"data": {"path": path, "public_url": public_url}}
    if upstream.status_code in {401, 403}:
        raise HTTPException(status_code=403, detail="Storage policy denied this upload.")
    if upstream.status_code == 409:
        raise HTTPException(status_code=409, detail="Avatar object already exists.")
    if upstream.status_code == 413:
        raise HTTPException(status_code=413, detail="Avatar must not exceed 5 MB.")
    logger.warning("Supabase Storage returned HTTP %s for avatar upload", upstream.status_code)
    raise HTTPException(
        status_code=503,
        detail={"detail": "Avatar storage is temporarily unavailable.", "code": "STORAGE_UNAVAILABLE"},
    )

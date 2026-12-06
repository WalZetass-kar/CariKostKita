"""Public & authenticated image upload service saving directly to VPS media storage."""

from __future__ import annotations

from collections import deque
import logging
import os
from pathlib import Path
from threading import Lock
import time
import uuid

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile, status
from fastapi.responses import JSONResponse

from app.auth import AuthenticatedContext, get_authenticated_context

logger = logging.getLogger("carikostkita_api.upload")
router = APIRouter(tags=["media-upload"])

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
ALLOWED_VIDEO_EXTENSIONS = {".mp4", ".mov", ".webm", ".m4v"}
MAX_FILE_BYTES = 10 * 1024 * 1024  # 10 MB untuk foto
MAX_VIDEO_BYTES = 25 * 1024 * 1024  # 25 MB untuk video chat


def _detect_image_mime(content: bytes) -> str | None:
    """Inspect magic bytes so disguised non-image payloads cannot pass extension checks."""
    if len(content) >= 3 and content[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if len(content) >= 8 and content[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if len(content) >= 6 and content[:6] in {b"GIF87a", b"GIF89a"}:
        return "image/gif"
    if len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        return "image/webp"
    return None


def _detect_video_mime(content: bytes, ext: str) -> str | None:
    """Inspect container signatures for MP4, MOV, M4V, and WebM video payloads."""
    if len(content) >= 4 and content[:4] == b"\x1a\x45\xdf\xa3":
        return "video/webm"
    if len(content) >= 12 and content[4:8] in {b"ftyp", b"moov", b"mdat", b"wide", b"free"}:
        return "video/quicktime" if ext == ".mov" else "video/mp4"
    return None

# Priority paths for persistent media uploads
MEDIA_DIRS = [
    Path("/opt/carikostkita/media/uploads"),
    Path("/var/www/media/uploads"),
    Path("public/uploads"),
    Path("/tmp/carikostkita_uploads"),
]


def _get_target_dir() -> Path:
    for d in MEDIA_DIRS:
        try:
            d.mkdir(parents=True, exist_ok=True)
            if os.access(d, os.W_OK):
                return d
        except Exception:
            continue
    fallback = Path("/tmp/carikostkita_uploads")
    fallback.mkdir(parents=True, exist_ok=True)
    return fallback


_UPLOAD_LOCK = Lock()
_UPLOAD_BUCKETS: dict[str, deque[float]] = {}


def reset_upload_rate_limits() -> None:
    """Clear upload rate-limit buckets (used by automated tests)."""
    with _UPLOAD_LOCK:
        _UPLOAD_BUCKETS.clear()


def _rate_limit_upload(request: Request) -> None:
    now = time.monotonic()
    real_ip = (request.headers.get("x-real-ip") or "").strip()
    forwarded = (request.headers.get("x-forwarded-for") or "").split(",")[0].strip()
    client_ip = real_ip or forwarded or (request.client.host if request.client else "unknown")
    with _UPLOAD_LOCK:
        hits = _UPLOAD_BUCKETS.setdefault(client_ip, deque())
        while hits and now - hits[0] > 60:
            hits.popleft()
        if len(hits) >= 20:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Terlalu banyak unggahan dalam waktu singkat. Coba lagi sebentar.",
            )
        hits.append(now)


async def _process_image_upload(file: UploadFile, allow_video: bool = False) -> JSONResponse:
    """Validate magic bytes + size and persist an uploaded image or video."""
    if not file or not file.filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Berkas media tidak ditemukan atau nama berkas kosong.",
        )

    ext = Path(file.filename).suffix.lower()
    is_image_ext = ext in ALLOWED_EXTENSIONS
    is_video_ext = allow_video and ext in ALLOWED_VIDEO_EXTENSIONS
    if not is_image_ext and not is_video_ext:
        allowed_label = "JPG, PNG, WebP, MP4, MOV, atau WebM" if allow_video else "JPG, PNG, atau WebP"
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Format berkas '{ext}' tidak didukung. Harap gunakan format {allowed_label}.",
        )

    content = await file.read()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Berkas media kosong.",
        )

    max_bytes = MAX_VIDEO_BYTES if is_video_ext else MAX_FILE_BYTES
    if len(content) > max_bytes:
        limit_label = "25 MB" if is_video_ext else "10 MB"
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Ukuran berkas maksimal adalah {limit_label}. Silakan kompres berkas terlebih dahulu.",
        )

    detected_mime = _detect_video_mime(content, ext) if is_video_ext else _detect_image_mime(content)
    if detected_mime is None:
        detail_msg = (
            "Isi berkas video tidak valid (mendukung MP4, MOV, M4V, atau WebM)."
            if is_video_ext
            else "Isi berkas bukan gambar yang valid (hanya mendukung JPEG, PNG, WebP, atau GIF)."
        )
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=detail_msg,
        )

    target_dir = _get_target_dir()
    unique_suffix = uuid.uuid4().hex[:10]
    timestamp = int(time.time())
    prefix = "vid" if is_video_ext else "img"
    safe_filename = f"{prefix}_{timestamp}_{unique_suffix}{ext}"
    target_path = target_dir / safe_filename

    try:
        target_path.write_bytes(content)
    except Exception as exc:
        logger.error(f"Gagal menyimpan berkas ke {target_path}: {exc}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Gagal menyimpan berkas media di server.",
        ) from exc

    public_url = f"https://api.carikostkita.my.id/media/uploads/{safe_filename}"
    media_type = "video" if is_video_ext else "image"
    logger.info(f"Media ({media_type}) berhasil diunggah: {safe_filename} ({len(content)} bytes) -> {public_url}")

    return JSONResponse(
        status_code=status.HTTP_201_CREATED,
        content={
            "success": True,
            "url": public_url,
            "filename": safe_filename,
            "size": len(content),
            "content_type": detected_mime,
            "media_type": media_type,
        },
    )


@router.post("/api/v1/upload-image", dependencies=[Depends(_rate_limit_upload)])
async def upload_image(file: UploadFile = File(...)) -> JSONResponse:
    """Upload an image file for Android compatibility, guarded by rate limiting and magic-byte validation."""
    return await _process_image_upload(file, allow_video=False)


@router.post("/api/v1/media/upload", dependencies=[Depends(_rate_limit_upload)])
async def upload_media_authenticated(
    file: UploadFile = File(...),
    _context: AuthenticatedContext = Depends(get_authenticated_context),
) -> JSONResponse:
    """Authenticated media upload endpoint (image & video) used by web portal, chat, and mobile."""
    return await _process_image_upload(file, allow_video=True)

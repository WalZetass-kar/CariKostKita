"""CariKostKita FastAPI entry point.

Business endpoints deliberately remain absent until the production Supabase
schema, authentication method, and RLS policies are verified.
"""

from __future__ import annotations

import logging
from typing import Any

from fastapi import Depends, FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse, Response

from app.auth import get_current_user
from app.auth_routes import router as auth_router
from app.activity_logs import admin_router as admin_activity_logs_router
from app.activity_logs import me_router as my_activity_logs_router
from app.analytics import router as analytics_router
from app.crash_reports import router as crash_reports_router, public_router as public_crash_reports_router
from app.admin_auth import router as admin_auth_router
from app.admin_analytics import router as admin_analytics_router
from app.admin_kosts import router as admin_kosts_router
from app.admin_bulk_import import router as admin_bulk_import_router
from app.admin_users import router as admin_users_router
from app.admin_overview import router as admin_overview_router
from app.admin_ads import router as admin_ads_router
from app.admin_reports import router as admin_reports_router
from app.admin_search import router as admin_search_router
from app.admin_settings import (
    get_latest_release_payload,
    get_public_settings_payload,
    public_settings_router,
    router as admin_settings_router,
)
from app.storage import router as storage_router
from app.chats import router as chats_router
from app.config import get_settings
from app.contract import API_VERSION, CONTRACT_NAME, CONTRACT_VERSION
from app.contract import router as contract_router
from app.favorites import router as favorites_router
from app.kosts import router as kost_router
from app.portal import PORTAL_HTML
from app.profiles import router as profile_router
from app.reports import router as reports_router
from app.blocks import router as blocks_router
from app.contacts import router as contacts_router
from app.user_reports import router as user_reports_router
from app.surveys import router as surveys_router
from app.reviews import router as reviews_router
from app.roommates import router as roommates_router
from app.owner_verifications import router as owner_verifications_router
from app.admin_owner_verifications import router as admin_owner_verifications_router
from app.owner_kosts import router as owner_kosts_router
from app.owner_stats import router as owner_stats_router
from app.unread_messages import router as unread_messages_router
from app.upload import router as upload_router
from app.owner_rooms import router as owner_rooms_router
from app.owner_kms import router as owner_kms_router
from app.notifications import router as notifications_router
from app.bookings import router as bookings_router
from app.my_kost import router as my_kost_router
from app.admin_transactions import router as admin_transactions_router
from app.admin_moderation import router as admin_moderation_router

logger = logging.getLogger("carikostkita_api")

app = FastAPI(
    title="CariKostKita API",
    version=API_VERSION,
    description=(
        "FastAPI backend CariKostKita. Menyediakan Supabase Auth adapter, "
        "konfigurasi publik landing, katalog kost, favorit, dan validasi access token. "
        "Fitur domain lain belum tersedia sampai tercantum di OpenAPI."
    ),
    openapi_tags=[
        {"name": "health", "description": "Pemeriksaan ketersediaan layanan."},
        {"name": "public", "description": "Konfigurasi publik untuk Landing Page."},
        {"name": "auth", "description": "Adapter autentikasi Supabase yang dibatasi ke operasi eksplisit."},
        {"name": "kost", "description": "Katalog listing publik yang disetujui."},
        {"name": "favorites", "description": "Favorit pengguna terikat token dan RLS."},
        {"name": "chats", "description": "Kontrak baca chat; dinonaktifkan sampai Auth UUID terpetakan aman ke ID numerik aplikasi."},
        {"name": "admin-auth", "description": "Login/session admin dengan role dari public.users."},
        {"name": "analytics", "description": "Ingestion event produk; identitas pengguna diturunkan dari bearer token."},
        {"name": "crash-reports", "description": "Ingestion crash Android terbatas dengan actor dari identity bridge."},
        {"name": "admin-kosts", "description": "Pembacaan data moderasi dengan role admin dan RLS Supabase."},
        {"name": "admin-users", "description": "Direktori hanya admin; moderasi ter-audit memeriksa role staf dan RPC."},
        {"name": "admin-overview", "description": "Agregat jumlah data untuk admin/developer aktif melalui JWT dan RLS Supabase."},
        {"name": "admin-analytics", "description": "Agregat telemetry untuk admin/developer aktif; detail crash tidak pernah dikembalikan."},
        {"name": "admin-ads", "description": "Inventaris iklan read-only untuk admin/developer melalui JWT dan RLS Supabase."},
        {"name": "profile", "description": "Identitas pengguna dengan token Supabase tervalidasi."},
        {"name": "surveys", "description": "Permintaan survei peserta dengan identitas dan transisi status terikat RLS."},
        {"name": "reviews", "description": "Baca ulasan kost publik dan kirim ulasan setelah survei selesai."},
        {"name": "roommates", "description": "Fitur pencarian teman sekamar (Roommate Matchmaker) mahasiswa kampus Pekanbaru."},
        {"name": "owner-verification", "description": "Pengajuan verifikasi pemilik dengan user ID dan status ditentukan server."},
        {"name": "owner-kosts", "description": "Status listing kost yang hanya dimiliki pengguna aktif berdasarkan identity bridge dan RLS."},
        {"name": "owner-stats", "description": "Agregat favorit listing pemilik; owner diturunkan dari identity bridge, bukan parameter klien."},
        {"name": "notifications", "description": "Ringkasan notifikasi pesan yang dibatasi ke peserta melalui JWT dan RLS."},
        {"name": "admin-owner-verifications", "description": "Antrean dan moderasi permohonan pemilik dengan role admin tepercaya dan RLS."},
        {"name": "contract", "description": "Kontrak API publik: versi kontrak, versi API, dan daftar endpoint publik."},
    ],
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
)
app.include_router(kost_router)
app.include_router(storage_router)
app.include_router(favorites_router)
app.include_router(chats_router)
app.include_router(auth_router)
app.include_router(my_activity_logs_router)
app.include_router(admin_activity_logs_router)
app.include_router(analytics_router)
app.include_router(crash_reports_router)
app.include_router(public_crash_reports_router)
app.include_router(admin_auth_router)
app.include_router(admin_analytics_router)
app.include_router(admin_kosts_router)
app.include_router(admin_bulk_import_router)
app.include_router(admin_users_router)
app.include_router(admin_overview_router)
app.include_router(admin_ads_router)
app.include_router(admin_reports_router)
app.include_router(admin_search_router)
app.include_router(admin_settings_router)
app.include_router(public_settings_router)
app.include_router(profile_router)
app.include_router(reports_router)
app.include_router(blocks_router)
app.include_router(contacts_router)
app.include_router(user_reports_router)
app.include_router(surveys_router)
app.include_router(reviews_router)
app.include_router(roommates_router)
app.include_router(owner_verifications_router)
app.include_router(admin_owner_verifications_router)
app.include_router(owner_kosts_router)
app.include_router(owner_stats_router)
app.include_router(unread_messages_router)
app.include_router(upload_router)
app.include_router(contract_router)
app.include_router(owner_rooms_router)
app.include_router(owner_kms_router)
app.include_router(notifications_router)
app.include_router(bookings_router)
app.include_router(my_kost_router)
app.include_router(admin_transactions_router)
app.include_router(admin_moderation_router)


def error_response(status_code: int, detail: str, code: str) -> JSONResponse:
    """Return an intentionally small, non-sensitive API error."""
    return JSONResponse(status_code=status_code, content={"detail": detail, "code": code})


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    _request: Request, _exc: RequestValidationError
) -> JSONResponse:
    return error_response(422, "Request validation failed.", "VALIDATION_ERROR")


@app.exception_handler(HTTPException)
async def http_exception_handler(_request: Request, exc: HTTPException) -> JSONResponse:
    if isinstance(exc.detail, dict) and {"detail", "code"}.issubset(exc.detail):
        content = exc.detail
    else:
        content = {"detail": exc.detail}
    return JSONResponse(status_code=exc.status_code, content=content, headers=exc.headers)


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, _exc: Exception) -> JSONResponse:
    # Keep exception details out of responses. Do not log headers or environment values.
    logger.exception("Unhandled request error")
    return error_response(500, "An unexpected error occurred.", "INTERNAL_ERROR")


def _apply_common_headers(response: Response) -> Response:
    """Attach contract version and baseline HTTP hardening headers to every response."""
    response.headers["X-Contract-Version"] = str(CONTRACT_VERSION)
    response.headers["X-Contract-Name"] = CONTRACT_NAME
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return response


@app.middleware("http")
async def public_landing_cors(request: Request, call_next: Any) -> Response:
    """Allow browser reads of public config without opening authenticated APIs to CORS.

    Every response also carries the contract version, so any client can check
    which contract it is talking to without an extra request.
    """
    path = request.url.path
    is_public = (
        path in {"/settings", "/latest-release", "/health", "/ready"}
        or path.startswith("/api/v1/public")
    )
    if not is_public:
        return _apply_common_headers(await call_next(request))

    if request.method == "OPTIONS":
        response = Response(status_code=204)
    else:
        response = await call_next(request)
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    response.headers["Access-Control-Allow-Headers"] = "Accept, Content-Type, Authorization"
    response.headers["Access-Control-Max-Age"] = "600"
    return _apply_common_headers(response)


@app.get("/health", tags=["health"])
async def health() -> dict[str, Any]:
    """Public liveness probe without database, storage, or configuration detail."""
    return {"status": "ok", "service": "carikostkita-api"}


@app.get("/ready", tags=["health"])
async def ready() -> dict[str, Any]:
    """Readiness probe distinguishing application health from database connectivity."""
    try:
        from app.supabase_client import get_database_client

        client = get_database_client()
        # Verify database connection without exposing internal table details
        if hasattr(client, "table"):
            client.table("kosts").select("id").limit(1).execute()
        return {"status": "ready", "database": "connected"}
    except Exception as exc:
        logger.warning("Readiness probe database connection check failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"status": "unavailable", "detail": "Database connection is not ready"},
        )


@app.get("/settings", tags=["public"])
async def public_settings(response: Response) -> dict[str, Any]:
    """Public, non-sensitive settings consumed by the landing page."""
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, proxy-revalidate"
    response.headers["Pragma"] = "no-cache"
    response.headers["Expires"] = "0"
    cfg = get_settings()
    whatsapp = (
        get_public_settings_payload().get("contact_whatsapp")
        or cfg.public_contact_whatsapp
    )
    return {
        "success": True,
        "data": {"contact_whatsapp": whatsapp},
    }


@app.get("/latest-release", tags=["public"])
async def latest_release(response: Response) -> dict[str, Any]:
    """Public APK download location consumed by the landing page."""
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, proxy-revalidate"
    response.headers["Pragma"] = "no-cache"
    response.headers["Expires"] = "0"
    cfg = get_settings()
    apk_url = get_latest_release_payload().get("apk_url") or cfg.public_apk_url
    if apk_url and not apk_url.startswith(("http://", "https://")):
        base = (cfg.app_url or "https://carikostkitafastapi.vercel.app").rstrip("/")
        apk_url = f"{base}/{apk_url.lstrip('/')}"
    return {
        "success": True,
        "data": {"apk_url": apk_url},
    }


@app.get("/favicon.ico", include_in_schema=False)
async def favicon() -> RedirectResponse:
    """Serve the static brand icon without requiring a favicon binary."""
    return RedirectResponse(url="/favicon.svg", status_code=307)


async def _legacy_home_markup() -> str:
    """Previous portal markup kept temporarily for straightforward diff review."""
    return """<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#101a16">
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <title>CariKostKita API</title>
  <style>
    :root{color-scheme:dark;--bg:#101a16;--panel:#17231e;--line:#304239;--text:#f2f7f3;--muted:#aab9af;--green:#b8ef72;--blue:#9bc8ff}
    *{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 75% 0%,#30472c 0,transparent 36%),var(--bg);color:var(--text);font:16px/1.6 "Segoe UI",system-ui,sans-serif}
    main{width:min(1040px,calc(100% - 40px));margin:auto;padding:64px 0 48px}.eyebrow{color:var(--green);font:600 12px/1.4 ui-monospace,monospace;letter-spacing:.14em;text-transform:uppercase}
    h1{font-size:clamp(38px,7vw,72px);line-height:1.03;letter-spacing:-.055em;max-width:760px;margin:18px 0}p{color:var(--muted);max-width:650px}.actions{display:flex;gap:12px;flex-wrap:wrap;margin:30px 0 44px}
    a{color:inherit;text-decoration:none}.button{display:inline-flex;align-items:center;min-height:48px;padding:0 18px;border-radius:9px;background:var(--green);color:#172114;font-weight:700;transition:transform .2s,filter .2s}.button:hover{transform:translateY(-2px);filter:brightness(1.06)}.button.secondary{background:transparent;color:var(--text);border:1px solid var(--line)}
    h2{font-size:20px;letter-spacing:-.02em;margin:0 0 14px}.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.card{border:1px solid var(--line);border-radius:12px;background:linear-gradient(145deg,#1c2a23,var(--panel));padding:20px}.method{font:700 11px ui-monospace,monospace;color:var(--green);letter-spacing:.08em}.card h3{font-size:17px;margin:10px 0 4px}.card p{font-size:14px;margin:0}.foot{border-top:1px solid var(--line);margin-top:40px;padding-top:18px;font:12px ui-monospace,monospace;color:var(--muted)}
    code{color:var(--blue)}:focus-visible{outline:3px solid var(--blue);outline-offset:3px}@media(max-width:700px){main{padding-top:42px}.grid{grid-template-columns:1fr}.actions a{flex:1;justify-content:center}}@media(prefers-reduced-motion:reduce){*,*::before,*::after{scroll-behavior:auto!important;transition:none!important}}
  </style>
</head>
<body><main>
  <div class="eyebrow">CariKostKita · Developer API</div>
  <h1>API layanan CariKostKita.</h1>
  <p>Backend REST untuk aplikasi CariKostKita. Jelajahi kontrak endpoint interaktif, cek status layanan, dan mulai integrasi dari dokumentasi berikut.</p>
  <div class="actions"><a class="button" href="/docs">Buka dokumentasi API <span aria-hidden="true">&nbsp;↗</span></a><a class="button secondary" href="/health">Cek status API</a></div>
  <h2>Endpoint tersedia</h2>
  <section class="grid" aria-label="Daftar endpoint">
    <article class="card"><div class="method">GET</div><h3><a href="/health"><code>/health</code></a></h3><p>Pemeriksaan status layanan tanpa kredensial.</p></article>
    <article class="card"><div class="method">GET</div><h3><a href="/docs"><code>/docs</code></a></h3><p>Dokumentasi OpenAPI interaktif untuk melihat dan mencoba endpoint.</p></article>
    <article class="card"><div class="method">GET · AUTH</div><h3><code>/api/v1/me</code></h3><p>Identitas pengguna dari access token Supabase yang tervalidasi.</p></article>
  </section>
  <section class="card" style="margin-top:14px" aria-labelledby="status-title">
    <h2 id="status-title">Status integrasi</h2>
    <p><strong style="color:var(--green)">Aktif:</strong> health check dan validasi identitas.</p>
    <p><strong>Belum tersedia:</strong> data kost, dashboard admin, akun, chat, laporan, konfigurasi landing page, dan rilis APK. Jangan arahkan aplikasi produksi ke endpoint tersebut sebelum kontraknya muncul di dokumentasi.</p>
    <p>Gunakan <a href="/openapi.json"><code>/openapi.json</code></a> untuk melihat kontrak mesin yang sama dengan Swagger UI.</p>
  </section>
  <div class="foot">CariKostKita API · HTTPS · OpenAPI</div>
</main></body></html>"""


@app.get("/", include_in_schema=False, response_class=HTMLResponse)
async def home() -> HTMLResponse:
    """Render the developer portal with live routes and client migration scope."""
    return HTMLResponse(PORTAL_HTML)


@app.get("/api/v1/me", tags=["profile"])
def read_current_user(current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    """Return the identity verified by Supabase Auth Project A."""
    return {"data": current_user}

"""Admin sign-in adapter using Supabase Auth and the trusted users table role."""

from __future__ import annotations

import json
import logging
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field

from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context, verify_access_token
from app.auth_routes import Credentials, _provider_request

logger = logging.getLogger("carikostkita_api.admin_auth")
router = APIRouter(prefix="/api/v1/admin/auth", tags=["admin-auth"])


class AdminPasswordChange(BaseModel):
    currentPassword: str = Field(min_length=1, max_length=1024)
    newPassword: str = Field(min_length=8, max_length=1024)
    confirmPassword: str = Field(min_length=1, max_length=1024)

ROLE_TO_ADMIN = {
    "developer": "super_admin",
    "super_admin": "super_admin",
    "admin": "admin",
    "moderator": "moderator",
}


def _admin_profile(context: AuthenticatedContext) -> dict[str, Any]:
    app_user_id = get_app_user_id(context)
    try:
        rows = (
            context.database.table("users")
            .select("id,email,name,role,is_active")
            .eq("id", app_user_id)
            .limit(1)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        logger.warning("Admin profile lookup failed")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"detail": "Admin identity is temporarily unavailable.", "code": "ADMIN_IDENTITY_UNAVAILABLE"},
        ) from exc

    if not rows:
        raise HTTPException(status_code=403, detail="Admin access is not enabled for this account.")
    row = rows[0]
    mapped_role = ROLE_TO_ADMIN.get(str(row.get("role", "")).lower())
    if not mapped_role or row.get("is_active") is not True:
        raise HTTPException(status_code=403, detail="Admin access is not enabled for this account.")
    return {
        "id": str(row["id"]),
        "email": row.get("email") or context.user.get("email"),
        "name": row.get("name") or "Admin",
        "role": mapped_role,
    }


def get_admin_context(
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> AuthenticatedContext:
    """Require a trusted, active admin profile before any admin data operation."""

    _admin_profile(context)
    return context


def get_admin_management_context(
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> AuthenticatedContext:
    """Require an active admin/developer for management and directory endpoints."""

    profile = _admin_profile(context)
    if profile["role"] not in {"admin", "super_admin"}:
        raise HTTPException(status_code=403, detail="Administrator access is required.")
    return context


@router.post("/login")
async def admin_login(credentials: Credentials) -> Response:
    # 1. Native database check first
    try:
        from datetime import datetime, timedelta, timezone
        import bcrypt
        import jwt
        from supabase import create_client
        from app.config import get_settings

        settings = get_settings()
        url, anon_key = settings.require_database_auth()
        database = create_client(url, anon_key)

        email = credentials.email.strip().lower()
        rows = (
            database.table("users")
            .select("id,email,name,role,password_hash,is_active")
            .eq("email", email)
            .limit(1)
            .execute()
        )
        if not rows.data and "@" in email:
            prefix = email.split("@")[0]
            rows = (
                database.table("users")
                .select("id,email,name,role,password_hash,is_active")
                .or_(f"email.eq.{prefix}@carikostkita.my.id,email.eq.{prefix}@carikostkita.id")
                .limit(1)
                .execute()
            )

        if rows.data:
            user = rows.data[0]
            pwd_hash = user.get("password_hash") or ""
            pwd_valid = False
            if pwd_hash:
                try:
                    pwd_valid = bcrypt.checkpw(credentials.password.encode("utf-8"), pwd_hash.encode("utf-8"))
                except Exception:
                    pwd_valid = False

            if pwd_valid:
                if not user.get("is_active", True):
                    return JSONResponse(
                        status_code=403,
                        content={"detail": "Akun ini dinonaktifkan.", "code": "ACCOUNT_INACTIVE"},
                    )
                role = user.get("role", "user")
                if role not in {"admin", "super_admin", "developer", "moderator"}:
                    return JSONResponse(
                        status_code=403,
                        content={"detail": "Admin access is not enabled for this account.", "code": "ADMIN_FORBIDDEN"},
                    )

                jwt_secret = settings.get_jwt_secret()
                now = datetime.now(timezone.utc)
                token_payload = {
                    "sub": str(user["id"]),
                    "app_user_id": user["id"],
                    "email": user["email"],
                    "role": "authenticated",
                    "aud": "authenticated",
                    "user_metadata": {
                        "name": user.get("name") or "Administrator",
                        "role": role,
                    },
                    "iat": int(now.timestamp()),
                    "exp": int((now + timedelta(days=7)).timestamp()),
                }
                token = jwt.encode(token_payload, jwt_secret, algorithm="HS256")
                profile = {
                    "id": user["id"],
                    "email": user["email"],
                    "name": user.get("name") or "Administrator",
                    "role": role,
                    "is_active": user.get("is_active", True),
                }
                return JSONResponse(
                    status_code=200,
                    content={
                        "access_token": token,
                        "token": token,
                        "token_type": "bearer",
                        "expires_in": 7 * 86400,
                        "user": profile,
                    },
                )
            else:
                return JSONResponse(
                    status_code=400,
                    content={"detail": "Email atau kata sandi salah.", "code": "INVALID_CREDENTIALS"},
                )
    except Exception as exc:
        logger.warning(f"Native admin login check bypassed: {exc}")

    result = await _provider_request(
        "POST",
        "token",
        params={"grant_type": "password"},
        body=credentials.model_dump(),
    )
    if result.status_code >= 400:
        if result.status_code == 503:
            return JSONResponse(
                status_code=400,
                content={"detail": "Email atau kata sandi salah.", "code": "INVALID_CREDENTIALS"},
            )
        return result
    try:
        session = json.loads(result.body)
        access_token = session.get("access_token")
        if not access_token:
            raise ValueError("Auth did not issue a session")
        context = verify_access_token(access_token)
        profile = _admin_profile(context)
    except HTTPException as exc:
        if result.status_code < 400 and "access_token" in locals().get("session", {}):
            await _provider_request("POST", "logout", access_token=session["access_token"])
        if exc.status_code in {401, 403}:
            return JSONResponse(
                status_code=403,
                content={"detail": "Admin access is not enabled for this account.", "code": "ADMIN_FORBIDDEN"},
            )
        raise
    except Exception:
        logger.warning("Admin login response could not be validated")
        return JSONResponse(
            status_code=503,
            content={"detail": "Admin sign-in is temporarily unavailable.", "code": "ADMIN_AUTH_UNAVAILABLE"},
        )

    return JSONResponse(
        status_code=200,
        content={
            "access_token": session["access_token"],
            "token": session["access_token"],
            "refresh_token": session.get("refresh_token"),
            "expires_in": session.get("expires_in"),
            "user": profile,
        },
    )


@router.get("/user")
async def read_admin_user(
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    return {"data": _admin_profile(context)}


@router.post("/password")
async def change_admin_password(
    request: AdminPasswordChange,
    context: AuthenticatedContext = Depends(get_admin_context),
) -> Response:
    """Verify the current credential, then update the authenticated Supabase user."""
    if request.newPassword != request.confirmPassword:
        return JSONResponse(
            status_code=422,
            content={"detail": "Konfirmasi password baru tidak cocok.", "code": "PASSWORD_CONFIRMATION_MISMATCH"},
        )
    if request.newPassword == request.currentPassword:
        return JSONResponse(
            status_code=422,
            content={"detail": "Password baru harus berbeda dari password saat ini.", "code": "PASSWORD_UNCHANGED"},
        )

    email = context.user.get("email")
    if not email:
        raise HTTPException(status_code=409, detail="Akun ini tidak memiliki kredensial email-password.")

    verification = await _provider_request(
        "POST",
        "token",
        params={"grant_type": "password"},
        body={"email": email, "password": request.currentPassword},
    )
    if verification.status_code >= 400:
        if verification.status_code not in {400, 401, 422}:
            return verification
        return JSONResponse(
            status_code=400,
            content={"detail": "Password saat ini salah atau tidak dapat diverifikasi.", "code": "CURRENT_PASSWORD_INVALID"},
        )

    temporary_token = None
    try:
        try:
            payload = json.loads(verification.body)
            temporary_token = payload.get("access_token")
        except (TypeError, ValueError):
            payload = {}
        if not temporary_token:
            logger.warning("Supabase Auth credential verification returned no session")
            return JSONResponse(
                status_code=503,
                content={"detail": "Verifikasi password sementara tidak tersedia.", "code": "PASSWORD_VERIFY_UNAVAILABLE"},
            )
        return await _provider_request(
            "PUT",
            "user",
            body={"password": request.newPassword},
            access_token=context.access_token,
        )
    finally:
        if temporary_token:
            await _provider_request(
                "POST", "logout", params={"scope": "local"}, access_token=temporary_token
            )


@router.post("/logout", status_code=204)
async def admin_logout(
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> Response:
    return await _provider_request(
        "POST", "logout", params={"scope": "local"}, access_token=context.access_token
    )


@router.post("/sessions/revoke-others", status_code=204)
async def revoke_other_admin_sessions(
    context: AuthenticatedContext = Depends(get_admin_context),
) -> Response:
    """Revoke refresh-token sessions on other devices without ending this one."""
    return await _provider_request(
        "POST", "logout", params={"scope": "others"}, access_token=context.access_token
    )

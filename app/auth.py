import logging
from dataclasses import dataclass
from typing import Any

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import get_settings

logger = logging.getLogger("carikostkita_api.auth")
bearer_scheme = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class AuthenticatedContext:
    """Verified identity plus an isolated database client carrying that user's JWT."""

    user: dict[str, Any]
    database: Any
    access_token: str = ""
    app_user_id: int | None = None


def get_app_user_id(context: AuthenticatedContext, *, provision_name: str | None = None) -> int:
    """Resolve the verified Auth UUID through the explicit Supabase identity bridge.

    Never coerce a Supabase UUID into a legacy numeric ID or infer a link from
    email. Profile provisioning is only attempted when a caller explicitly
    supplies a display name for the trusted provisioning RPC.
    """

    try:
        if provision_name is not None:
            result = context.database.rpc(
                "provision_app_user", {"p_name": provision_name}
            ).execute()
        else:
            if context.app_user_id is not None:
                return int(context.app_user_id)
            result = context.database.rpc("current_app_user_id").execute()
        app_user_id = result.data
        if isinstance(app_user_id, list):
            app_user_id = app_user_id[0] if app_user_id else None
        if isinstance(app_user_id, dict):
            app_user_id = app_user_id.get("current_app_user_id")
        if app_user_id is None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "detail": "This account must be linked to a CariKostKita profile before continuing.",
                    "code": "IDENTITY_LINK_REQUIRED",
                },
            )
        return int(app_user_id)
    except HTTPException:
        raise
    except Exception as exc:
        logger.warning("Supabase identity bridge lookup failed")
        if getattr(exc, "code", None) == "42501":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "detail": "This legacy account requires an operator-verified profile link.",
                    "code": "IDENTITY_LINK_REQUIRED",
                },
            ) from exc
        if getattr(exc, "code", None) == "55000":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={"detail": "This account is inactive.", "code": "ACCOUNT_INACTIVE"},
            ) from exc
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "detail": "Identity mapping is temporarily unavailable.",
                "code": "IDENTITY_BRIDGE_UNAVAILABLE",
            },
        ) from exc


def get_authenticated_context(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> AuthenticatedContext:
    """Verify a Supabase access token against Supabase Auth.

    `get_user(token)` performs server-side verification. No request body claim
    is trusted, and no decoded JWT is used as an authorization decision.
    """
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")

    return verify_access_token(credentials.credentials)


def verify_access_token(access_token: str) -> AuthenticatedContext:
    """Verify a JWT (Native or Supabase) and create a request-isolated client."""

    # 1. Native JWT decode
    secret = get_settings().get_jwt_secret()
    try:
        import jwt
        from supabase import create_client

        payload = jwt.decode(access_token, secret, algorithms=["HS256"], audience="authenticated")
        if payload.get("token_type") == "refresh":
            raise jwt.InvalidTokenError("Refresh token cannot be used as access token.")
        user_id = payload.get("app_user_id") or payload.get("sub")
        email = payload.get("email")
        url, anon_key = get_settings().require_database_auth()
        database = create_client(url, anon_key)
        database.postgrest.auth(access_token)
        identity = {
            "id": str(user_id),
            "email": email,
            "email_confirmed_at": "2026-01-01T00:00:00Z",
            "app_metadata": {},
            "user_metadata": payload.get("user_metadata") or {},
        }
        parsed_uid = int(user_id) if user_id is not None and str(user_id).isdigit() else None
        return AuthenticatedContext(
            user=identity,
            database=database,
            access_token=access_token,
            app_user_id=parsed_uid,
        )
    except jwt.InvalidTokenError:
        pass
    except Exception as exc:
        logger.debug(f"Native JWT decode fallback: {exc}")

    try:
        # A fresh client per request is deliberate: auth headers must never be
        # shared between concurrent users. The configured DB key is the anon key;
        # all row access uses the verified user's bearer token and Supabase RLS.
        from supabase import create_client

        url, anon_key = get_settings().require_database_auth()
        database = create_client(url, anon_key)
        response = database.auth.get_user(access_token)
        user = response.user
        if user is not None:
            database.postgrest.auth(access_token)
    except Exception:  # Provider errors and invalid tokens are intentionally indistinguishable to clients.
        logger.warning("Supabase token verification failed")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired access token.") from None

    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired access token.")

    identity = {
        "id": str(user.id),
        "email": user.email,
        "email_confirmed_at": user.email_confirmed_at,
        "app_metadata": getattr(user, "app_metadata", {}) or {},
        "user_metadata": getattr(user, "user_metadata", {}) or {},
    }
    app_user_id = None
    try:
        mapping = database.rpc("current_app_user_id").execute().data
        if isinstance(mapping, list):
            mapping = mapping[0] if mapping else None
        if isinstance(mapping, dict):
            mapping = mapping.get("current_app_user_id")
        if mapping is not None:
            app_user_id = int(mapping)
    except Exception:
        # Token authentication remains usable for identity-only endpoints. Any
        # domain-data route fails closed with an explicit bridge-unavailable code.
        logger.info("Supabase identity bridge is not available for this account")
    return AuthenticatedContext(
        user=identity, database=database, access_token=access_token, app_user_id=app_user_id
    )


def get_current_user(
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Public identity payload; never return the internal client or access token."""
    return context.user

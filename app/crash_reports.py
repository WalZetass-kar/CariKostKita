"""Authenticated Android crash ingestion with identity derived from the token."""

from __future__ import annotations

import logging
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context

logger = logging.getLogger("carikostkita_api.crash_reports")
router = APIRouter(prefix="/api/v1/me/crash-reports", tags=["crash-reports"])


class CrashReportInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    app_version: str = Field(min_length=1, max_length=100)
    platform: Literal["android"]
    error_message: str = Field(min_length=1, max_length=1000)
    stack_trace: str = Field(min_length=1, max_length=20000)
    device_info: dict[str, str] | None = Field(default=None, max_length=3)

    @field_validator("device_info")
    @classmethod
    def validate_device_info(cls, value: dict[str, str] | None) -> dict[str, str] | None:
        if value is not None:
            allowed = {"manufacturer", "model", "os_version"}
            if set(value) - allowed or any(
                not item or len(item) > 100 for item in value.values()
            ):
                raise ValueError("device_info contains unsupported fields or values")
        return value


def _unavailable() -> HTTPException:
    logger.warning("Crash report insert failed")
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail={"detail": "Crash report could not be stored.", "code": "DATA_UNAVAILABLE"},
    )


@router.post("", status_code=status.HTTP_202_ACCEPTED)
def submit_crash_report(
    report: CrashReportInput,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Store a bounded crash report; client-supplied actor IDs are never accepted."""

    app_user_id = get_app_user_id(context)
    payload = {
        "user_id": app_user_id,
        "app_version": report.app_version,
        "platform": report.platform,
        "error_message": report.error_message,
        "stack_trace": report.stack_trace,
        "device_info": report.device_info,
    }
    try:
        context.database.table("crash_reports").insert(payload).execute()
    except Exception as exc:
        raise _unavailable() from exc
    return {"success": True}


public_router = APIRouter(prefix="/api/v1/public/crash-reports", tags=["crash-reports"])


@public_router.post("", status_code=status.HTTP_202_ACCEPTED)
def submit_public_crash_report(report: CrashReportInput) -> dict[str, Any]:
    """Store an unauthenticated crash report from devices before login or during startup."""
    from supabase import create_client
    from app.config import get_settings
    settings = get_settings()
    url, anon_key = settings.require_database_auth()
    db = create_client(url, anon_key)
    payload = {
        "app_version": report.app_version,
        "platform": report.platform,
        "error_message": report.error_message,
        "stack_trace": report.stack_trace,
        "device_info": report.device_info,
    }
    try:
        db.table("crash_reports").insert(payload).execute()
    except Exception as exc:
        raise _unavailable() from exc
    return {"success": True}

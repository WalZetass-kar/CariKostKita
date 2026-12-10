import logging
import secrets
from functools import lru_cache

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

_EPHEMERAL_JWT_SECRET: str | None = None
_config_logger = logging.getLogger("carikostkita_api.config")


class Settings(BaseSettings):
    """Server configuration. Values are loaded only from environment/.env."""

    supabase_db_url: str | None = Field(
        default=None,
        validation_alias=AliasChoices("SUPABASE_DB_URL", "SUPABASE_URL"),
    )
    supabase_db_key: str | None = Field(
        default=None,
        validation_alias=AliasChoices("SUPABASE_DB_KEY", "SUPABASE_KEY"),
    )
    supabase_storage_url: str | None = Field(default=None, validation_alias="SUPABASE_STORAGE_URL")
    supabase_storage_key: str | None = Field(default=None, validation_alias="SUPABASE_STORAGE_KEY")
    public_contact_whatsapp: str = Field(
        default="6281270008899", validation_alias="PUBLIC_CONTACT_WHATSAPP"
    )
    public_apk_url: str = Field(
        default="https://carikostkita.my.id/releases/CariKostKita-v1.0-release.apk",
        validation_alias="PUBLIC_APK_URL",
    )
    app_url: str = Field(
        default="https://carikostkitafastapi.vercel.app",
        validation_alias="APP_URL",
    )
    jwt_secret_key: str | None = Field(
        default=None,
        validation_alias=AliasChoices("JWT_SECRET_KEY", "JWT_SECRET", "PGRST_JWT_SECRET"),
    )
    google_client_id: str | None = Field(
        default=None,
        validation_alias=AliasChoices("GOOGLE_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_ID"),
    )
    resend_api_key: str | None = Field(default=None, validation_alias="RESEND_API_KEY")
    email_from: str = Field(
        default="CariKostKita <noreply@carikostkita.my.id>",
        validation_alias="EMAIL_FROM",
    )
    email_reply_to: str = Field(
        default="support@carikostkita.my.id",
        validation_alias="EMAIL_REPLY_TO",
    )
    public_site_url: str = Field(
        default="https://carikostkita.my.id",
        validation_alias=AliasChoices("PUBLIC_SITE_URL", "NEXT_PUBLIC_SITE_URL"),
    )
    environment: str = Field(default="development", validation_alias="ENVIRONMENT")
    gemini_api_key: str | None = Field(default=None, validation_alias="GEMINI_API_KEY")
    gemini_model: str = Field(default="gemini-3.5-flash-lite", validation_alias="GEMINI_MODEL")

    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore", populate_by_name=True
    )

    def require_database_auth(self) -> tuple[str, str]:
        if not self.supabase_db_url or not self.supabase_db_key:
            raise RuntimeError("Supabase database authentication is not configured.")
        return self.supabase_db_url, self.supabase_db_key

    def get_jwt_secret(self) -> str:
        global _EPHEMERAL_JWT_SECRET
        if self.jwt_secret_key and self.jwt_secret_key.strip():
            return self.jwt_secret_key.strip()
        if _EPHEMERAL_JWT_SECRET is None:
            _config_logger.warning(
                "JWT_SECRET_KEY is not configured; generating ephemeral per-process secret."
            )
            _EPHEMERAL_JWT_SECRET = secrets.token_urlsafe(48)
        return _EPHEMERAL_JWT_SECRET


@lru_cache
def get_settings() -> Settings:
    return Settings()

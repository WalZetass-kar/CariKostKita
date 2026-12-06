from functools import lru_cache

from app.config import get_settings


@lru_cache
def get_database_client():
    """Create a server-side client for Project A without exposing configuration."""
    # Import on first database/auth request. A Supabase SDK import/configuration
    # issue must not prevent the public health and API landing pages from booting.
    from supabase import create_client

    url, key = get_settings().require_database_auth()
    return create_client(url, key)

"""Test isolation for the FastAPI suite.

The repository may have a local `.env` with production Supabase credentials
(not committed). Pydantic settings give environment variables priority over
`.env`, so these values are injected before the first `get_settings()` call.
The reserved `.test` suffix makes the application treat the project as a local
fixture (`app/config.py` and `app/admin_settings.py` skip real client creation
for it), so no test can ever reach a live Supabase project or a live database.
"""

from __future__ import annotations

import os

os.environ.setdefault("SUPABASE_DB_URL", "https://test-project.supabase.test")
os.environ.setdefault("SUPABASE_DB_KEY", "test-anon-key-not-a-jwt")
os.environ.setdefault("SUPABASE_STORAGE_URL", "https://test-storage.supabase.test")
os.environ.setdefault("SUPABASE_STORAGE_KEY", "test-storage-key")

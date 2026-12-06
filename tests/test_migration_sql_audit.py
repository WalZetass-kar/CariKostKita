"""Static catalog audit for the landing realtime/persistence migrations.

Regression guard for Supabase error 42703 (`column "tablename" does not
exist`): `information_schema` views use `table_name`/`column_name`, while
`pg_policies`/`pg_publication_tables` use `tablename`. Mixing them up aborts
the whole migration in SQL Editor, so this runs in CI before any deploy.
"""

import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
FILES = [
    "supabase_landing_realtime.sql",
    "supabase_landing_settings_persistence.sql",
]


def _clauses(sql, pattern):
    return re.findall(pattern, sql)


def test_information_schema_uses_table_name_columns():
    for name in FILES:
        sql = (ROOT / name).read_text(encoding="utf-8")
        # Bound each check to its own EXISTS(...) subquery.
        for m in re.finditer(
            r"EXISTS\s*\([^()]*?information_schema\.(tables|columns)[^()]*?\)", sql
        ):
            clause = m.group(0)
            assert "tablename" not in re.findall(r"\btablename\b", clause), (
                f"{name}: information_schema.{m.group(1)} must not use 'tablename'"
            )
            assert "table_name" in clause, f"{name}: missing table_name guard"
            if m.group(1) == "columns":
                assert "column_name" in clause, f"{name}: missing column_name guard"


def test_pg_catalog_views_use_their_real_columns():
    expectations = {
        "pg_policies": ["schemaname", "tablename"],
        "pg_publication_tables": ["pubname", "schemaname", "tablename"],
        "pg_publication": ["pubname"],
    }
    for name in FILES:
        sql = (ROOT / name).read_text(encoding="utf-8")
        for view, cols in expectations.items():
            for m in re.finditer(rf"FROM\s+{view}\b", sql):
                clause = sql[m.start():m.start() + 300].split(";")[0]
                for col in cols:
                    assert col in clause, f"{name}: {view} predicate missing {col!r}"
                assert "table_name" not in clause and "column_name" not in clause, (
                    f"{name}: {view} wrongly uses information_schema-style columns"
                )


def test_persistence_functions_and_grants_present():
    sql = (ROOT / "supabase_landing_settings_persistence.sql").read_text(encoding="utf-8")
    assert "CREATE OR REPLACE FUNCTION public.get_platform_settings()" in sql
    assert "CREATE OR REPLACE FUNCTION public.set_platform_settings(p_settings jsonb)" in sql
    assert "GRANT EXECUTE ON FUNCTION public.get_platform_settings() TO anon, authenticated" in sql
    assert "GRANT EXECUTE ON FUNCTION public.set_platform_settings(jsonb) TO authenticated" in sql
    # Anonymous callers must never be able to write.
    assert "REVOKE ALL ON FUNCTION public.set_platform_settings(jsonb) FROM PUBLIC, anon" in sql
    # Revision must be DB-minted (sequence), never client-supplied.
    assert "nextval('public.landing_settings_rev_seq')" in sql
    # Fail-closed staff check when the identity bridge exists.
    assert "is_app_staff()" in sql
    assert "auth.uid() IS NULL" in sql

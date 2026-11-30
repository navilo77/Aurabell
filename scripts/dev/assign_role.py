"""Assign a role to a user in the local Supabase database by email.

Usage:
    python scripts/dev/assign_role.py <email> <role> [store_slug]

Examples:
    python scripts/dev/assign_role.py admin@aurabell.com super_admin
    python scripts/dev/assign_role.py manager@aurabell.com store_manager aura-gadget

Notes:
    - Local development only (connects to 127.0.0.1:54322).
    - Ensures the "super_admin" role exists (seed data does not create it).
    - Idempotent: re-running does not create duplicate user_roles rows.
"""

import sys

import psycopg2

CONN = psycopg2.connect(
    host="127.0.0.1",
    port=54322,
    user="postgres",
    password="postgres",
    dbname="postgres",
)
cur = CONN.cursor()


def ensure_super_admin_role() -> None:
    cur.execute(
        "INSERT INTO public.roles (name, description) "
        "VALUES ('super_admin', 'Super administrator') "
        "ON CONFLICT (name) DO NOTHING"
    )
    CONN.commit()


def resolve_profile_id(email: str) -> str:
    cur.execute("SELECT id FROM public.profiles WHERE email = %s", [email])
    row = cur.fetchone()
    if row is None:
        raise SystemExit(f"profile not found for email: {email}")
    return str(row[0])


def resolve_role_id(role: str) -> str:
    cur.execute("SELECT id FROM public.roles WHERE name = %s", [role])
    row = cur.fetchone()
    if row is None:
        raise SystemExit(f"role not found: {role}")
    return str(row[0])


def resolve_store_id(store_slug: str | None) -> str | None:
    if not store_slug:
        return None
    cur.execute("SELECT id FROM public.stores WHERE slug = %s", [store_slug])
    row = cur.fetchone()
    if row is None:
        raise SystemExit(f"store not found: {store_slug}")
    return str(row[0])


def already_assigned(user_id: str, role_id: str, store_id: str | None) -> bool:
    cur.execute(
        "SELECT 1 FROM public.user_roles "
        "WHERE user_id = %s AND role_id = %s "
        "AND ((%s IS NULL AND store_id IS NULL) OR store_id = %s)",
        [user_id, role_id, store_id, store_id],
    )
    return cur.fetchone() is not None


def main() -> None:
    if len(sys.argv) < 3:
        raise SystemExit("usage: assign_role.py <email> <role> [store_slug]")
    email, role = sys.argv[1], sys.argv[2]
    store_slug = sys.argv[3] if len(sys.argv) > 3 else None

    ensure_super_admin_role()

    user_id = resolve_profile_id(email)
    role_id = resolve_role_id(role)
    store_id = resolve_store_id(store_slug)

    if already_assigned(user_id, role_id, store_id):
        print(f"already assigned: {email} -> {role}" + (f" ({store_slug})" if store_slug else ""))
        return

    cur.execute(
        "INSERT INTO public.user_roles (user_id, role_id, store_id) "
        "VALUES (%s, %s, %s)",
        [user_id, role_id, store_id],
    )
    CONN.commit()
    print(f"assigned: {email} -> {role}" + (f" ({store_slug})" if store_slug else ""))


if __name__ == "__main__":
    main()
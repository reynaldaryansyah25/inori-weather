from datetime import timedelta
from hashlib import sha256
from secrets import token_urlsafe
from uuid import UUID

from fastapi import HTTPException
from psycopg import AsyncConnection, sql
from psycopg.errors import UniqueViolation
from psycopg.rows import DictRow
from psycopg_pool import AsyncConnectionPool
from pwdlib import PasswordHash
from pydantic import ValidationError
from starlette.concurrency import run_in_threadpool

from .config import Config
from .models import Login, NewUser, Profile

PASSWORDS = PasswordHash.recommended()
DUMMY_HASH = PASSWORDS.hash(token_urlsafe(32))
SESSION_COOKIE = "inori_session"
PROFILE_COLUMNS = sql.SQL(
    "id, email, full_name, role, is_active, timezone, units, language"
)
LOCK_ADMIN_CHANGES = (
    "SELECT pg_advisory_xact_lock(hashtext('inori.active_administrator'))"
)


def token_digest(token: str) -> bytes:
    return sha256(token.encode()).digest()


class PostgresAccounts:
    def __init__(self, pool: AsyncConnectionPool, config: Config):
        self.pool = pool
        self.config = config

    async def bootstrap(self) -> None:
        async with self.pool.connection() as conn:
            # Serialize first startup when two containers share the database.
            await conn.execute(LOCK_ADMIN_CHANGES)
            cursor = await conn.execute(
                "SELECT id FROM station_users WHERE role = 'admin' AND is_active LIMIT 1"
            )
            if await cursor.fetchone():
                return
            try:
                admin = NewUser(
                    email=self.config.bootstrap_admin_email,
                    password=self.config.bootstrap_admin_password,
                    full_name="Administrator",
                    role="admin",
                )
            except ValidationError:
                raise RuntimeError(
                    "Configure a valid bootstrap admin email and password."
                ) from None
            password_hash = await run_in_threadpool(
                PASSWORDS.hash, admin.password.get_secret_value()
            )
            try:
                await conn.execute(
                    "INSERT INTO station_users (email, password_hash, full_name, role) "
                    "VALUES (%s, %s, %s, 'admin')",
                    (admin.email.lower(), password_hash, admin.full_name),
                )
            except UniqueViolation:
                raise RuntimeError(
                    "The bootstrap email belongs to an existing account."
                ) from None

    async def sign_in(
        self, credentials: Login, previous_token: str | None
    ) -> tuple[Profile, str]:
        async with self.pool.connection() as conn:
            cursor = await conn.execute(
                sql.SQL(
                    "SELECT {}, password_hash, failed_logins, "
                    "login_window_at > now() - interval '15 minutes' AS recent "
                    "FROM station_users WHERE email = %s FOR UPDATE"
                ).format(PROFILE_COLUMNS),
                (credentials.email.lower(),),
            )
            row = await cursor.fetchone()
            profile, token = await self._check_login(
                conn, row, credentials, previous_token
            )
        if profile is None or token is None:
            raise HTTPException(401, "Invalid email or password.")
        return profile, token

    async def _check_login(
        self,
        conn: AsyncConnection[DictRow],
        row: DictRow | None,
        credentials: Login,
        previous_token: str | None,
    ) -> tuple[Profile | None, str | None]:
        if row and row["recent"] and row["failed_logins"] >= 5:
            return None, None
        verified = await run_in_threadpool(
            PASSWORDS.verify,
            credentials.password.get_secret_value(),
            row["password_hash"] if row else DUMMY_HASH,
        )
        if not row or not row["is_active"]:
            return None, None
        if not verified:
            await conn.execute(
                "UPDATE station_users SET failed_logins = %s, "
                "login_window_at = CASE WHEN %s THEN login_window_at ELSE now() END "
                "WHERE id = %s",
                (
                    row["failed_logins"] + 1 if row["recent"] else 1,
                    bool(row["recent"]),
                    row["id"],
                ),
            )
            return None, None

        token = token_urlsafe(32)
        await conn.execute(
            "UPDATE station_users SET failed_logins = 0, login_window_at = NULL WHERE id = %s",
            (row["id"],),
        )
        await conn.execute("DELETE FROM station_sessions WHERE expires_at <= now()")
        if previous_token:
            await conn.execute(
                "DELETE FROM station_sessions WHERE token_digest = %s",
                (token_digest(previous_token),),
            )
        await conn.execute(
            "INSERT INTO station_sessions (token_digest, user_id, expires_at) VALUES (%s, %s, now() + %s)",
            (
                token_digest(token),
                row["id"],
                timedelta(hours=self.config.session_hours),
            ),
        )
        return Profile.model_validate(row), token

    async def identify(self, token: str) -> Profile:
        async with self.pool.connection() as conn:
            cursor = await conn.execute(
                sql.SQL(
                    "SELECT {} FROM station_users "
                    "WHERE id = (SELECT user_id FROM station_sessions "
                    "WHERE token_digest = %s AND expires_at > now())"
                ).format(PROFILE_COLUMNS),
                (token_digest(token),),
            )
            row = await cursor.fetchone()
        if row is None:
            raise HTTPException(401, "Session expired. Sign in again.")
        return Profile.model_validate(row)

    async def sign_out(self, token: str) -> None:
        async with self.pool.connection() as conn:
            await conn.execute(
                "DELETE FROM station_sessions WHERE token_digest = %s",
                (token_digest(token),),
            )

    async def list_users(self) -> list[Profile]:
        async with self.pool.connection() as conn:
            cursor = await conn.execute(
                sql.SQL("SELECT {} FROM station_users ORDER BY created_at, id").format(
                    PROFILE_COLUMNS
                )
            )
            return [Profile.model_validate(row) for row in await cursor.fetchall()]

    async def create(self, user: NewUser) -> Profile:
        password_hash = await run_in_threadpool(
            PASSWORDS.hash, user.password.get_secret_value()
        )
        try:
            async with self.pool.connection() as conn:
                cursor = await conn.execute(
                    sql.SQL(
                        "INSERT INTO station_users (email, password_hash, full_name, role) "
                        "VALUES (%s, %s, %s, %s) RETURNING {}"
                    ).format(PROFILE_COLUMNS),
                    (user.email.lower(), password_hash, user.full_name, user.role),
                )
                return Profile.model_validate(await cursor.fetchone())
        except UniqueViolation:
            raise HTTPException(
                409, "An account with this email already exists."
            ) from None

    async def update(self, user_id: UUID, changes: dict) -> Profile:
        assignments = sql.SQL(", ").join(
            sql.SQL("{} = %s").format(sql.Identifier(field)) for field in changes
        )
        async with self.pool.connection() as conn:
            if "role" in changes or "is_active" in changes:
                await conn.execute(LOCK_ADMIN_CHANGES)
            cursor = await conn.execute(
                sql.SQL(
                    "UPDATE station_users SET {} WHERE id = %s RETURNING {}"
                ).format(assignments, PROFILE_COLUMNS),
                (*changes.values(), user_id),
            )
            row = await cursor.fetchone()
            if row is None:
                raise HTTPException(404, "Account not found.")
            if "role" in changes or "is_active" in changes:
                cursor = await conn.execute(
                    "SELECT id FROM station_users WHERE role = 'admin' AND is_active LIMIT 1"
                )
                if not await cursor.fetchone():
                    raise HTTPException(409, "Keep at least one active administrator.")
                if not row["is_active"]:
                    await conn.execute(
                        "DELETE FROM station_sessions WHERE user_id = %s", (user_id,)
                    )
            return Profile.model_validate(row)

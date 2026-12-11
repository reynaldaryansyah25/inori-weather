from uuid import UUID

import httpx
from fastapi import HTTPException

from .config import Config
from .models import NewUser, Profile


class SupabaseAccounts:
    def __init__(self, config: Config, http: httpx.AsyncClient):
        self.url = config.supabase_url.rstrip("/")
        self.key = config.supabase_service_role_key.get_secret_value()
        self.http = http

    async def request(
        self, method: str, path: str, *, bearer: str | None = None, **kwargs
    ):
        if not self.url.startswith("https://") or not self.key:
            raise HTTPException(503, "Supabase authentication is not configured.")
        headers = {
            "apikey": self.key,
            "Prefer": "return=representation",
        }
        if bearer:
            headers["Authorization"] = f"Bearer {bearer}"
        elif self.key.count(".") == 2:
            # Legacy service_role keys also act as JWTs for the Data API.
            headers["Authorization"] = f"Bearer {self.key}"
        try:
            response = await self.http.request(
                method, self.url + path, headers=headers, **kwargs
            )
            if response.status_code in (401, 403) and bearer:
                raise HTTPException(401, "Session expired. Sign in again.")
            if response.status_code in (409, 422) and path == "/auth/v1/admin/users":
                raise HTTPException(
                    409, "Account could not be created. Check the email and password."
                )
            response.raise_for_status()
            return response.json()
        except (httpx.HTTPError, ValueError):
            raise HTTPException(
                502, "Account service is temporarily unavailable."
            ) from None

    async def profile(self, user_id: UUID) -> Profile:
        rows = await self.request(
            "GET", "/rest/v1/profiles", params={"id": f"eq.{user_id}"}
        )
        if not rows:
            raise HTTPException(403, "A company profile is required.")
        return Profile.model_validate(rows[0])

    async def identify(self, token: str) -> Profile:
        user = await self.request("GET", "/auth/v1/user", bearer=token)
        return await self.profile(UUID(user["id"]))

    async def list_users(self) -> list[Profile]:
        result = []
        while True:
            rows = await self.request(
                "GET",
                "/rest/v1/profiles",
                params={
                    "order": "created_at.asc,id.asc",
                    "limit": "100",
                    "offset": str(len(result)),
                },
            )
            result.extend(Profile.model_validate(row) for row in rows)
            if len(rows) < 100:
                return result

    async def create(self, user: NewUser) -> Profile:
        row = await self.request(
            "POST",
            "/auth/v1/admin/users",
            json={
                "email": user.email,
                "password": user.password.get_secret_value(),
                "email_confirm": True,
                "user_metadata": {"full_name": user.full_name},
                "app_metadata": {"station_role": user.role, "station_active": True},
            },
        )
        return await self.profile(UUID(row["id"]))

    async def update(self, user_id: UUID, changes: dict) -> Profile:
        rows = await self.request(
            "PATCH", "/rest/v1/profiles", params={"id": f"eq.{user_id}"}, json=changes
        )
        if not rows:
            raise HTTPException(404, "Account not found.")
        return Profile.model_validate(rows[0])

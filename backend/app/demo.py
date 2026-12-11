import hashlib
import secrets
import time
from uuid import UUID, uuid4

from fastapi import HTTPException
from pydantic import SecretStr

from .models import Login, NewUser, Profile


class DemoAccounts:
    def __init__(self):
        self.users: dict[UUID, Profile] = {}
        self.passwords: dict[UUID, tuple[bytes, bytes]] = {}
        self.sessions: dict[str, tuple[UUID, float]] = {}
        for name, email, role in [
            ("Inori Admin", "admin@inori.example", "admin"),
            ("Japan Partner", "viewer@inori.example", "viewer"),
        ]:
            self.add(
                NewUser(
                    full_name=name,
                    email=email,
                    role=role,
                    password=SecretStr("StationDemo01!"),
                )
            )

    def add(self, user: NewUser) -> Profile:
        if any(
            p.email.casefold() == user.email.casefold() for p in self.users.values()
        ):
            raise HTTPException(409, "An account already uses this email.")
        profile = Profile(
            id=uuid4(), full_name=user.full_name, email=user.email, role=user.role
        )
        salt = secrets.token_bytes(16)
        self.passwords[profile.id] = (salt, self.digest(user.password, salt))
        self.users[profile.id] = profile
        return profile

    @staticmethod
    def digest(password: SecretStr, salt: bytes) -> bytes:
        return hashlib.scrypt(
            password.get_secret_value().encode(), salt=salt, n=16384, r=8, p=1
        )

    def login(self, login: Login) -> str:
        for profile in self.users.values():
            if profile.email.casefold() == login.email.casefold() and profile.is_active:
                salt, expected = self.passwords[profile.id]
                if secrets.compare_digest(self.digest(login.password, salt), expected):
                    token = secrets.token_urlsafe(32)
                    self.sessions = {
                        k: v for k, v in self.sessions.items() if v[1] > time.time()
                    }
                    self.sessions[token] = (profile.id, time.time() + 8 * 3600)
                    return token
        raise HTTPException(401, "Invalid email, password, or inactive account.")

    async def identify(self, token: str) -> Profile:
        session = self.sessions.get(token)
        if not session or session[1] <= time.time():
            raise HTTPException(401, "Session expired. Sign in again.")
        return self.users[session[0]]

    async def list_users(self) -> list[Profile]:
        return list(self.users.values())

    async def create(self, user: NewUser) -> Profile:
        return self.add(user)

    async def update(self, user_id: UUID, changes: dict) -> Profile:
        if user_id not in self.users:
            raise HTTPException(404, "Account not found.")
        profile = self.users[user_id].model_copy(update=changes)
        self.users[user_id] = profile
        if not profile.is_active:
            self.sessions = {k: v for k, v in self.sessions.items() if v[0] != user_id}
        return profile

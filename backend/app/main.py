import asyncio
from contextlib import asynccontextmanager, suppress
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from .auth import SupabaseAccounts
from .config import Config
from .demo import DemoAccounts
from .ecowitt import EcowittClient, WeatherError
from .mock import MockWeather
from .models import (
    History,
    Login,
    NewUser,
    Period,
    Profile,
    Snapshot,
    StationStatus,
    UserPatch,
)
from .weather import WeatherService

bearer = HTTPBearer(auto_error=False)
Token = Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]


async def active_user(request: Request, credentials: Token) -> Profile:
    if not credentials:
        raise HTTPException(401, "Sign in to continue.")
    user = await request.app.state.accounts.identify(credentials.credentials)
    if not user.is_active:
        raise HTTPException(403, "Your account is inactive.")
    return user


ActiveUser = Annotated[Profile, Depends(active_user)]


def administrator(user: ActiveUser) -> Profile:
    if user.role != "admin":
        raise HTTPException(403, "Administrator access required.")
    return user


def create_app(
    demo: DemoAccounts | None = None, config: Config | None = None
) -> FastAPI:
    settings = config or Config()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        async with httpx.AsyncClient(timeout=12) as http:
            provider = (
                MockWeather()
                if settings.weather_provider == "mock"
                else EcowittClient(settings, http)
            )
            weather = WeatherService(settings, provider)
            app.state.weather = weather
            app.state.accounts = demo or SupabaseAccounts(settings, http)
            task = asyncio.create_task(weather.poll())
            try:
                yield
            finally:
                task.cancel()
                with suppress(asyncio.CancelledError):
                    await task

    app = FastAPI(title="INORI Weather Station", version="1.0", lifespan=lifespan)

    @app.exception_handler(RequestValidationError)
    async def validation_error(request, exc):
        return JSONResponse(
            status_code=422,
            content={"detail": "Invalid input. Check the submitted fields."},
        )

    @app.exception_handler(WeatherError)
    async def weather_error(request, exc):
        return JSONResponse(status_code=503, content={"detail": str(exc)})

    if demo is not None:

        @app.post("/api/demo/login")
        async def demo_login(login: Login):
            return {"access_token": demo.login(login)}

        @app.post("/api/demo/logout", status_code=204)
        async def demo_logout(credentials: Token):
            if credentials:
                demo.sessions.pop(credentials.credentials, None)

    @app.get("/api/weather/current", dependencies=[Depends(active_user)])
    async def current(request: Request) -> Snapshot:
        return request.app.state.weather.snapshot()

    @app.get("/api/weather/status", dependencies=[Depends(active_user)])
    async def status(request: Request) -> StationStatus:
        return request.app.state.weather.snapshot().status

    @app.get("/api/weather/history", dependencies=[Depends(active_user)])
    async def history(request: Request, period: Period = "24h") -> History:
        return await request.app.state.weather.history(period)

    @app.get("/api/users/me")
    async def me(user: ActiveUser) -> Profile:
        return user

    @app.get("/api/users", dependencies=[Depends(administrator)])
    async def users(request: Request) -> list[Profile]:
        return await request.app.state.accounts.list_users()

    @app.post("/api/users", status_code=201, dependencies=[Depends(administrator)])
    async def create(request: Request, payload: NewUser) -> Profile:
        return await request.app.state.accounts.create(payload)

    @app.patch("/api/users/{user_id}")
    async def update(
        request: Request, user_id: UUID, payload: UserPatch, user: ActiveUser
    ) -> Profile:
        changes = payload.model_dump(exclude_none=True)
        if not changes:
            raise HTTPException(422, "Select changes to save.")
        own = user_id == user.id
        if (not own and user.role != "admin") or (
            own and changes.keys() & {"role", "is_active"}
        ):
            raise HTTPException(403, "This account change is not permitted.")
        return await request.app.state.accounts.update(user_id, changes)

    return app


app = create_app()

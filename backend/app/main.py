import asyncio
from contextlib import asynccontextmanager, suppress
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from psycopg import OperationalError
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool

from .auth import SESSION_COOKIE, PostgresAccounts
from .config import Config
from .ecowitt import EcowittClient, WeatherError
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


async def active_user(request: Request, response: Response) -> Profile:
    token = request.cookies.get(SESSION_COOKIE)
    if not token or len(token) != 43:
        raise HTTPException(401, "Sign in to continue.")
    user = await request.app.state.accounts.identify(token)
    if not user.is_active:
        raise HTTPException(403, "Your account is inactive.")
    response.headers["Cache-Control"] = "no-store"
    return user


ActiveUser = Annotated[Profile, Depends(active_user)]


def administrator(user: ActiveUser) -> Profile:
    if user.role != "admin":
        raise HTTPException(403, "Administrator access required.")
    return user


def same_origin_write(
    x_requested_with: Annotated[str | None, Header()] = None,
) -> None:
    if x_requested_with != "XMLHttpRequest":
        raise HTTPException(403, "A same-origin request is required.")


def create_app(config: Config | None = None) -> FastAPI:
    settings = config or Config()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        pool = AsyncConnectionPool(
            open=False,
            min_size=1,
            max_size=8,
            timeout=5,
            kwargs={
                "host": settings.database_host,
                "dbname": settings.database_name,
                "user": settings.database_user,
                "password": settings.database_password.get_secret_value(),
                "row_factory": dict_row,
            },
        )
        async with pool, httpx.AsyncClient(timeout=12) as http:
            await pool.wait(timeout=15)
            accounts = PostgresAccounts(pool, settings)
            await accounts.bootstrap()
            weather = WeatherService(settings, EcowittClient(settings, http))
            app.state.weather = weather
            app.state.accounts = accounts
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

    @app.exception_handler(OperationalError)
    async def database_error(request, exc):
        return JSONResponse(
            status_code=503, content={"detail": "Account service is unavailable."}
        )

    @app.post("/api/auth/login", dependencies=[Depends(same_origin_write)])
    async def login(payload: Login, request: Request, response: Response) -> Profile:
        profile, token = await request.app.state.accounts.sign_in(
            payload, request.cookies.get(SESSION_COOKIE)
        )
        response.set_cookie(
            SESSION_COOKIE,
            token,
            max_age=settings.session_hours * 3600,
            path="/api",
            secure=settings.session_cookie_secure,
            httponly=True,
            samesite="strict",
        )
        response.headers["Cache-Control"] = "no-store"
        return profile

    @app.post(
        "/api/auth/logout", status_code=204, dependencies=[Depends(same_origin_write)]
    )
    async def logout(request: Request, response: Response):
        token = request.cookies.get(SESSION_COOKIE)
        if token:
            await request.app.state.accounts.sign_out(token)
        response.delete_cookie(
            SESSION_COOKIE,
            path="/api",
            secure=settings.session_cookie_secure,
            httponly=True,
            samesite="strict",
        )

    @app.get("/api/weather/current", dependencies=[Depends(active_user)])
    async def current(
        request: Request, after_attempt: Annotated[int | None, Query(ge=0)] = None
    ) -> Snapshot:
        weather = request.app.state.weather
        if after_attempt is not None:
            return await weather.wait_for_snapshot(after_attempt)
        return weather.snapshot()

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

    @app.post(
        "/api/users",
        status_code=201,
        dependencies=[Depends(same_origin_write), Depends(administrator)],
    )
    async def create(request: Request, payload: NewUser) -> Profile:
        return await request.app.state.accounts.create(payload)

    @app.patch("/api/users/{user_id}", dependencies=[Depends(same_origin_write)])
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

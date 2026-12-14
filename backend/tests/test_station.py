import asyncio
import os
import time
import unittest
from unittest.mock import AsyncMock, patch
from uuid import uuid4

import httpx
import psycopg
from fastapi.testclient import TestClient

from app.config import Config
from app.ecowitt import EcowittClient, WeatherError, current_reading, historical_rows
from app.main import create_app
from app.models import Current, History, Observation
from app.weather import WeatherService

WRITES = {"X-Requested-With": "XMLHttpRequest"}
VIEWER_PASSWORD = "Local-Viewer-Integration-47"


@unittest.skipUnless(
    os.getenv("INORI_TEST_POSTGRES") == "1", "Run with a disposable PostgreSQL project."
)
class PostgresContract(unittest.TestCase):
    def setUp(self):
        self.config = Config(_env_file=None)
        client = AsyncMock(spec=EcowittClient)
        observed = Observation(at=int(time.time()), values={"temperature": 27.5})
        client.current.return_value = Current(
            at=observed.at,
            values=observed.values,
            measured_at={"temperature": observed.at},
        )
        client.history.side_effect = lambda period: History(
            source="ecowitt",
            period=period,
            interval_minutes={"24h": 5, "7d": 30, "30d": 240}[period],
            rows=[observed],
        )
        self.enterContext(patch("app.main.EcowittClient", return_value=client))
        self.client = self.enterContext(TestClient(create_app(self.config)))
        self.admin = self.enterContext(TestClient(create_app(self.config)))
        signed_in = self.sign_in(
            self.admin,
            self.config.bootstrap_admin_email,
            self.config.bootstrap_admin_password.get_secret_value(),
        )
        self.assertEqual(signed_in.status_code, 200)

    def sign_in(self, client, email, password):
        return client.post(
            "/api/auth/login",
            headers=WRITES,
            json={"email": email, "password": password},
        )

    def new_viewer(self):
        email = f"viewer-{uuid4().hex}@example.com"
        result = self.admin.post(
            "/api/users",
            headers=WRITES,
            json={
                "email": email,
                "password": VIEWER_PASSWORD,
                "full_name": "Station Viewer",
                "role": "viewer",
            },
        )
        self.assertEqual(result.status_code, 201)
        return result.json()

    def test_station_and_period_contract(self):
        self.assertEqual(self.client.get("/api/weather/current").status_code, 401)
        self.assertEqual(
            self.client.get("/api/weather/current?after_attempt=0").status_code, 401
        )
        self.assertEqual(self.client.post("/api/demo/login").status_code, 404)
        self.assertEqual(self.client.post("/api/auth/login", json={}).status_code, 403)
        current = self.admin.get("/api/weather/current").json()
        status = self.admin.get("/api/weather/status").json()
        self.assertEqual(current["status"], status)
        self.assertEqual(status["source"], "ecowitt")
        self.assertEqual(current["reading"]["values"], {"temperature": 27.5})
        for period, minutes in [("24h", 5), ("7d", 30), ("30d", 240)]:
            result = self.admin.get("/api/weather/history", params={"period": period})
            self.assertEqual(result.status_code, 200)
            payload = result.json()
            self.assertEqual(payload["source"], "ecowitt")
            self.assertEqual(payload["interval_minutes"], minutes)
            self.assertEqual(payload["rows"][0]["values"], current["reading"]["values"])
        self.assertEqual(
            self.admin.get("/api/weather/history?period=1y").status_code, 422
        )

    def test_roles_preferences_and_revocation(self):
        viewer = self.new_viewer()
        path = "/api/users/" + viewer["id"]
        response = self.sign_in(self.client, viewer["email"], VIEWER_PASSWORD)
        self.assertEqual(response.status_code, 200)
        self.assertIn("HttpOnly", response.headers["set-cookie"])
        self.assertIn("SameSite=strict", response.headers["set-cookie"])
        self.assertEqual(self.client.get("/api/users").status_code, 403)
        self.assertEqual(
            self.client.patch(path, headers=WRITES, json={"role": "admin"}).status_code,
            403,
        )
        response = self.client.patch(
            path, headers=WRITES, json={"timezone": "Asia/Tokyo", "units": "imperial"}
        )
        self.assertEqual(response.json()["timezone"], "Asia/Tokyo")
        self.assertEqual(
            self.admin.patch(
                path, headers=WRITES, json={"is_active": False}
            ).status_code,
            200,
        )
        self.assertEqual(self.client.get("/api/weather/current").status_code, 401)
        self.assertEqual(
            self.sign_in(self.client, viewer["email"], VIEWER_PASSWORD).status_code, 401
        )
        self.assertEqual(
            self.admin.patch(
                path, headers=WRITES, json={"is_active": True}
            ).status_code,
            200,
        )
        self.assertEqual(self.client.get("/api/users/me").status_code, 401)

    def test_language_preferences_are_validated_and_isolated_per_account(self):
        viewer = self.new_viewer()
        path = "/api/users/" + viewer["id"]
        self.assertEqual(viewer["language"], "en")
        self.assertEqual(
            self.sign_in(self.client, viewer["email"], VIEWER_PASSWORD).status_code, 200
        )
        for language in ("id", "ja"):
            response = self.client.patch(
                path, headers=WRITES, json={"language": language}
            )
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()["language"], language)
            self.assertEqual(
                self.client.get("/api/users/me").json()["language"], language
            )
        self.assertEqual(
            self.client.patch(
                path, headers=WRITES, json={"language": "de"}
            ).status_code,
            422,
        )
        self.assertEqual(self.admin.get("/api/users/me").json()["language"], "en")

    def test_account_validation_password_storage_and_logout(self):
        viewer = self.new_viewer()
        self.assertNotIn("password_hash", viewer)
        duplicate = {
            "email": viewer["email"].upper(),
            "password": VIEWER_PASSWORD,
            "full_name": viewer["full_name"],
        }
        self.assertEqual(
            self.admin.post("/api/users", headers=WRITES, json=duplicate).status_code,
            409,
        )
        duplicate["password"] = duplicate["email"]
        self.assertEqual(
            self.admin.post("/api/users", headers=WRITES, json=duplicate).status_code,
            422,
        )
        with psycopg.connect(
            host=self.config.database_host,
            dbname=self.config.database_name,
            user=self.config.database_user,
            password=self.config.database_password.get_secret_value(),
        ) as connection:
            row = connection.execute(
                "SELECT password_hash FROM station_users WHERE email = %s",
                (viewer["email"],),
            ).fetchone()
            self.assertTrue(row and row[0].startswith("$argon2id$"))
        self.assertEqual(
            self.sign_in(self.client, viewer["email"], VIEWER_PASSWORD).status_code, 200
        )
        self.assertEqual(self.client.post("/api/auth/logout").status_code, 403)
        token = self.client.cookies.get("inori_session")
        self.assertEqual(
            self.client.post("/api/auth/logout", headers=WRITES).status_code, 204
        )
        response = self.admin.get("/api/users/me")
        self.assertEqual(response.status_code, 200)
        self.client.cookies.set("inori_session", token)
        self.assertEqual(self.client.get("/api/users/me").status_code, 401)

    def test_repeated_failures_require_waiting_even_with_correct_password(self):
        viewer = self.new_viewer()
        for _ in range(5):
            self.assertEqual(
                self.sign_in(self.client, viewer["email"], "wrong").status_code, 401
            )
        self.assertEqual(
            self.sign_in(self.client, viewer["email"], VIEWER_PASSWORD).status_code, 401
        )


class WeatherContract(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.live_config = Config(
            ecowitt_base_url="https://api.ecowitt.net/api/v3",
            ecowitt_application_key="application",
            ecowitt_api_key="test-key",
            ecowitt_mac="test-device",
        )

    async def test_ecowitt_transport_and_provider_error(self):
        station_time = "1800000000"

        def handler(req):
            query = req.url.params
            self.assertEqual(req.url.host, "api.ecowitt.net")
            self.assertEqual(query["temp_unitid"], "1")
            self.assertEqual(query["pressure_unitid"], "3")
            self.assertEqual(
                set(query["call_back"].split(",")),
                {"outdoor", "indoor", "wind", "rainfall", "pressure", "solar_and_uvi"},
            )
            if req.url.path.endswith("/real_time"):
                return httpx.Response(
                    200,
                    json={
                        "code": 0,
                        "time": "1800000040",
                        "data": {
                            "outdoor": {
                                "temperature": {
                                    "time": station_time,
                                    "unit": "°C",
                                    "value": "27.5",
                                }
                            }
                        },
                    },
                )
            self.assertEqual(query["cycle_type"], "4hour")
            return httpx.Response(
                200, json={"code": 40010, "msg": "application", "data": []}
            )

        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
            client = EcowittClient(self.live_config, http)
            reading = await client.current()
            self.assertEqual(reading.at, int(station_time))
            self.assertEqual(reading.values, {"temperature": 27.5})
            with self.assertRaisesRegex(
                WeatherError, "^Ecowitt rejected the application key\\.$"
            ):
                await client.history("30d")

    async def test_ecowitt_rejects_redirects_even_when_client_follows_them(self):
        hosts = []

        def handler(request):
            hosts.append(request.url.host)
            return httpx.Response(302, headers={"Location": "https://other.example"})

        async with httpx.AsyncClient(
            transport=httpx.MockTransport(handler), follow_redirects=True
        ) as http:
            with self.assertRaisesRegex(WeatherError, "HTTP 302"):
                await EcowittClient(self.live_config, http).current()
        self.assertEqual(hosts, ["api.ecowitt.net"])

    async def test_ecowitt_accepts_empty_history_but_rejects_malformed_payload(self):
        for data, error in [([], None), ("invalid", "invalid sensor data")]:
            with self.subTest(data=data):
                response = httpx.Response(200, json={"code": 0, "data": data})
                async with httpx.AsyncClient(
                    transport=httpx.MockTransport(lambda _, result=response: result)
                ) as http:
                    client = EcowittClient(self.live_config, http)
                    if error:
                        with self.assertRaisesRegex(WeatherError, error):
                            await client.history("24h")
                    else:
                        self.assertEqual((await client.history("24h")).rows, [])

    async def test_missing_credentials_make_no_request(self):
        http = AsyncMock(spec=httpx.AsyncClient)
        client = EcowittClient(
            Config(
                ecowitt_application_key=" ",
                ecowitt_api_key="test-key",
                ecowitt_mac="test-device",
            ),
            http,
        )
        with self.assertRaises(WeatherError):
            await client.current()
        with self.assertRaises(WeatherError):
            await client.history("24h")
        http.get.assert_not_awaited()

    async def test_invalid_ecowitt_url_makes_no_request(self):
        http = AsyncMock(spec=httpx.AsyncClient)
        for url in (
            "http://api.ecowitt.net/api/v3",
            "https://user:pass@api.ecowitt.net/api/v3",
            "https://api.ecowitt.net/api/v3?query=test",
        ):
            with self.subTest(url=url):
                config = self.live_config.model_copy(update={"ecowitt_base_url": url})
                with self.assertRaisesRegex(WeatherError, "base URL"):
                    await EcowittClient(config, http).current()
        http.get.assert_not_awaited()

    async def test_stale_last_good_and_no_fallback(self):
        provider = AsyncMock()
        good = current_reading(
            {"outdoor": {"temperature": {"value": "25", "time": str(int(time.time()))}}}
        )
        provider.current.side_effect = [
            WeatherError("Unavailable"),
            good,
            WeatherError("Unavailable"),
        ]
        weather = WeatherService(Config(_env_file=None), provider)
        self.assertEqual(weather.snapshot().status.state, "empty")
        await weather.refresh()
        self.assertIsNone(weather.snapshot().reading)
        self.assertEqual(weather.snapshot().status.state, "error")
        await weather.refresh()
        self.assertEqual(weather.snapshot().status.state, "fresh")
        await weather.refresh()
        self.assertEqual(weather.snapshot().status.state, "stale")
        self.assertEqual(weather.snapshot().reading, good)
        self.assertEqual(weather.snapshot().status.source, "ecowitt")

    async def test_shared_history_cache(self):
        history = History(source="ecowitt", period="24h", interval_minutes=5, rows=[])
        provider = AsyncMock()
        provider.history.return_value = history
        now = int(time.time())
        first, second = [
            Current(at=at, values={"temperature": 25}, measured_at={"temperature": at})
            for at in (now - 5, now)
        ]
        provider.current.side_effect = [first, second, second]
        service = WeatherService(Config(_env_file=None), provider)
        await service.refresh()
        self.assertEqual(
            [row.at for row in (await service.history("24h")).rows], [now - 5]
        )
        await service.refresh()
        await service.refresh()
        latest = await service.history("24h")
        self.assertEqual([row.at for row in latest.rows], [now - 5, now])
        self.assertEqual(service.snapshot().history_revision, 2)
        provider.history.assert_awaited_once_with("24h")

    async def test_live_history_uses_sensor_time_and_preserves_uncovered_archive_samples(
        self,
    ):
        slot = int(time.time()) // 300 * 300 - 300
        provider = AsyncMock()
        provider.history.return_value = historical_rows(
            {
                "outdoor": {
                    "temperature": {"list": {str(slot - 300): 24, str(slot): 25}},
                    "humidity": {"list": {str(slot): 72}},
                },
                "rainfall": {"daily": {"list": {str(slot): 0.6}}},
                "pressure": {"relative": {"list": {str(slot + 15): 1009}}},
            },
            "24h",
            5,
        )
        provider.current.return_value = Current(
            at=slot + 20,
            values={"temperature": 26.5, "rain": 0},
            measured_at={"temperature": slot + 15, "rain": slot + 20},
        )
        service = WeatherService(Config(_env_file=None), provider)
        await service.refresh()
        result = await service.history("24h")
        self.assertEqual(result.live_from, slot + 15)
        self.assertEqual(
            [(row.at, row.values) for row in result.rows],
            [
                (slot - 300, {"temperature": 24}),
                (slot, {"humidity": 72}),
                (slot + 15, {"temperature": 26.5, "pressure": 1009}),
                (slot + 20, {"rain": 0}),
            ],
        )

    async def test_live_samples_remain_available_when_the_archive_fails(self):
        provider = AsyncMock()
        provider.history.side_effect = WeatherError("Archive unavailable.")
        now = int(time.time())
        provider.current.return_value = Current(
            at=now, values={"temperature": 26.5}, measured_at={"temperature": now}
        )
        service = WeatherService(Config(_env_file=None), provider)
        await service.refresh()
        result = await service.history("24h")
        self.assertEqual(result.archive_error, "Archive unavailable.")
        self.assertEqual(result.live_from, now)
        self.assertEqual(result.rows[0].values, {"temperature": 26.5})

    async def test_live_waiters_receive_the_next_poll(self):
        provider = AsyncMock()
        provider.current.return_value = Current(
            at=1800000000,
            values={"temperature": 25},
            measured_at={"temperature": 1800000000},
        )
        service = WeatherService(Config(_env_file=None), provider)
        with patch("app.weather.LIVE_WAIT_SECONDS", 0.01):
            self.assertIsNone((await service.wait_for_snapshot(0)).reading)
        viewers = [asyncio.create_task(service.wait_for_snapshot(0)) for _ in range(2)]
        await asyncio.sleep(0)
        self.assertTrue(all(not viewer.done() for viewer in viewers))
        await service.refresh()
        for snapshot in await asyncio.wait_for(asyncio.gather(*viewers), 0.5):
            self.assertEqual(snapshot.reading, provider.current.return_value)
            self.assertIsNotNone(snapshot.status.last_attempt)
        provider.current.assert_awaited_once()

    async def test_partial_and_invalid_measurements(self):
        result = historical_rows(
            {
                "outdoor": {
                    "temperature": {"list": {"1700000000": "0", "1700000300": "--"}}
                }
            },
            "24h",
            5,
        )
        self.assertEqual(result.rows[0].values, {"temperature": 0})
        self.assertIsNone(result.rows[1].values["temperature"])
        with self.assertRaises(WeatherError):
            current_reading(
                {"outdoor": {"temperature": {"value": "nan", "time": "1700000000"}}}
            )

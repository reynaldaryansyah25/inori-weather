import time
import unittest
from unittest.mock import AsyncMock, patch
from uuid import uuid4

import httpx
from fastapi.testclient import TestClient

from app.config import Config
from app.demo import DemoAccounts
from app.ecowitt import EcowittClient, WeatherError, current_reading, historical_rows
from app.main import create_app
from app.mock import MockWeather
from app.weather import WeatherService


class AccessContract(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(
            create_app(DemoAccounts(), Config(weather_provider="mock"))
        )
        self.client.__enter__()
        self.addCleanup(self.client.__exit__, None, None, None)

    def auth(self, email):
        login = self.client.post(
            "/api/demo/login", json={"email": email, "password": "StationDemo01!"}
        )
        self.assertEqual(login.status_code, 200)
        return {"Authorization": "Bearer " + login.json()["access_token"]}

    def test_station_and_period_contract(self):
        self.assertEqual(self.client.get("/api/weather/current").status_code, 401)
        headers = self.auth("viewer@inori.example")
        current = self.client.get("/api/weather/current", headers=headers).json()
        status = self.client.get("/api/weather/status", headers=headers).json()
        self.assertEqual(current["status"], status)
        self.assertEqual(status["source"], "mock")
        for period, count in [("24h", 288), ("7d", 336), ("30d", 180)]:
            result = self.client.get(
                "/api/weather/history", params={"period": period}, headers=headers
            )
            self.assertEqual(len(result.json()["rows"]), count)
        self.assertEqual(
            self.client.get(
                "/api/weather/history?period=1y", headers=headers
            ).status_code,
            422,
        )

    def test_roles_preferences_and_revocation(self):
        admin = self.auth("admin@inori.example")
        viewer = self.auth("viewer@inori.example")
        me = self.client.get("/api/users/me", headers=viewer).json()["id"]
        self.assertEqual(self.client.get("/api/users", headers=viewer).status_code, 403)
        self.assertEqual(
            self.client.patch(
                "/api/users/" + me, headers=viewer, json={"role": "admin"}
            ).status_code,
            403,
        )
        saved = self.client.patch(
            "/api/users/" + me,
            headers=viewer,
            json={"units": "imperial", "timezone": "Asia/Tokyo"},
        )
        self.assertEqual(saved.json()["timezone"], "Asia/Tokyo")
        self.assertEqual(
            self.client.patch(
                "/api/users/" + me, headers=admin, json={"is_active": False}
            ).status_code,
            200,
        )
        self.assertEqual(
            self.client.get("/api/weather/current", headers=viewer).status_code, 401
        )
        self.assertEqual(
            self.client.post(
                "/api/demo/login",
                json={"email": "viewer@inori.example", "password": "StationDemo01!"},
            ).status_code,
            401,
        )

    def test_account_creation_duplicate_and_logout(self):
        admin = self.auth("admin@inori.example")
        data = {
            "email": "new@inori.example",
            "password": "StationDemo01!",
            "full_name": "New operator",
            "role": "viewer",
        }
        self.assertEqual(
            self.client.post("/api/users", headers=admin, json=data).status_code, 201
        )
        self.assertEqual(
            self.client.post("/api/users", headers=admin, json=data).status_code, 409
        )
        user = self.auth(data["email"])
        self.assertEqual(
            self.client.post("/api/demo/logout", headers=user).status_code, 204
        )
        self.assertEqual(
            self.client.get("/api/users/me", headers=user).status_code, 401
        )

    def test_production_entry_has_no_demo_session(self):
        with TestClient(create_app(config=Config(weather_provider="mock"))) as prod:
            self.assertEqual(prod.post("/api/demo/login", json={}).status_code, 404)
            self.assertEqual(prod.get("/api/weather/history").status_code, 401)


class WeatherContract(unittest.IsolatedAsyncioTestCase):
    async def test_ecowitt_transport_and_provider_error(self):
        station_time = "1800000000"

        def handler(req):
            query = req.url.params
            self.assertEqual(query["temp_unitid"], "1")
            self.assertEqual(query["pressure_unitid"], "3")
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
            self.assertIn("outdoor", query["call_back"])
            return httpx.Response(200, json={"code": 40010, "data": []})

        cfg = Config(
            ecowitt_base_url="https://station.example/api/v3",
            ecowitt_application_key="application",
            ecowitt_api_key="test-key",
            ecowitt_mac="test-device",
        )
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
            client = EcowittClient(cfg, http)
            reading = await client.current()
            self.assertEqual(reading.at, int(station_time))
            self.assertEqual(reading.values, {"temperature": 27.5})
            with self.assertRaisesRegex(WeatherError, "unsuccessful response"):
                await client.history("30d")

    async def test_missing_credentials_make_no_request(self):
        http = AsyncMock(spec=httpx.AsyncClient)
        client = EcowittClient(
            Config(ecowitt_application_key="", ecowitt_api_key="", ecowitt_mac=""), http
        )
        with self.assertRaises(WeatherError):
            await client.current()
        with self.assertRaises(WeatherError):
            await client.history("24h")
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
        weather = WeatherService(Config(weather_provider="ecowitt"), provider)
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

    async def test_mock_alignment_and_shared_history_cache(self):
        with patch("time.time", return_value=1800000000):
            mock = MockWeather()
            current = await mock.current()
            with patch("time.time", return_value=1800000301):
                history = await mock.history("24h")
            self.assertEqual(current.values, history.rows[-1].values)
            self.assertEqual(current.at, history.rows[-1].at)
        provider = AsyncMock()
        provider.history.return_value = history
        service = WeatherService(Config(), provider)
        await service.history("24h")
        await service.history("24h")
        provider.history.assert_awaited_once_with("24h")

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


class SupabaseContract(unittest.IsolatedAsyncioTestCase):
    async def test_token_and_profile_both_checked(self):
        from fastapi import HTTPException

        from app.auth import SupabaseAccounts

        user_id = str(uuid4())
        calls = []
        server_key = "sb_secret_example"

        def handler(request):
            calls.append(request.url.path)
            self.assertEqual(request.headers["apikey"], server_key)
            if request.url.path == "/auth/v1/user":
                self.assertEqual(
                    request.headers["authorization"], "Bearer sample-user-token"
                )
                return httpx.Response(200, json={"id": user_id})
            self.assertNotIn("authorization", request.headers)
            self.assertEqual(request.url.params["id"], "eq." + user_id)
            return httpx.Response(200, json=[])

        cfg = Config(
            supabase_url="https://station.example",
            supabase_service_role_key=server_key,
        )
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
            with self.assertRaises(HTTPException) as exc:
                await SupabaseAccounts(cfg, http).identify("sample-user-token")
            self.assertEqual(exc.exception.status_code, 403)
        self.assertEqual(calls, ["/auth/v1/user", "/rest/v1/profiles"])

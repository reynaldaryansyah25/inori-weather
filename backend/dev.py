"""Loopback-only local development entry point with disposable demo accounts."""

import uvicorn

from app.demo import DemoAccounts
from app.main import create_app

if __name__ == "__main__":
    uvicorn.run(create_app(demo=DemoAccounts()), host="127.0.0.1", port=8000)

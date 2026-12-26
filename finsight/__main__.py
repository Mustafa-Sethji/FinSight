"""Run the API and the built React dashboard with python -m finsight."""

import uvicorn

from .settings import config
from .web import create_app

if __name__ == "__main__":
    uvicorn.run(
        create_app(),
        host="127.0.0.1",
        port=config("FINSIGHT_PORT", cast=int, default=8000),
    )

"""Local settings. Only the model name is included in API responses."""

from pathlib import Path

from starlette.config import Config

ROOT = Path(__file__).resolve().parents[1]
env_file = ROOT / ".env"
config = Config(env_file if env_file.exists() else None)

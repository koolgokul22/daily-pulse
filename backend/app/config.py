from pathlib import Path
from zoneinfo import ZoneInfo

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent
PLACEHOLDER_KEY = "your_key_here"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", extra="ignore")

    AI_PROVIDER: str = "openrouter"
    LLM_API_KEY: str = ""
    # Small, non-reasoning model chosen for low cost and fast replies (see docs/developer-guide.md).
    MODEL_NAME: str = "baidu/ernie-5.5-flash-preview:free"
    APP_TIMEZONE: str = "Asia/Kolkata"
    # Comma-separated, for example "http://localhost:5173,http://localhost:3000".
    CORS_ORIGINS: str = "http://localhost:5173"
    DATA_DIR: Path = BACKEND_DIR / "data"

    @property
    def cors_origins(self) -> list[str]:
        return [
            origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()
        ]

    @property
    def timezone(self) -> ZoneInfo:
        return ZoneInfo(self.APP_TIMEZONE)

    def require_api_key(self) -> None:
        """Fail fast at startup if the key is missing or still the placeholder."""
        if not self.LLM_API_KEY or self.LLM_API_KEY == PLACEHOLDER_KEY:
            raise RuntimeError(
                "LLM_API_KEY is missing or still the placeholder. Set it in backend/.env."
            )


settings = Settings()

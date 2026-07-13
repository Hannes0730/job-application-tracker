from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "TalentPipeline"
    environment: str = "local"
    postgres_host: str = "postgres"
    postgres_port: int = 5432
    postgres_db: str = "talentpipeline"
    postgres_user: str = "talentpipeline"
    postgres_password: str = "change-me"
    jwt_secret: str = "change-me"
    openai_api_key: str = ""
    openai_base_url: str = "https://api.openai.com/v1"
    openai_model: str = "gpt-4o-mini"
    gemini_api_key: str = ""
    gemini_base_url: str = "https://generativelanguage.googleapis.com"
    gemini_model: str = "gemini-3.5-flash"
    email_sync_enabled: bool = False
    email_sync_interval_seconds: int = 3600
    email_sync_imap_host: str = ""
    email_sync_imap_port: int = 993
    email_sync_imap_username: str = ""
    email_sync_imap_password: str = ""
    email_sync_mailbox: str = "INBOX"
    cors_origins: list[str] = ["http://localhost:3000", "http://localhost:5173"]


@lru_cache
def get_settings() -> Settings:
    return Settings()

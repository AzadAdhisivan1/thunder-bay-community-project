from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """App settings. Values come from environment variables or a .env file."""

    database_url: str = "postgresql+psycopg://thunderlink:thunderlink@localhost:5432/thunderlink"
    # Comma-separated list of allowed frontend origins.
    cors_origins: str = "http://localhost:5173"
    # Signs log-in tokens (US-09). The default is for local development only:
    # set JWT_SECRET to a long random value on any shared or hosted server.
    jwt_secret: str = "dev-only-secret-change-me-before-deploying"
    token_ttl_hours: int = 24
    # bcrypt work factor. 12 is the standard; the tests lower it to 4 so they stay fast.
    bcrypt_rounds: int = 12

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()

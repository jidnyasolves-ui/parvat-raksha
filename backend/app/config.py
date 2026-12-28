import os
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    app_name: str = "ParvatRaksha FastAPI Backend"
    sql_host: str = os.getenv("SQL_HOST", "localhost")
    sql_port: int = int(os.getenv("SQL_PORT", "5432"))
    sql_db_name: str = os.getenv("SQL_DB_NAME", "parvatraksha")
    sql_user: str = os.getenv("SQL_USER", "postgres")
    sql_password: str = os.getenv("SQL_PASSWORD", "")
    jwt_secret_key: str = os.getenv("JWT_SECRET_KEY", "")
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 120
    admin_emails: str = os.getenv("ADMIN_EMAILS", "")

    @property
    def sqlalchemy_database_uri(self) -> str:
        from urllib.parse import quote_plus
        return (
            f"postgresql+psycopg2://{quote_plus(self.sql_user)}:"
            f"{quote_plus(self.sql_password)}@{self.sql_host}:{self.sql_port}/{self.sql_db_name}"
        )


settings = Settings()

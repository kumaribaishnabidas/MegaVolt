import os
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

_IS_PRODUCTION = os.getenv("APP_ENV", "").strip().lower() == "production" or os.getenv("RENDER", "").strip().lower() == "true"
_configured_database_url = os.getenv("DATABASE_URL", "").strip()
if _IS_PRODUCTION and not _configured_database_url:
    raise RuntimeError("DATABASE_URL must be configured in production; no development fallback is permitted.")
DATABASE_URL = _configured_database_url or "postgresql+psycopg://megavolt:megavolt@localhost:5432/megavolt"

# Render supplies PostgreSQL-standard postgres:// / postgresql:// URLs.
# This project uses psycopg 3, so select its SQLAlchemy dialect explicitly.
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = "postgresql+psycopg://" + DATABASE_URL[len("postgres://"):]
elif DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = "postgresql+psycopg://" + DATABASE_URL[len("postgresql://"):]

engine = create_engine(DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

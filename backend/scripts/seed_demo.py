"""Seed or restore only MegaVolt's isolated judge-demo environment.

Run from backend/: python scripts/seed_demo.py
Restore demo data only: python scripts/seed_demo.py --restore
"""
import argparse

from app.database import Base, SessionLocal, engine
from app.demo_seed import ensure_demo_seeded, restore_demo_data
from app.migrations import run_schema_migrations
from app import models  # noqa: F401 - registers all mapped tables with Base


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--restore", action="store_true", help="replace only demo-tenant records with the initial seed")
    args = parser.parse_args()
    Base.metadata.create_all(bind=engine)
    run_schema_migrations(engine)
    with SessionLocal() as db:
        if args.restore:
            confirmation = input("This will replace demo-only records. Type RESTORE-DEMO to continue: ")
            if confirmation != "RESTORE-DEMO":
                raise SystemExit("Demo restoration cancelled.")
            changed = restore_demo_data(db)
            print("Demo environment restored." if changed else "Demo environment was already in its initial state.")
        else:
            created = ensure_demo_seeded(db)
            print("Demo environment seeded." if created else "Demo environment already exists; no records were changed.")


if __name__ == "__main__":
    main()

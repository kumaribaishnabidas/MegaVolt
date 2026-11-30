#!/usr/bin/env python3
"""Check relative Markdown links in the documentation index."""
from pathlib import Path
import re
ROOT = Path(__file__).resolve().parents[1]
INDEX = ROOT / "docs" / "DOCUMENTATION_INDEX.md"
LINK_RE = re.compile(r"\[[^\]]+\]\(([^)]+)\)")
def main():
    missing = []
    for target in LINK_RE.findall(INDEX.read_text(encoding="utf-8")):
        if target.startswith(("http://", "https://", "#")):
            continue
        path = (INDEX.parent / target.split("#", 1)[0]).resolve()
        if not path.exists():
            missing.append(target)
    if missing:
        print("Broken documentation-index links:")
        for target in missing:
            print(f"- {target}")
        return 1
    print("Documentation index links: OK")
    return 0
if __name__ == "__main__":
    raise SystemExit(main())

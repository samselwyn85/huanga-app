#!/usr/bin/env python3
"""
Assemble the team guide into one self-contained file.

Injects the same embedded typefaces the tool uses, so the guide can be
emailed and opened with no internet and no login — the same promise the tool
itself makes. Output lands in public/, which Vite copies verbatim into the
build, so it publishes alongside the tool at /guide.html.

    python tools/build_guide.py
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

SRC = Path("docs/guide.src.html")
FONTS = Path("src/styles/fonts.css")
OUT = Path("public/guide.html")
PLACEHOLDER = "/*<!--FONTS-->*/"


def main() -> None:
    for path in (SRC, FONTS):
        if not path.exists():
            raise SystemExit(f"Missing {path}. Run tools/build_fonts.py first if it is the fonts.")

    html = SRC.read_text(encoding="utf-8")
    if PLACEHOLDER not in html:
        raise SystemExit(f"{SRC} has no {PLACEHOLDER} marker to inject the fonts into.")

    fonts = FONTS.read_text(encoding="utf-8")
    # Strip the generated-file header; the guide carries its own comments.
    fonts = re.sub(r"^/\*.*?\*/\s*", "", fonts, count=1, flags=re.S)

    html = html.replace(PLACEHOLDER, fonts.strip())

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(html, encoding="utf-8")

    faces = html.count("data:font/woff2")
    external = re.findall(r'(?:src|href)="https?://[^"]+"', html)
    # Links out to the tool and to Treasury are fine; a resource request is not.
    resources = [u for u in external if not u.startswith('href="https://samselwyn85')]

    print(f"Wrote {OUT} — {OUT.stat().st_size / 1024:.0f} KB, {faces} embedded font files")
    if resources:
        print("WARNING: the guide reaches for external resources:", *resources, sep="\n  ")
    else:
        print("Self-contained: no external resource requests.")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:  # noqa: BLE001
        print(f"Could not build the guide: {exc}", file=sys.stderr)
        raise SystemExit(1)

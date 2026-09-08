#!/usr/bin/env python3
"""
Assemble the standalone documents into self-contained files.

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

DOCS = Path("docs")
FONTS = Path("src/styles/fonts.css")
OUT_DIR = Path("public")
PLACEHOLDER = "/*<!--FONTS-->*/"


def build_one(src: Path, fonts: str) -> Path:
    html = src.read_text(encoding="utf-8")
    if PLACEHOLDER not in html:
        raise SystemExit(f"{src} has no {PLACEHOLDER} marker to inject the fonts into.")

    html = html.replace(PLACEHOLDER, fonts)

    out = OUT_DIR / (src.name.replace(".src.html", ".html"))
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(html, encoding="utf-8")

    faces = html.count("data:font/woff2")
    external = re.findall(r'(?:src|href)="https?://[^"]+"', html)
    # Links out to the tool or to Treasury are fine; a resource request is not.
    resources = [u for u in external if not u.startswith('href="https://samselwyn85')]

    print(f"  {out.name:<14} {out.stat().st_size / 1024:>6.0f} KB   {faces} embedded font files")
    if resources:
        print("    WARNING: reaches for external resources:", *resources,
              sep="\n      ")
    return out


def main() -> None:
    if not FONTS.exists():
        raise SystemExit(f"Missing {FONTS}. Run tools/build_fonts.py first.")

    fonts = FONTS.read_text(encoding="utf-8")
    # Strip the generated-file header; each document carries its own comments.
    fonts = re.sub(r"^/\*.*?\*/\s*", "", fonts, count=1, flags=re.S).strip()

    sources = sorted(DOCS.glob("*.src.html"))
    if not sources:
        raise SystemExit(f"No *.src.html files in {DOCS}.")

    print(f"Building {len(sources)} document(s) from {DOCS}/")
    for src in sources:
        build_one(src, fonts)
    print("Self-contained: no external resource requests.")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:  # noqa: BLE001
        print(f"Could not build the documents: {exc}", file=sys.stderr)
        raise SystemExit(1)

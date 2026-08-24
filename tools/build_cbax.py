#!/usr/bin/env python3
"""
Build the Huanga CBAx data layer from the Treasury CBAx spreadsheet model.

Reads the 'Database' sheet of the official workbook and emits a normalised,
vintage-stamped JSON file that the app consumes. No value is ever invented or
adjusted here: every figure is copied from the workbook as published.

When Treasury releases a new CBAx model, drop the .xlsx into data/ and re-run:

    python tools/build_cbax.py data/cbax-model-oct25.xlsx

Source: The Treasury, CBAx Spreadsheet Model. Licensed CC BY 4.0.
https://www.treasury.govt.nz/publications/guide/cbax-spreadsheet-model
"""

from __future__ import annotations

import hashlib
import json
import re
import sys
import zipfile
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path

NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"

# The Database sheet's column order, as published.
COLS = [
    "row", "domain", "description", "value2026", "valueRaw", "unit",
    "party", "sector", "yearOfData", "source1", "source2", "source3",
    "explanation",
]

# Treasury's own data is inconsistent about casing. Normalise without
# changing meaning, and keep the original around for auditing.
DOMAIN_CANON = {
    "environmental amenity": "Environmental amenity",
    "income, consumption and wealth": "Income, consumption and wealth",
    "work, care and volunteering": "Work, care and volunteering",
    "cultural capability and belonging": "Cultural capability and belonging",
    "family and friends": "Family and friends",
    "subjective wellbeing": "Subjective wellbeing",
    "engagement and voice": "Engagement and voice",
    "leisure and play": "Leisure and play",
    "housing": "Housing",
    "health": "Health",
    "safety": "Safety",
    "knowledge and skills": "Knowledge and skills",
}
PARTY_CANON = {"government": "government", "non-government": "non-government"}


def col_index(ref: str) -> int:
    letters = re.match(r"([A-Z]+)", ref).group(1)
    n = 0
    for ch in letters:
        n = n * 26 + (ord(ch) - 64)
    return n - 1


def read_shared_strings(z: zipfile.ZipFile) -> list[str]:
    out: list[str] = []
    root = ET.fromstring(z.read("xl/sharedStrings.xml"))
    for si in root:
        out.append("".join(t.text or "" for t in si.iter(NS + "t")))
    return out


def find_sheet(z: zipfile.ZipFile, name: str) -> str:
    """Resolve a sheet name to its worksheet part, via the workbook rels."""
    wb = z.read("xl/workbook.xml").decode("utf-8", "replace")
    rid = None
    for m in re.finditer(r'<sheet[^>]*name="([^"]+)"[^>]*r:id="(rId\d+)"', wb):
        if m.group(1).strip().lower() == name.lower():
            rid = m.group(2)
            break
    if rid is None:
        raise SystemExit(f"No sheet named {name!r} in this workbook.")

    rels = z.read("xl/_rels/workbook.xml.rels").decode("utf-8", "replace")
    for m in re.finditer(r'Id="(%s)"[^>]*Target="([^"]+)"' % rid, rels):
        return "xl/" + m.group(2).lstrip("/")
    raise SystemExit(f"Could not resolve {rid} to a worksheet part.")


def read_sheet(z: zipfile.ZipFile, part: str, shared: list[str]) -> dict[int, dict[int, str]]:
    rows: dict[int, dict[int, str]] = {}
    root = ET.fromstring(z.read(part))
    for r in root.iter(NS + "row"):
        cells: dict[int, str] = {}
        for c in r.iter(NS + "c"):
            kind = c.get("t")
            v = c.find(NS + "v")
            inline = c.find(NS + "is")
            if kind == "s" and v is not None:
                val = shared[int(v.text)]
            elif kind == "inlineStr" and inline is not None:
                val = "".join(t.text or "" for t in inline.iter(NS + "t"))
            elif v is not None:
                val = v.text or ""
            else:
                val = ""
            cells[col_index(c.get("r"))] = val.strip()
        if cells:
            rows[int(r.get("r"))] = cells
    return rows


def to_number(raw: str):
    if raw in ("", None):
        return None
    try:
        return float(raw)
    except ValueError:
        return None


def build(xlsx: Path) -> dict:
    digest = hashlib.sha256(xlsx.read_bytes()).hexdigest()
    z = zipfile.ZipFile(xlsx)
    shared = read_shared_strings(z)
    raw = read_sheet(z, find_sheet(z, "Database"), shared)

    entries = []
    skipped_blank = 0

    for ri in sorted(raw):
        if ri <= 2:  # title row and header row
            continue
        cells = raw[ri]
        rec = {name: cells.get(i, "") for i, name in enumerate(COLS)}

        # The workbook keeps ~28 empty rows at the bottom as an "add your own"
        # area. A row without a description carries no value.
        if not rec["description"] or not rec["row"]:
            skipped_blank += 1
            continue

        value2026 = to_number(rec["value2026"])
        if value2026 is None:
            skipped_blank += 1
            continue

        domain_raw = rec["domain"]
        party_raw = rec["party"]
        sources = [s for s in (rec["source1"], rec["source2"], rec["source3"]) if s]

        entries.append({
            "row": int(float(rec["row"])),
            "description": rec["description"],
            # Treasury publishes costs as negative and gains as positive.
            # Both are kept verbatim; `direction` states which it is so the
            # app never has to guess the sign.
            "value": round(value2026, 2),
            "direction": "cost" if value2026 < 0 else "benefit",
            "valueAtSource": to_number(rec["valueRaw"]),
            "unit": rec["unit"][:1].upper() + rec["unit"][1:] if rec["unit"] else "",
            "domain": DOMAIN_CANON.get(domain_raw.lower(), domain_raw),
            "domainAtSource": domain_raw,
            "party": PARTY_CANON.get(party_raw.lower(), party_raw.lower()),
            "sector": rec["sector"],
            "yearOfData": rec["yearOfData"],
            "sources": sources,
            "explanation": rec["explanation"],
        })

    seen = Counter(e["row"] for e in entries)
    duplicates = sorted(r for r, n in seen.items() if n > 1)

    return {
        "vintage": {
            "model": xlsx.name,
            "label": "CBAx Spreadsheet Model — October 2025 (Budget 2026)",
            "priceYear": 2026,
            "publisher": "The Treasury, New Zealand",
            "licence": "CC BY 4.0",
            "url": "https://www.treasury.govt.nz/publications/guide/cbax-spreadsheet-model",
            "sha256": digest,
            "sheet": "Database",
        },
        "discountRates": {
            # Treasury circular 2024/15. The alternate-rate test is mandatory.
            "nonCommercial": {"primary": 0.02, "sensitivity": 0.08,
                              "term": [{"toYear": 30, "rate": 0.02},
                                       {"toYear": 100, "rate": 0.015},
                                       {"toYear": None, "rate": 0.01}]},
            "commercial": {"primary": 0.08, "sensitivity": 0.02,
                           "term": [{"toYear": None, "rate": 0.08}]},
        },
        "guidance": {
            "lengthOfImpactYears": [2, 5],
            "robustReturnRange": [1, 2],
            "maxHorizonYears": 50,
            "citation": "CBAx Tool User Guidance, November 2025",
        },
        "count": len(entries),
        "skippedBlankRows": skipped_blank,
        "duplicateRowNumbers": duplicates,
        "entries": entries,
    }


def main() -> None:
    src = Path(sys.argv[1] if len(sys.argv) > 1 else "data/cbax-model-oct25.xlsx")
    if not src.exists():
        raise SystemExit(f"Cannot find {src}. Download the model from Treasury and pass its path.")

    data = build(src)

    out_json = Path("src/data/cbax.json")
    out_json.parent.mkdir(parents=True, exist_ok=True)
    out_json.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")

    domains = Counter(e["domain"] for e in data["entries"])
    parties = Counter(e["party"] for e in data["entries"])

    print(f"Source   {src.name}  sha256 {data['vintage']['sha256'][:16]}…")
    print(f"Wrote    {out_json}  —  {data['count']} impact values "
          f"({data['skippedBlankRows']} blank rows skipped)")
    if data["duplicateRowNumbers"]:
        print(f"WARNING  duplicate row numbers: {data['duplicateRowNumbers']}")
    print(f"Party    " + ", ".join(f"{k} {v}" for k, v in parties.most_common()))
    print("Domains")
    for name, n in domains.most_common():
        print(f"  {n:>4}  {name or '(blank)'}")


if __name__ == "__main__":
    main()

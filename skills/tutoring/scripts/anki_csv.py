#!/usr/bin/env python3
"""Export flashcards to an Anki-importable CSV with file headers.

Input: a JSON file holding a list of cards:
  [{"front": "...", "back": "...", "tags": ["accounting", "adjusting"]}, ...]
"tags" is optional (list of strings or a space-separated string).

Output: CSV with Anki file headers (Anki 2.1.54+, see
https://docs.ankiweb.net/importing/text-files.html):
  #separator:Comma / #html:true / #columns:Front,Back,Tags /
  #notetype:<name> / #deck:<name> / #tags column:3

Usage:
  python3 anki_csv.py cards.json out.csv --deck "Accounting::Adjusting" [--notetype Basic]
Fields are HTML: newlines become <br>, and &, <, > are escaped unless --raw-html.
"""
from __future__ import annotations

import argparse
import csv
import html
import json
import sys
from pathlib import Path

COLUMNS = ("Front", "Back", "Tags")
TAGS_COLUMN = 3  # 1-based, matches COLUMNS


def to_field(text: str, raw_html: bool) -> str:
    body = text if raw_html else html.escape(text, quote=False)
    return body.replace("\r\n", "\n").replace("\n", "<br>")


def to_tags(tags: object) -> str:
    if tags is None:
        return ""
    items = tags.split() if isinstance(tags, str) else [str(t) for t in tags]  # type: ignore[union-attr]
    # Anki tags cannot contain spaces; hierarchical tags use "::".
    return " ".join(t.strip().replace(" ", "_") for t in items if t.strip())


def validate(cards: object) -> list[dict]:
    if not isinstance(cards, list) or not cards:
        raise ValueError("input must be a non-empty JSON list of cards")
    for i, card in enumerate(cards):
        if not isinstance(card, dict) or not str(card.get("front", "")).strip() or not str(card.get("back", "")).strip():
            raise ValueError(f"card {i} needs non-empty 'front' and 'back'")
    return cards


def write_csv(cards: list[dict], out: Path, deck: str, notetype: str, raw_html: bool) -> int:
    with out.open("w", encoding="utf-8", newline="") as fh:
        fh.write("#separator:Comma\n#html:true\n")
        fh.write(f"#columns:{','.join(COLUMNS)}\n")
        fh.write(f"#notetype:{notetype}\n#deck:{deck}\n#tags column:{TAGS_COLUMN}\n")
        writer = csv.writer(fh, quoting=csv.QUOTE_MINIMAL, lineterminator="\n")
        for card in cards:
            writer.writerow([to_field(str(card["front"]), raw_html), to_field(str(card["back"]), raw_html), to_tags(card.get("tags"))])
    return len(cards)


def main(argv: list[str]) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("cards_json", type=Path)
    p.add_argument("out_csv", type=Path)
    p.add_argument("--deck", required=True, help='e.g. "Accounting::Adjusting entries" (:: makes subdecks)')
    p.add_argument("--notetype", default="Basic", help="existing note type name, default Basic")
    p.add_argument("--raw-html", action="store_true", help="fields already contain HTML; do not escape")
    args = p.parse_args(argv)
    try:
        cards = validate(json.loads(args.cards_json.read_text(encoding="utf-8")))
        n = write_csv(cards, args.out_csv, args.deck, args.notetype, args.raw_html)
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    print(f"wrote {n} cards to {args.out_csv} (deck {args.deck!r}, note type {args.notetype!r})")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

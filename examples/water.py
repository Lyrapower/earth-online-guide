"""Print a bilingual concordance from the bundled Tao Te Ching. Python 3.9+."""
import json
import sys
from pathlib import Path


def matches(term):
    path = Path(__file__).resolve().parents[1] / "data" / "ddj.json"
    for section in json.loads(path.read_text(encoding="utf-8"))["sections"]:
        zh, en = ("\n".join(section[key]) for key in ("zh", "en"))
        if term.casefold() in zh.casefold() or term.casefold() in en.casefold():
            yield section["n"], zh, en


if __name__ == "__main__":
    query = " ".join(sys.argv[1:] or ["上善若水"]).strip()
    if not query:
        sys.exit("Enter a Chinese or English phrase.")
    hits = list(matches(query))
    if not hits:
        sys.exit("No matching chapter.")
    for number, original, translation in hits:
        print(f"Chapter {number}\n{original}\n\n{translation}\n")
        print(f"https://lyrapower.github.io/Lyrapower/earth-online-guide/#/b/ddj/{number}\n")

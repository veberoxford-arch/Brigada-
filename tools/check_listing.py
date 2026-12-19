"""Checks the Google Play length limits for every language in store/listing.md."""
import re, os
txt = open(os.path.join(os.path.dirname(__file__), "..", "store", "listing.md"), encoding="utf-8").read()
ok = True
for block in re.split(r"\n## ", txt)[1:]:
    lang = block.split("\n", 1)[0].strip()
    parts = dict(re.findall(r"### (.+?)\n(.*?)(?=\n### |\n---|\Z)", block, re.S))
    for name, limit in [("Название", 30), ("Краткое описание", 80), ("Полное описание", 4000)]:
        n = len(parts[name].strip())
        flag = "OK " if n <= limit else "TOO LONG"
        ok &= n <= limit
        print(f"{flag} {lang:6} {name:17} {n}/{limit}")
print("ALL OK" if ok else "FIX NEEDED")

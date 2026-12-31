#!/usr/bin/env python3
"""Build the v7 homepage into public/index.html (run after build_v6.py).
Reuses the v6 shared CSS/JS (header, menu, fonts) and adds hashed v7 home CSS/JS."""
import hashlib, pathlib, re
R = pathlib.Path(__file__).resolve().parents[2]
SRC = R / "site-src" / "v7"
PUB = R / "public"

def emit(name, ext):
    data = (SRC / f"home.{ext}").read_bytes()
    h = hashlib.sha256(data).hexdigest()[:8]
    sub = "css" if ext == "css" else "js"
    for old in (PUB / sub).glob(f"v7-home.*.{ext}"):
        old.unlink()
    (PUB / sub / f"v7-home.{h}.{ext}").write_bytes(data)
    return f"/{sub}/v7-home.{h}.{ext}"

def shared(prefix, ext):
    sub = "css" if ext == "css" else "js"
    hits = sorted((PUB / sub).glob(f"{prefix}.*.{ext}"))
    if not hits:
        raise SystemExit(f"missing {prefix} {ext}: run build_v6.py first")
    return f"/{sub}/{hits[-1].name}"

html = (SRC / "home.html").read_text()
html = (html.replace("{{SITE_CSS}}", shared("v6-site", "css"))
            .replace("{{SITE_JS}}", shared("v6-site", "js"))
            .replace("{{HOME_CSS}}", emit("home", "css"))
            .replace("{{HOME_JS}}", emit("home", "js")))
assert "{{" not in html
(PUB / "index.html").write_text(html)
print("v7 home ->", PUB / "index.html", len(html), "bytes")

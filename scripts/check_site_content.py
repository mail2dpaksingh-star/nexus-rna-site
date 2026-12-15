#!/usr/bin/env python3
"""Source-level smoke test for the public research communication pages."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit, unquote

ROOT = Path(__file__).resolve().parents[1]
DYNAMIC_DIALOG_TARGETS = {
    "index.html": {
        "monthly-science-updates": "assets/nexus-monthly-science.js",
        "mrna-display-library": "assets/nexus-peptide-display.js",
    }
}
PAGES = [
    "index.html",
    "tools/index.html",
    "services.html",
    "services/molecular-genomic.html",
    "services/rna-design.html",
    "services/ai-drug-development.html",
    "services/delivery-therapeutic.html",
]

class Scan(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links=[]
        self.ids=set()
        self.images=[]
    def handle_starttag(self, tag, attrs):
        a=dict(attrs)
        if a.get("id"):
            self.ids.add(a["id"])
        if tag=="a" and a.get("href"):
            self.links.append(a["href"])
        if tag=="img":
            self.images.append(a)

def verify():
    failures=[]
    for name in PAGES:
        file=ROOT/name
        text=file.read_text(encoding="utf-8")
        parsed=Scan()
        parsed.feed(text)
        if name.startswith("services/"):
            if text.count('class="portfolio-output-summary"')!=1:
                failures.append(f"{name}: missing tangible inputs and outputs")
            if 'portfolio-honest-scope' not in text:
                failures.append(f"{name}: missing research scope")
            if text.count('data-nexus-site-theme="1"')!=1:
                failures.append(f"{name}: duplicate/missing theme marker")
            if "nexus-site-theme nexus-site-theme" in text:
                failures.append(f"{name}: duplicated body class")
        if name=="index.html" and not all(x in text for x in
                  ("rna-platform-guide","rna-hero-ctas","Know what is available")):
            failures.append("Homepage workflow guide missing")
        if name=="tools/index.html" and "directory-clarity" not in text:
            failures.append("Tool availability explanations missing")
        for href in parsed.links:
            x=urlsplit(href)
            if x.scheme or x.netloc or href.startswith(("mailto:","tel:","javascript:")):
                continue
            if x.path:
                path=(ROOT/x.path.lstrip("/") if x.path.startswith("/") else file.parent/x.path)
                path=Path(unquote(str(path)))
                if path.is_dir():
                    path=path/"index.html"
                if not path.is_file():
                    failures.append(f"{name}: broken internal link {href}")
            elif x.fragment and x.fragment not in parsed.ids:
                source = DYNAMIC_DIALOG_TARGETS.get(name, {}).get(x.fragment)
                if not source or not (ROOT / source).is_file():
                    failures.append(f"{name}: missing on-page anchor {href}")
                elif ("a[href=\"#" + x.fragment + "\"]") not in (ROOT / source).read_text(encoding="utf-8"):
                    failures.append(f"{name}: dynamic dialog handler missing for {href}")
        if len(parsed.ids)!=len(set(parsed.ids)):
            failures.append(f"{name}: duplicate HTML IDs")
    if failures:
        raise SystemExit("\n".join(failures))
    print(f"Verified copy, research scope and internal link targets across {len(PAGES)} public pages.")

if __name__=="__main__":
    verify()

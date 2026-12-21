"""Build the public hub and add navigation to each HTML document in sites/."""
from html.parser import HTMLParser
from pathlib import Path
from shutil import copytree, copy2

HOME = """<a data-hub-home href="https://quasarx35.github.io/?home" target="_top" style="all:initial;box-sizing:border-box;position:fixed;bottom:calc(12px + env(safe-area-inset-bottom,0px));left:calc(12px + env(safe-area-inset-left,0px));z-index:2147483646;display:inline-flex;align-items:center;min-height:44px;padding:0 15px;border:1px solid #ffffff55;border-radius:10px;background:#17181e;color:#fff;font:500 16px/1.3 system-ui,sans-serif;box-shadow:0 2px 10px #0003;cursor:pointer">← Home</a>"""

class Document(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.html = html
        self.already_linked = False
        self.end = None
        self.feed(html)
        self.close()

    def handle_starttag(self, tag, attrs):
        if tag == "a" and "data-hub-home" in dict(attrs):
            self.already_linked = True

    def handle_endtag(self, tag):
        if tag in ("body", "html") and self.end is None:
            line, col = self.getpos()
            self.end = sum(len(s)+1 for s in self.html.split("\n")[:line-1]) + col

    def render(self):
        if self.already_linked:
            return self.html
        end = self.end if self.end is not None else len(self.html)
        return self.html[:end] + HOME + self.html[end:]

if __name__ == "__main__":
    dest = Path("_site")
    dest.mkdir(exist_ok=True)
    # Copy public assets only. Never ship the workflow or Git metadata.
    for item in Path(".").iterdir():
        if item.name.startswith(".") or item == dest or item.is_symlink():
            continue
        if item.is_dir():
            copytree(item, dest/item.name, symlinks=True, dirs_exist_ok=True)
        else:
            copy2(item, dest/item.name)
    for file in dest.rglob("*"):
        if file.is_symlink():
            raise ValueError("Remove symlink from published content: " + str(file))
    for page in (dest/"sites").rglob("*"):
        if page.suffix.lower() in (".html", ".htm") and page.is_file():
            html = page.read_bytes().decode("utf-8")
            page.write_bytes(Document(html).render().encode("utf-8"))

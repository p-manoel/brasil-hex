"""Copy the static site to dist/, ready for any static host. Nothing is uploaded.

    dist/index.html, og-image.png, LICENSE     stable addresses; serve index.html without a long cache
    dist/a/<version>/{js,css,data}             versioned: may be cached for ever

<version> is a hash of the whole site, so any change gives new addresses and the same input gives the same output.
Only web/ goes in (not web/dev/ or dot files), plus LICENSE, which the MIT licence requires to travel with the code.
It refuses to build if a file is a link, has an unexpected type, is a copy of a raw or interim data file, or carries a
column name of the CAPES file, which holds personal data.
"""

from __future__ import annotations

import gzip
import hashlib
import shutil
from pathlib import Path

from .build.votes import PRODUCES
from .core.paths import DIST, INTERIM, RAW, ROOT, WEB

SKIP_DIRS = {"dev"}
TYPES = {".html", ".css", ".js", ".mjs", ".json", ".png", ".jpg", ".svg", ".ico", ".woff2", ".webmanifest", ".txt"}
AT_ROOT = {"index.html", "og-image.png", "favicon.ico", "favicon.svg", "robots.txt"}
VOTES = [n.removesuffix(".json") for n in PRODUCES]  # one file per state
DATA = ["world", "weights", "munis", "cities", "states", "nation", "lenses", "sources"]  # required
MORE_DATA = [*VOTES, "munis_more", "citizens", "districts", "infrastructure", "protected", "resources", "wonders", "flights", "reservoirs", "disasters", "works", "prisons", "outlook", "services", "spending", "exports", "payroll", "state_gov", "congress", "bills", "powers", "ministries", "acts", "positions", "amendments", "audit"]
PERSONAL = [b"NM_DOCENTE", b"NR_DOCUMENTO_DOCENTE", b"TP_DOCUMENTO_DOCENTE", b"AN_NASCIMENTO_DOCENTE", b"Id_SERVIDOR_PORTAL", b"txNomeParlamentar"]

# The only addresses that depend on where the page is: (file, text to find, what it becomes). Everything else is
# relative to the module that asks for it and moves with it.
REWRITES = [("index.html", 'href="css/', 'href="{base}css/'),
            ("index.html", 'src="js/', 'src="{base}js/'),
            ("js/app/data.js", "fetch(`data/", "fetch(`{base}data/")]


def _refuse(why: str):
    raise SystemExit(f"package: refused: {why}")


def site_files(web: Path) -> dict[str, bytes]:
    """{path inside the site: bytes} of everything that may be published."""
    out = {}
    for f in sorted(web.rglob("*")):
        rel = f.relative_to(web)
        if rel.parts[0] in SKIP_DIRS or any(p.startswith(".") for p in rel.parts):
            continue
        name = rel.as_posix()
        if f.is_symlink():
            _refuse(f"web/{name} is a link")
        if f.is_dir():
            continue
        if f.suffix.lower() not in TYPES:
            _refuse(f"web/{name}: unexpected file type")
        if rel.parts[0] == "data" and not (len(rel.parts) == 2 and f.suffix == ".json" and f.stem in DATA + MORE_DATA):
            _refuse(f"web/{name} is not a data file of the contract")
        out[name] = f.read_bytes()
    missing = [p for p in ["index.html", "js/main.js", *(f"data/{n}.json" for n in DATA)] if p not in out]
    if missing:
        _refuse(f"missing {', '.join(missing)} (run build first)")
    return out


def refuse_private(files: dict[str, bytes], private: list[Path]) -> None:
    """No file may be a copy of one under `private` (raw and interim data) or carry the CAPES personal columns."""
    sizes: dict[int, list] = {}
    for name, body in files.items():
        for word in PERSONAL:
            if word in body:
                _refuse(f"web/{name} contains {word.decode()}, a column of the CAPES file with personal data")
        sizes.setdefault(len(body), []).append((name, hashlib.sha256(body).digest()))
    for folder in private:
        for f in folder.rglob("*"):
            if f.is_file() and f.stat().st_size in sizes:  # hash only the candidates: raw/ is large
                with open(f, "rb") as fh:
                    digest = hashlib.file_digest(fh, "sha256").digest()
                for name, d in sizes[f.stat().st_size]:
                    if d == digest and files[name]:
                        _refuse(f"web/{name} is a copy of {folder.name}/{f.relative_to(folder).as_posix()}")


def version_of(files: dict[str, bytes]) -> str:
    h = hashlib.sha256()
    for name in sorted(files):
        h.update(f"{name}\0{len(files[name])}\0".encode())
        h.update(files[name])
    return h.hexdigest()[:10]


def build_dist(web: Path = WEB, dist: Path = DIST, private=(RAW, INTERIM), licence: Path = ROOT / "LICENSE") -> str:
    """Write dist/ from web/ and return the version. dist/ is left as it was if anything is refused."""
    files = site_files(web)
    refuse_private(files, [p for p in private if p.exists()])
    if not licence.is_file():
        _refuse("LICENSE is missing")
    version = version_of(files)
    base = f"a/{version}/"
    for name, old, new in REWRITES:
        text = files[name].decode("utf-8")
        if old not in text:
            _refuse(f"web/{name} no longer contains {old!r}; update REWRITES in pipeline/package.py")
        files[name] = text.replace(old, new.format(base=base)).encode("utf-8")
    files["LICENSE"] = licence.read_bytes()

    tmp = dist.with_name(dist.name + ".part")
    shutil.rmtree(tmp, ignore_errors=True)
    for name, body in files.items():
        target = tmp / (name if name in AT_ROOT or name == "LICENSE" else base + name)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(body)
    shutil.rmtree(dist, ignore_errors=True)
    tmp.rename(dist)
    return version


def sizes(dist: Path) -> list[tuple[str, int, int]]:
    """(path, bytes, bytes gzipped) per file; images are served as they are."""
    out = []
    for f in sorted(p for p in dist.rglob("*") if p.is_file()):
        body = f.read_bytes()
        packed = len(body) if f.suffix in (".png", ".jpg", ".woff2") else len(gzip.compress(body, 9, mtime=0))
        out.append((f.relative_to(dist).as_posix(), len(body), packed))
    return out


def cmd_package() -> None:
    version = build_dist()
    rows = sizes(DIST)
    print(f"{'kB':>9} {'gzip kB':>9}")
    for name, raw, packed in rows:
        if "/data/" in name:
            print(f"{raw / 1000:9.0f} {packed / 1000:9.0f}  {name}")
    for label, part in (("css", "/css/"), ("js", "/js/")):
        sel = [r for r in rows if part in r[0]]
        print(f"{sum(r[1] for r in sel) / 1000:9.0f} {sum(r[2] for r in sel) / 1000:9.0f}  {label} ({len(sel)} files)")
    print(f"{sum(r[1] for r in rows) / 1000:9.0f} {sum(r[2] for r in rows) / 1000:9.0f}  total ({len(rows)} files)")
    print(f"dist/ is ready, version {version}. Nothing was uploaded.")

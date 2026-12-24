"""Helpers shared by the map-layer sources: municipality names, recorded POST/range downloads, readers.

Not a source itself (no Source subclass), so the registry ignores it.
"""

from __future__ import annotations

import hashlib
import json
import unicodedata
import urllib.request
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from ..core import fetch
from ..core.paths import RAW
from ..core.store import atomic_write_text, load_interim

UFS = {"11": "RO", "12": "AC", "13": "AM", "14": "RR", "15": "PA", "16": "AP", "17": "TO", "21": "MA", "22": "PI",
       "23": "CE", "24": "RN", "25": "PB", "26": "PE", "27": "AL", "28": "SE", "29": "BA", "31": "MG", "32": "ES",
       "33": "RJ", "35": "SP", "41": "PR", "42": "SC", "43": "RS", "50": "MS", "51": "MT", "52": "GO", "53": "DF"}


# --- municipality names ---------------------------------------------------------


def norm(name: str) -> str:
    """Accent-, case- and punctuation-free form of a place name."""
    s = unicodedata.normalize("NFKD", name or "").encode("ascii", "ignore").decode().upper()
    return "".join(c for c in s if c.isalnum())


# Spellings that differ from the IBGE list (old or variant names filed by other agencies).
ALIASES = {("SE", "AMPAROSAOFRANCISCO"): "AMPARODOSAOFRANCISCO", ("RN", "ARES"): "AREZ",
           ("MG", "BARAODEMONTEALTO"): "BARAODOMONTEALTO", ("MT", "SANTOANTONIODOLEVERGER"): "SANTOANTONIODELEVERGER",
           ("RN", "BOASAUDE"): "JANUARIOCICCO", ("RN", "JANUARIOCICCOBOASAUDE"): "JANUARIOCICCO",
           ("BA", "MUQUEMDESAOFRANCISCO"): "MUQUEMDOSAOFRANCISCO",
           ("PB", "SAODOMINGOSDEPOMBAL"): "SAODOMINGOS",
           ("TO", "SAOVALERIODANATIVIDADE"): "SAOVALERIO",
           ("SP", "EMBU"): "EMBUDASARTES", ("SC", "PICARRAS"): "BALNEARIOPICARRAS", ("SP", "FLORINIA"): "FLORINEA",
           ("PE", "BELEMDESAOFRANCISCO"): "BELEMDOSAOFRANCISCO", ("PA", "ELDORADODOSCARAJAS"): "ELDORADODOCARAJAS",
           ("RO", "ALVORADADOESTE"): "ALVORADADOOESTE", ("MT", "POXOREO"): "POXOREU",
           ("MA", "GOVERNADOREDISONLOBAO"): "RIBEIRAOZINHODOMARANHAO", ("MG", "DONAEUSEBIA"): "DONAEUZEBIA",
           ("MG", "SAOTHOMEDASLETRAS"): "SAOTOMEDASLETRAS", ("RN", "AUGUSTOSEVERO"): "CAMPOGRANDE",
           ("RN", "ACU"): "ASSU", ("RR", "SAOLUIZ"): "SAOLUIZDOANAUA", ("SE", "GRACHOCARDOSO"): "GRACCHOCARDOSO",
           ("TO", "FORTALEZADOTABOCAO"): "TABOCAO"}


class MuniNames:
    """(uf, name) -> IBGE code, from the ibge_localidades interim. `misses` collects what did not match."""

    def __init__(self):
        self.by_name: dict[tuple[str, str], str] = {}
        for code, m in load_interim("ibge_localidades")["muni"].items():
            uf = m.get("uf") or ""
            uf = UFS.get(str(uf), str(uf))
            if len(uf) != 2:
                uf = UFS[code[:2]]
            self.by_name[(uf, norm(m["name"]))] = code
        self.misses: set[tuple[str, str]] = set()

    def __call__(self, uf: str, name: str) -> str | None:
        key = (uf, norm(name))
        code = self.by_name.get(key) or self.by_name.get((uf, ALIASES.get(key, "")))
        if code is None:
            self.misses.add((uf, name))
        return code


# --- recorded downloads ----------------------------------------------------------


def record(source_id: str, rel_path: str, url: str, **extra) -> Path:
    """Manifest entry (url, sha256, bytes, date) for a file under data/raw/<source_id>/ written by the caller."""
    path = RAW / source_id / rel_path
    blob = path.read_bytes()
    manifest = fetch.read_manifest(source_id)
    manifest[rel_path] = {"url": url, "sha256": hashlib.sha256(blob).hexdigest(), "bytes": len(blob),
                          "retrieved": datetime.now(timezone.utc).isoformat(timespec="seconds"), **extra}
    atomic_write_text(fetch.manifest_path(source_id), json.dumps(manifest, indent=2, sort_keys=True))
    return path


def request_to(source, url: str, rel_path: str, *, force: bool = False, body: dict | None = None,
               headers: dict | None = None, note: dict | None = None, timeout: int = 180) -> Path:
    """POST (with `body`) or header-bearing GET saved under data/raw and recorded like any download."""
    dest = source.raw_dir / rel_path
    if dest.exists() and not force:
        return dest
    if fetch.OFFLINE:
        raise fetch.OfflineError(f"--offline: {source.id}/{rel_path} is not cached ({url})")
    data = json.dumps(body).encode() if body is not None else None
    h = {"User-Agent": fetch.USER_AGENT, **({"Content-Type": "application/json"} if data else {}), **(headers or {})}
    print(f"    ↓ {url} → {rel_path}")
    with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=h), timeout=timeout) as r:
        blob = r.read()
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_name(dest.name + ".part")
    tmp.write_bytes(blob)
    tmp.replace(dest)
    record(source.id, rel_path, url, **({"request_body": body} if body is not None else {}), **(note or {}))
    return dest


# --- vector files ---------------------------------------------------------------


def unzip(path: Path) -> Path:
    """Extract a zip into an empty sibling folder (flat names only) and return it."""
    out = path.with_name(path.name + ".d")
    if not out.exists():
        out.mkdir()
        with zipfile.ZipFile(path) as z:
            for i in z.infolist():
                name = Path(i.filename).name
                if name and not i.is_dir():
                    (out / name).write_bytes(z.read(i))
    return out


def shapefile(path: Path) -> Path:
    return sorted(unzip(path).glob("*.shp"))[0]


def rings(geom, tolerance: float = 0.004) -> list[list[list]]:
    """A lon/lat (multi)polygon simplified and rounded, as [[outer, hole, ...], ...]."""
    g = geom.simplify(tolerance, preserve_topology=True)
    polys = getattr(g, "geoms", [g])
    out = []
    for p in polys:
        if p.geom_type != "Polygon" or p.is_empty:
            continue
        out.append([[[round(x, 4), round(y, 4)] for x, y, *_ in ring.coords] for ring in [p.exterior, *p.interiors]])
    return out


def lines(geom, tolerance: float = 0.002) -> list[list]:
    g = geom.simplify(tolerance)
    return [[[round(x, 4), round(y, 4)] for x, y, *_ in part.coords] for part in getattr(g, "geoms", [g])
            if part.geom_type == "LineString" and len(part.coords) > 1]


def br_float(text: str) -> float | None:
    """'1.234,5' -> 1234.5; blank or dash -> None."""
    t = (text or "").strip().replace(".", "").replace(",", ".") if "," in (text or "") else (text or "").strip()
    try:
        return float(t)
    except ValueError:
        return None

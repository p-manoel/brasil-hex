"""TabNet, DataSUS's table builder: ask for a table by municipality, read it, add up several of them.

An answer has one row per municipality with something to count, and a total. Rows that are left out are zeros: asked for them
(zeradas=exibirlz), TabNet prints "-", which its legend defines as a numeric zero. Codes have six digits. What has no known
municipality comes in "MUNICIPIO IGNORADO" rows, one per state, and in "000000 Ignorado ou exterior".
"""

from __future__ import annotations

import html
import re
from pathlib import Path
from urllib.parse import quote

from ..core import fetch
from .ibge_localidades import by_prefix6

URL = "https://tabnet.datasus.gov.br/cgi/tabcgi.exe?"
NO_COLUMN = "--Não-Ativa--"


def body(line: str, column: str, count: str, dbf: str, **filters: str) -> str:
    """The form as the site sends it: Latin-1, with the option values of the page's own lists."""
    form = {"Linha": line, "Coluna": column, "Incremento": count, "Arquivos": dbf, **filters, "formato": "prn", "mostre": "Mostra"}
    return "&".join(f"{quote(k, encoding='latin-1', safe='')}={quote(v, encoding='latin-1', safe='')}" for k, v in form.items())


def lines(text: str) -> list[str]:
    return re.findall(r'^"[^\n]*;[^\n]*$', html.unescape(text), re.M)


def download(source_id: str, definition: str, form: str, file: str, *, force: bool = False) -> None:
    path = fetch.download_post(source_id, URL + definition, form, file, force=force)
    if not lines(path.read_text(encoding="latin-1")):  # errors also arrive as a page with status 200
        fetch.discard(source_id, file)
        raise ValueError(f"{source_id}: TabNet answered {file} without a table")


def parse(text: str, columns: dict[str, str]) -> tuple[dict[str, dict], dict, dict]:
    """(rows by six-digit code, what has no known municipality, the table's own total). `columns`: start of a heading -> key."""
    split = [[c.strip().strip('"') for c in line.split(";")] for line in lines(text)]
    if not split:
        raise ValueError("TabNet: no table in the answer")
    at = {}
    for start, key in columns.items():
        found = [i for i, c in enumerate(split[0]) if c.startswith(start)]
        if len(found) != 1:
            raise ValueError(f"TabNet: {len(found)} columns start with {start!r}")
        at[key] = found[0]
    rows, unknown, total = {}, dict.fromkeys(at, 0), None
    for cells in split[1:]:
        n = {k: 0 if cells[i] == "-" else int(cells[i]) for k, i in at.items()}
        if "IGNORADO" in cells[0].upper():
            unknown = {k: v + n[k] for k, v in unknown.items()}
        elif (m := re.match(r"(\d{6}) ", cells[0])) and m[1] not in rows:
            rows[m[1]] = n
        elif cells[0] == "Total" and total is None:
            total = n
        else:
            raise ValueError(f"TabNet: unexpected row {cells[0]!r}")
    for k in at:
        if total is None or sum(r[k] for r in rows.values()) + unknown[k] != total[k]:
            raise ValueError(f"TabNet: rows do not add up to the table's total ({k})")
    return rows, unknown, total


MONTHS = "Jan Fev Mar Abr Mai Jun Jul Ago Set Out Nov Dez".split()


def check_period(name: str, text: str) -> None:
    """The period the page prints must be the one in the file's name (births_2025.html, doctors_2026-11.html)."""
    if not (want := re.search(r"_(\d{4})(?:-(\d\d))?\.html$", name)):
        return
    period = f"{MONTHS[int(want[2]) - 1]}/{want[1]}" if want[2] else want[1]
    got = re.search(r"Período:</b>\s*([^<\s]+)\s*<", html.unescape(text), re.I)
    if not got or got[1] != period:
        raise ValueError(f"TabNet: {name} is for {got[1] if got else 'no period'}, not {period}")


def add_up(paths: list[Path], columns: dict[str, str]) -> tuple[dict[str, dict], dict, dict]:
    """parse() of several tables with the same columns, added up, by 7-digit code."""
    codes, muni = by_prefix6(), {}
    unplaced, total = dict.fromkeys(columns.values(), 0), dict.fromkeys(columns.values(), 0)
    for path in paths:
        text = path.read_text(encoding="latin-1")
        check_period(path.name, text)
        rows, unknown, whole = parse(text, columns)
        if strange := sorted(rows.keys() - codes.keys()):
            raise ValueError(f"TabNet: {path.name} has unknown municipality codes {strange}")
        for six, n in rows.items():
            old = muni.setdefault(codes[six], dict.fromkeys(n, 0))
            muni[codes[six]] = {k: old[k] + v for k, v in n.items()}
        unplaced = {k: v + unknown[k] for k, v in unplaced.items()}
        total = {k: v + whole[k] for k, v in total.items()}
    return dict(sorted(muni.items())), unplaced, total

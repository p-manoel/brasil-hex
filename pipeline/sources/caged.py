"""Formal jobs created and lost in twelve months (Novo Caged, Ministry of Labour), by municipality of the employer and by sector.

The balance is hirings minus separations. Each month has three files: MOV (declared on time), FOR (declared late) and EXC (cancelled declarations).
Balance = MOV + FOR - EXC, counted in the month the move happened. It equals, month by month, the change in the published stock (Banco Central, series
28763), which `process` checks.

The files hold one record per move, without names. Each is unpacked into a temporary folder, added up and deleted: only sums leave this module.
Unpacking needs `bsdtar` (part of macOS; libarchive-tools on Linux).

A job counts where the employer is registered, not where the worker lives. A municipality without a move has a balance of zero: the file covers the
whole country. Moves with the code 999999 have no municipality: they are kept apart in `unplaced` and count only in the national total.
"""

from __future__ import annotations

import shutil
import subprocess
import tempfile
from collections import Counter
from pathlib import Path

from ..core.source import Source, SourceInfo
from .ibge_localidades import IbgeLocalidades, by_prefix6

MONTHS = ["202511", "202512", *(f"2026{m:02d}" for m in range(1, 11))]
KINDS = {"MOV": 1, "FOR": 1, "EXC": -1}
URL = "ftp://ftp.mtps.gov.br/pdet/microdados/NOVO%20CAGED/{year}/{month}/{name}"
GROUPS = ("farm", "industry", "construction", "trade", "services", "unknown")
GROUP = {"A": "farm", **dict.fromkeys("BCDE", "industry"), "F": "construction", "G": "trade", **dict.fromkeys("HIJKLMNOPQRSTU", "services"), "Z": "unknown"}
NOWHERE = "999999"
PUBLISHED = {"MOV": 3_271, "FOR": 10_929}  # balance of the files of the last month


def summarise(archive: Path) -> list[tuple]:
    """[(month of the move, 6-digit municipality, section, balance)] of one file, unpacked, added up and deleted."""
    import duckdb

    tool = shutil.which("bsdtar")
    if not tool:
        raise RuntimeError("caged: bsdtar is needed to open the .7z files")
    tmp = Path(tempfile.mkdtemp(prefix="caged"))
    try:
        subprocess.run([tool, "-xf", str(archive), "-C", str(tmp)], check=True)
        (text,) = tmp.glob("*.txt")
        return duckdb.execute(
            'select "competênciamov", "município", "seção", sum("saldomovimentação"::int)::int '
            "from read_csv(?, delim=';', header=true, all_varchar=true, quote='') group by all order by all", [str(text)]).fetchall()
    finally:
        shutil.rmtree(tmp)


def add_up(files: dict[tuple[str, str], list], codes: dict[str, str]) -> tuple[dict, Counter, Counter]:
    """(IBGE code -> {net, by sector}, the same for no municipality, balance by month) from {(kind, month): rows of summarise}."""
    muni: dict[str, Counter] = {}
    unplaced, month = Counter(), Counter()
    for (kind, _), rows in files.items():
        for when, place, section, balance in rows:
            if when not in MONTHS:  # a late declaration of an older move
                continue
            if place != NOWHERE and place not in codes:
                raise ValueError(f"caged: unknown municipality {place}")
            n = KINDS[kind] * balance
            row = unplaced if place == NOWHERE else muni.setdefault(codes[place], Counter())
            row["net"] += n
            row[GROUP[section]] += n
            month[when] += n
    return muni, unplaced, month


class Caged(Source):
    info = SourceInfo(
        id="caged",
        title="Novo Caged: admissões e desligamentos",
        publisher="Ministério do Trabalho e Emprego",
        homepage="https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/estatisticas-trabalho/novo-caged",
        license="Dados abertos do governo federal",
        description="Admissões e desligamentos com carteira assinada em 12 meses, de novembro de 2025 a outubro de 2026, com as declarações atrasadas e as exclusões. O emprego conta no município do empregador. O site usa só somas.",
        used_for=["Saldo de empregos formais"],
    )
    info_en = {
        "title": "Novo Caged: hirings and separations",
        "description": "Hirings and separations under a formal contract over 12 months, November 2025 to October 2026, with late declarations and cancellations. A job counts in the employer's municipality. The site uses sums only.",
        "used_for": ["Balance of formal jobs"],
    }
    requires = ["ibge_localidades", "bcb"]

    def names(self) -> dict[tuple[str, str], str]:
        return {(k, m): f"CAGED{k}{m}.7z" for m in MONTHS for k in KINDS}

    def fetch(self, force=False):
        IbgeLocalidades().fetch()
        for (_, m), name in self.names().items():
            self.download(URL.format(year=m[:4], month=m, name=name), name, force=force, expect_binary=True)

    def process(self):
        from .bcb import Bcb

        files = {key: summarise(self.raw_dir / name) for key, name in self.names().items()}
        for kind, want in PUBLISHED.items():
            got = sum(r[3] for r in files[kind, MONTHS[-1]])
            if got != want:
                raise ValueError(f"caged: {kind}{MONTHS[-1]} adds up to {got}, published {want}")
        muni, unplaced, month = add_up(files, by_prefix6())
        stock = dict(Bcb().points("formal_jobs")[0])
        keys = sorted(k for k in stock if k <= f"{MONTHS[-1][:4]}-{MONTHS[-1][4:]}")[-13:]
        change = {b.replace("-", ""): stock[b] - stock[a] for a, b in zip(keys, keys[1:])}
        if change != {m: month[m] for m in MONTHS}:
            raise ValueError(f"caged: the monthly balance {dict(month)} differs from the change in the stock {change}")
        row = lambda c: {"net": c["net"], **{g: c[g] for g in GROUPS}}  # noqa: E731
        return {"vintage": "Novo Caged, 10/2026", "_files": list(self.names().values()), "months": [f"{m[:4]}-{m[4:]}" for m in (MONTHS[0], MONTHS[-1])],
                "muni": {c: row(muni.get(c, Counter())) for c in IbgeLocalidades().rows()}, "unplaced": row(unplaced), "by_month": {m: month[m] for m in MONTHS}}

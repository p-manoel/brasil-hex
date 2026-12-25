"""FPM and FUNDEB money credited to each municipality in one calendar year (National Treasury, cash basis), in whole reais.

fpm     The municipality's share of federal income tax and IPI. It is NET of the 20% withheld for the FUNDEB and includes the extra
        1% instalments of July, September and December. It is federal money.
fundeb  ALL the FUNDEB money credited to the municipality: its share, by enrolment, of the state's fund (ICMS, IPVA, ITCMD, and the
        20% withheld from FPM, FPE, ITR and IPI) plus the Union's top-up. The publisher files it under "transfers by the Union", which
        misdescribes it: in 2025 state taxes were about 53% of it and the top-up about 22%. Call it "received from the FUNDEB".

The two may be added up without counting money twice: what is withheld from the FPM is not in `fpm`. Teresina's and São Paulo's own
2025 accounts (SICONFI, DCA I-C) give both figures to the cent: FPM less its FUNDEB deduction, and 1.7.5.1 + 1.7.1.5 less deductions.
FPM adds up to the Treasury's bulletin. No published 2025 total was found for the FUNDEB of the municipalities alone.

`fundeb` is null where the file has a dash in all twelve months. Brasília: the Federal District's FUNDEB is paid as a state's, in another
file. Boa Esperança do Norte (5101837), installed in 2025: it paid into the fund and received nothing under its own name.
Fernando de Noronha (2605459) has no row: it is a district of the state of Pernambuco, not a municipality, and takes no share of either.
Codes are SIAFI's; the CAUC file, by the same publisher, has them beside IBGE's for every municipality but Brasília.
"""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from .ibge_localidades import IbgeLocalidades

YEAR = 2025
SITE = "https://www.tesourotransparente.gov.br/ckan/dataset"
DATASET = f"{SITE}/3b5a779d-78f5-4602-a6b7-23ece6d60f27/resource"
FILES = {
    "fpm": ("fpm-por-municipio.csv", f"{DATASET}/d69ff32a-6681-4114-81f0-233bb6b17f58/download/fpm-por-municipio.csv"),
    "fundeb": ("fundeb-por-municipio.csv", f"{DATASET}/18d5b0ae-8037-461e-8685-3f0d7752a287/download/fundeb-por-municipio.csv"),
}
CAUC = "cauc-municipios.csv"
CAUC_URL = (
    f"{SITE}/72b5f371-0c35-4613-8076-c99c821a6410/resource/07af297a-5e59-494a-a88a-55ddfd2f4b01"
    "/download/relatorio-situacao-de-varios-entes---municipios---uf-todas---abrangencia-1.csv"
)
NORONHA = "2605459"
BRASILIA = ("9701", "5300108", "DF")
FPM_MILLIONS = 198_040.4  # Boletim FPM/FPE/IPI-Exportação, December 2025: "Até Dezembro", net of the FUNDEB's 20%


def cents(text: str) -> int | None:
    """' 1.234,56 ' -> 123456; '(1,00)' is negative; '-' is no figure. A blank cell is an error: the publisher writes the dash."""
    s = text.strip()
    if s == "-":
        return None
    negative = s.startswith("(") and s.endswith(")")
    whole, comma, part = s.strip("() ").replace(".", "").partition(",")
    if not (comma and whole.isdigit() and part.isdigit() and len(part) == 2):
        raise ValueError(f"transfers: unexpected amount {text!r}")
    return (-1 if negative else 1) * int(whole + part)


def siafi_codes(lines) -> dict[str, tuple[str, str]]:
    """SIAFI code -> (IBGE code, state)."""
    rows = [r for r in csv.reader(lines, delimiter=";") if len(r) > 4]  # the first lines are a title
    head = {name: i for i, name in enumerate(rows[0])}
    uf, ibge, siafi = (head[k] for k in ("UF", "Código IBGE", "Código SIAFI"))
    out = {BRASILIA[0]: BRASILIA[1:], **{r[siafi]: (r[ibge], r[uf]) for r in rows[1:]}}
    if len(out) != len(rows) or len({code for code, _ in out.values()}) != len(out):
        raise ValueError("transfers: a municipality code is repeated in the CAUC file")
    return out


def by_municipality(lines, codes: dict[str, tuple[str, str]], year: int) -> dict[str, int | None]:
    """IBGE code -> cents credited in the year; None if no month has a figure."""
    rows = csv.reader(lines, delimiter=";")
    head = next(rows)
    at, months = head.index(str(year)), {}
    if head[0] != "COD_MUN" or head[2] != "UF" or head[4] != "Mês":
        raise ValueError(f"transfers: unexpected header {head[:5]}")
    for r in rows:
        if not any(r):
            continue  # the file ends in empty rows
        if r[0] not in codes or codes[r[0]][1] != r[2]:
            raise ValueError(f"transfers: unknown municipality {r[:3]}")
        seen = months.setdefault(codes[r[0]][0], {})
        if r[4] in seen:
            raise ValueError(f"transfers: month repeated {r[:5]}")
        seen[r[4]] = cents(r[at])
    out = {}
    for code, seen in months.items():
        known = [v for v in seen.values() if v is not None]
        if set(seen) != {str(m) for m in range(1, 13)} or len(known) not in (0, 12):
            raise ValueError(f"transfers: {code} does not have twelve months")
        out[code] = sum(known) if known else None
    return out


class Transfers(Source):
    info = SourceInfo(
        id="transfers",
        title="Transferências Obrigatórias da União por Município: FPM e FUNDEB",
        publisher="Tesouro Nacional",
        homepage="https://www.tesourotransparente.gov.br/ckan/dataset/transferencias-obrigatorias-da-uniao-por-municipio",
        license="ODbL",
        description="FPM (já sem os 20% retidos para o Fundeb) e todo o dinheiro do Fundeb creditado a cada município no ano, "
        "inclusive a parte que vem de impostos estaduais e municipais.",
        used_for=["FPM e Fundeb recebidos"],
    )
    info_en = {
        "title": "Mandatory federal transfers by municipality: FPM and FUNDEB",
        "description": "FPM (federal revenue sharing, net of the 20% withheld for the FUNDEB) and all the FUNDEB (basic education fund) money "
        "credited to each municipality in the year, including the part that comes from state and municipal taxes.",
        "used_for": ["FPM and FUNDEB received"],
    }
    requires = ["ibge_localidades"]

    def fetch(self, force=False):
        IbgeLocalidades().fetch()
        for name, url in FILES.values():
            self.download(url, name, force=force, expect_binary=True)
        self.download(CAUC_URL, CAUC, force=force, expect_binary=True)

    def lines(self, name: str) -> list[str]:
        return (self.raw_dir / name).read_text(encoding="latin-1").splitlines()

    def process(self):
        codes, known = siafi_codes(self.lines(CAUC)), IbgeLocalidades().rows()
        got = {k: by_municipality(self.lines(name), codes, YEAR) for k, (name, _) in FILES.items()}
        for k, rows in got.items():
            if set(rows) ^ set(known) != {NORONHA}:
                raise ValueError(f"transfers: {k} and IBGE's list differ: {sorted(set(rows) ^ set(known))[:5]}")
        if None in got["fpm"].values():
            raise ValueError("transfers: a municipality without FPM")
        if abs(sum(got["fpm"].values()) / 1e8 - FPM_MILLIONS) > 0.05:
            raise ValueError(f"transfers: FPM adds up to R$ {sum(got['fpm'].values()) / 1e8:,.1f} million, the bulletin says {FPM_MILLIONS:,.1f}")
        muni = {c: {k: None if got[k][c] is None else round(got[k][c] / 100) for k in FILES} for c in sorted(got["fpm"])}
        total = {k: sum(m[k] or 0 for m in muni.values()) for k in FILES}  # of the rounded values, so that the parts add up to it
        files = [*(name for name, _ in FILES.values()), CAUC]
        return {"vintage": f"Tesouro Nacional, {YEAR}", "_files": files, "year": YEAR, "muni": muni, "total": total}

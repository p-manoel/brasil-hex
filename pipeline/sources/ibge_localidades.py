"""IBGE list of municipalities with their state and immediate region (5,571, with Boa Esperança do Norte)."""

from __future__ import annotations

import json
import unicodedata

from ..core.source import Source, SourceInfo

URL = "https://servicodados.ibge.gov.br/api/v1/localidades/municipios"
FILE = "municipios.json"


def fold(name: str) -> str:
    """Accent-, case- and punctuation-free key for matching names (always together with the state)."""
    plain = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return "".join(c for c in plain.upper() if c.isalnum())


class IbgeLocalidades(Source):
    info = SourceInfo(
        id="ibge_localidades",
        title="API de localidades do IBGE: municípios",
        publisher="IBGE",
        homepage="https://servicodados.ibge.gov.br/api/docs/localidades",
        license="Dados abertos do IBGE (citar a fonte)",
        description="Códigos, nomes, estados e regiões geográficas imediatas oficiais dos municípios.",
        used_for=["Nomes e regiões dos municípios", "Ligação com arquivos de outros órgãos"],
    )
    info_en = {
        "title": "IBGE localities API: municipalities",
        "description": "Official municipality codes, names, states and immediate geographic regions.",
        "used_for": ["Municipality names and regions", "Joining other publishers' files"],
    }

    def fetch(self, force=False):
        self.download(URL, FILE, force=force)

    def rows(self) -> dict[str, dict]:
        out = {}
        for m in json.loads((self.raw_dir / FILE).read_text(encoding="utf-8-sig")):
            region = m["regiao-imediata"]
            out[str(m["id"])] = {
                "name": m["nome"],
                "uf": region["regiao-intermediaria"]["UF"]["sigla"],
                "region_immediate": str(region["id"]),
                "region_immediate_name": region["nome"],
            }
        return dict(sorted(out.items()))

    def process(self):
        return {"vintage": "IBGE localities API, 2026", "_files": [FILE], "muni": self.rows()}


# Helpers for publishers that do not use the 7-digit code. Never compute a check digit.


def by_prefix6() -> dict[str, str]:
    """First six digits (DataSUS, MDS) -> official 7-digit code."""
    out = {code[:6]: code for code in IbgeLocalidades().rows()}
    assert len(out) >= 5570, "6-digit prefixes are not unique"
    return out


def by_name() -> dict[tuple[str, str], str]:
    """(state, folded name) -> code."""
    return {(m["uf"], fold(m["name"])): code for code, m in IbgeLocalidades().rows().items()}

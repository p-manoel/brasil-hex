"""The bodies that answer to each ministry: agencies, foundations and state companies (SIORG, the federal government's register of its own structure).

Only bodies with a legal personality of their own are kept, plus the ministries. Departments inside a ministry, such as the Federal Police, are not in this list.
"""

from __future__ import annotations

import json

from ..core.source import Source, SourceInfo

URL = "https://estruturaorganizacional.dados.gov.br/doc/estrutura-organizacional/resumida?codigoPoder=1&codigoEsfera=1"
UNION = "26"
KINDS = {"1": "company", "2": "foundation", "4": "agency", "6": "company"}  # empresa pública, fundação, autarquia, sociedade de economia mista


def last(uri: str | None) -> str | None:
    return uri.rsplit("/", 1)[-1] if uri else None


def structure(units: list[dict]) -> dict:
    """Code of a body right under the federal government -> {name, short, bodies: [[short, name, kind]]}."""
    top = {last(u["codigoUnidade"]): u for u in units if last(u["codigoTipoUnidade"]) == "orgao" and last(u["codigoUnidadePai"]) == UNION}
    out = {c: {"name": u["nome"].strip(), "short": u["sigla"].strip(), "bodies": []} for c, u in top.items()}
    for u in units:
        parent, kind = last(u["codigoUnidadePai"]), last(u["codigoTipoUnidade"])
        if kind == "entidade" and parent in out:
            out[parent]["bodies"].append([u["sigla"].strip(), " ".join(u["nome"].split()), KINDS[last(u["codigoNaturezaJuridica"])]])
    for o in out.values():
        o["bodies"].sort(key=lambda b: b[1])
    return out


class Siorg(Source):
    info = SourceInfo(
        id="siorg",
        title="Estrutura organizacional do Poder Executivo federal (SIORG)",
        publisher="Ministério da Gestão e da Inovação em Serviços Públicos",
        homepage="https://estruturaorganizacional.dados.gov.br/",
        license="Dados abertos",
        description="Lista oficial dos ministérios e das autarquias, fundações e empresas ligadas a cada um.",
        used_for=["Órgãos ligados a cada ministério"],
    )
    info_en = {
        "title": "Structure of the federal executive (SIORG)",
        "description": "Official list of the ministries and of the agencies, foundations and companies that answer to each.",
        "used_for": ["Bodies under each ministry"],
    }

    def fetch(self, force=False):
        self.download(URL, "estrutura.json", force=force, headers={"Accept": "application/json"}, expect_binary=True, resume=False)

    def process(self):
        doc = json.loads((self.raw_dir / "estrutura.json").read_text(encoding="utf-8"))
        out = structure(doc["unidades"])
        print(f"    {len(out)} bodies under the federal government, {sum(len(o['bodies']) for o in out.values())} linked to them")
        return {"vintage": f"SIORG, {doc['servico']['data']}", "_files": ["estrutura.json"], "day": doc["servico"]["data"], "bodies": out}

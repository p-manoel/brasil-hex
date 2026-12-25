"""What each municipal council spent on people in 2025, from the fiscal report the council itself sent to the Treasury (RGF, annex 1), in whole reais.

The column "TOTAL (ÚLTIMOS 12 MESES)" of the last report of the year: January to December.
active    councillors, their aides and staff at work, with the employer's contributions
retired   pensions the council pays itself; in most towns the pension fund pays them, and this is 0
gross     both, and contracts that replace staff
Another definition than the town hall's accounts, whose payroll includes the council: the two are not to be added.
A council files in one of four FORMS: every four months, or every six in towns under 50,000 residents, in the full or the simplified report.
In São Paulo and Rio de Janeiro the municipal audit court files under the same branch: it is left out, and its gross payroll is in `audit_court`.
pipeline/data/corrections_br.json (`council_payroll`) has the reports that cannot be right, and (`council_retired`) two whose pensions alone cannot: null there.
`filed` False: the Treasury's system answered all four with no report. A failed download is never that: it stops the import.
"""

import gzip
import json

from ..core.corrections import COUNCIL_PAYROLL, COUNCIL_RETIRED, corrected
from ..core.source import SourceInfo
from ._kept import bundle
from .ibge_localidades import IbgeLocalidades
from .siconfi import BRASILIA, NORONHA
from .siconfi_payroll import API, RGF, YEAR, SiconfiPayroll, branches

FORMS = (("Q", 3, "RGF"), ("S", 2, "RGF Simplificado"), ("S", 2, "RGF"), ("Q", 3, "RGF Simplificado"))


class SiconfiCouncils(SiconfiPayroll):
    info = SourceInfo(
        id="siconfi_councils",
        title="Folha das câmaras municipais (Siconfi, RGF, anexo 1)",
        publisher="Tesouro Nacional",
        homepage="https://siconfi.tesouro.gov.br/",
        license="ODbL",
        description="Quanto cada câmara municipal gastou com pessoal em 12 meses, no relatório de gestão fiscal que ela mesma entregou ao Tesouro.",
        used_for=["Folha das câmaras municipais"],
    )
    info_en = {
        "title": "Payroll of the municipal councils (Siconfi, RGF, annex 1)",
        "description": "How much each municipal council spent on people over 12 months, in the fiscal report it sent to the National Treasury itself.",
        "used_for": ["Payroll of the municipal councils"],
    }
    requires = ["ibge_localidades"]

    def report(self, code: str, force: bool) -> dict:
        """{form, items} of the first form with a report, kept in one file. form None: all four were empty."""
        path = self.raw_dir / f"rgf{YEAR}" / f"{code}.json.gz"
        if path.exists() and not force:
            with gzip.open(path, "rt", encoding="utf-8") as f:
                return json.load(f)
        found = {"form": None, "items": []}
        for often, number, kind in FORMS:
            query = f"rgf?an_exercicio={YEAR}&in_periodicidade={often}&nr_periodo={number}&co_tipo_demonstrativo={kind.replace(' ', '%20')}&no_anexo=RGF-Anexo%2001&co_esfera=M&co_poder=L"
            if items := self.pages(query, code):
                found = {"form": [often, number, kind], "items": items}
                break
        path.parent.mkdir(parents=True, exist_ok=True)
        part = path.with_name(path.name + ".part")
        with gzip.open(part, "wt", encoding="utf-8") as f:
            json.dump(found, f, ensure_ascii=False)
        part.replace(path)
        return found

    def councils(self) -> list[str]:
        return [c for c in IbgeLocalidades().rows() if c != BRASILIA]

    def fetch(self, force=False):
        IbgeLocalidades().fetch()

        def content():
            out = {}
            for c in self.councils():
                r = self.report(c, force)
                out[c] = {"form": r["form"], "items": [x for x in r["items"] if x["cod_conta"] in RGF and x["coluna"].startswith("TOTAL (")]}
            return out

        bundle(self.id, API + f"rgf?an_exercicio={YEAR}&no_anexo=RGF-Anexo%2001&co_esfera=M&co_poder=L&id_ente=<code>", f"councils-{YEAR}.json", content,
               "one answer per council; only the totals", force=force)

    def process(self):
        got = json.loads((self.raw_dir / f"councils-{YEAR}.json").read_text(encoding="utf-8"))
        if set(got) != set(self.councils()):
            raise ValueError("siconfi_councils: the download is not complete")
        muni, courts = {BRASILIA: {"filed": False, "pay": None}}, {}
        for c, r in got.items():
            own = [x for x in r["items"] if x["instituicao"].startswith("Câmara ")]
            if other := [x for x in r["items"] if x not in own]:
                if not all(x["instituicao"].startswith("Tribunal de Contas do Município") for x in other):
                    raise ValueError(f"siconfi_councils: {c} has the report of another body")
                courts[c] = branches(other)["gross"]
            muni[c] = {"filed": r["form"] is not None, "pay": branches(own)}
        for c, x in corrected(COUNCIL_PAYROLL).items():
            muni[c]["pay"] = x["value"]
        for c, x in corrected(COUNCIL_RETIRED).items():
            muni[c]["pay"] = {**muni[c]["pay"], "retired": x["value"], "gross": None}
        if muni[NORONHA]["filed"]:
            raise ValueError("siconfi_councils: Fernando de Noronha has a council now")
        return {"vintage": f"Tesouro Nacional, Siconfi, RGF {YEAR}", "_files": [f"councils-{YEAR}.json"], "year": YEAR, "audit_court": courts, "muni": dict(sorted(muni.items()))}

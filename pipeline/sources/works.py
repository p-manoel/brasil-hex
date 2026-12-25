"""Obrasgov.br: construction works with federal money that are stalled, unfinished or under way.

The public API is paged, so each answer is stored as one JSON file that keeps only the fields named in KEEP: the addresses,
the companies and the free-text justifications (which may name people) are never written to disk.
"""

from __future__ import annotations

import json
import re
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from ..core import fetch
from ..core.source import Source, SourceInfo

API = "https://api-publica.obrasgov.gestao.gov.br/obras"
SITUATIONS = {"stalled": "Paralisada", "unfinished": "Inacabada", "running": "Em execução"}
KEEP = ("id_projeto_investimento", "desc_nome", "situacao", "uf_principal", "dt_inicial_prevista", "dt_final_prevista",
        "sistema_resp", "organizacao_resp", "investimentos_previstos", "eixos_tipos", "pins")
HISTORY = ("id_projeto_investimento", "descricao_historico_situacao_investimento", "data_historico_situacao_investimento")
PROGRESS = ("id_projeto_investimento", "percentual_execucao_fisica", "dt_atualizacao_execucao")
PAGE, THREADS = 200, 4
MIN_VALUE, MAX_VALUE = 1_000, 1e9  # R$ 0.01 is a placeholder; a billion or more is a budget line or a typing error
POINT = re.compile(r"POINT\s*\(\s*(-?[\d.]+)\s+(-?[\d.]+)")  # the API's own latitude/longitude fields are cut wrong in some pins
PERSON_NUMBER = re.compile(r"\d{3}\.?\d{3}\.?\d{3}-\d{2}")  # the shape of a taxpayer number (CPF)


def _page(path: str, query: dict) -> dict:
    req = urllib.request.Request(f"{API}/{path}?{urllib.parse.urlencode(query)}", headers={"User-Agent": fetch.USER_AGENT})
    for wait in (2, 5, None):
        try:
            with urllib.request.urlopen(req, timeout=90) as r:
                return json.load(r)
        except (OSError, ValueError):
            if wait is None:
                raise
            time.sleep(wait)


class Works(Source):
    info = SourceInfo(
        id="works",
        title="Obrasgov.br: obras com recursos federais",
        publisher="MGI (Ministério da Gestão e da Inovação em Serviços Públicos)",
        homepage="https://www.gov.br/obrasgov",
        license="Dados abertos do governo federal",
        description="Obras com dinheiro federal cadastradas no Obrasgov como paralisadas, inacabadas ou em execução. O cadastro é "
        "parcial: em abril de 2025 o TCU contava 11.469 obras paralisadas em outras bases.",
        used_for=["Camada Obras paradas", "Painéis de cidade, estado e município"],
    )
    info_en = {
        "title": "Obrasgov.br: works with federal money",
        "description": "Works with federal money registered in Obrasgov as stalled, unfinished or under way. The register is "
        "partial: in April 2025 the federal audit court (TCU) counted 11,469 stalled works in other databases.",
        "used_for": ["Stalled works layer", "City, state and municipality panels"],
    }

    def _collect(self, name: str, path: str, keep: tuple, force: bool, **query) -> None:
        url = f"{API}/{path}" + (f"?{urllib.parse.urlencode(query)}" if query else "")

        def write(tmp: Path) -> None:
            ask = {**query, "tamanho_da_pagina": PAGE}
            first = _page(path, {**ask, "pagina": 1})
            with ThreadPoolExecutor(THREADS) as pool:
                rest = pool.map(lambda n: _page(path, {**ask, "pagina": n})["data"], range(2, first["total_pages"] + 1))
                rows = first["data"] + [r for page in rest for r in page]
            if len(rows) != first["total_items"]:
                raise ConnectionError(f"{url}: got {len(rows)} of {first['total_items']} rows")
            tmp.write_text(json.dumps([{k: r.get(k) for k in keep} for r in rows], ensure_ascii=False))

        fetch.save_with(self.id, url, name, write, force=force, note=" (all pages)", extra={"partial": "fields: " + ", ".join(keep)})

    def fetch(self, force=False):
        for key, situation in SITUATIONS.items():
            self._collect(f"{key}.json", "projeto-investimento", KEEP, force, situacao=situation, natureza_intervencao="Obra")
        self._collect("history.json", "historico-situacao-cancelada-paralisada", HISTORY, force)
        self._collect("progress.json", "execucao-fisica", PROGRESS, force)

    def _load(self, name: str):
        return json.loads((self.raw_dir / name).read_text())

    def process(self):
        stalled_on, progress = {}, {}
        for r in self._load("history.json"):
            if r["descricao_historico_situacao_investimento"] == "Paralisada" and r["data_historico_situacao_investimento"]:
                key, day = r["id_projeto_investimento"], r["data_historico_situacao_investimento"][:10]
                stalled_on[key] = max(day, stalled_on.get(key, ""))
        for r in self._load("progress.json"):
            if r["percentual_execucao_fisica"] is not None:
                key, at = r["id_projeto_investimento"], r["dt_atualizacao_execucao"] or ""
                if key not in progress or at >= progress[key][0]:
                    progress[key] = (at, r["percentual_execucao_fisica"])
        out, dropped = [], 0
        for key in SITUATIONS:
            for r in self._load(f"{key}.json"):
                name = " ".join((r["desc_nome"] or "").split())
                if PERSON_NUMBER.search(name):
                    name, dropped = "", dropped + 1
                value = sum(v.get("vl_investimento_previsto") or 0 for v in r["investimentos_previstos"] or [])
                found = [POINT.match(p.get("pin") or "") for p in r["pins"] or []]
                points = [[round(float(m[1]), 5), round(float(m[2]), 5)] for m in found if m]
                rid = r["id_projeto_investimento"]
                out.append({
                    "id": rid, "situation": key, "name": name or None, "uf": r["uf_principal"], "system": r["sistema_resp"],
                    "agency": r["organizacao_resp"], "type": next((e["tipo"] for e in r["eixos_tipos"] or [] if e.get("tipo")), None),
                    "due": r["dt_final_prevista"], "stalled_on": stalled_on.get(rid) if key == "stalled" else None,
                    "done": progress[rid][1] if rid in progress else None,
                    "value": round(value) if MIN_VALUE <= value < MAX_VALUE else None, "points": points,
                })
        manifest = fetch.read_manifest(self.id)
        day = manifest["stalled.json"]["retrieved"][:10]
        count = {k: sum(w["situation"] == k for w in out) for k in SITUATIONS}
        print(f"    {count}; {dropped} names dropped for holding a person's number")
        return {"vintage": f"Obrasgov {day}", "_files": [f"{k}.json" for k in SITUATIONS] + ["history.json", "progress.json"],
                "date": day, "works": sorted(out, key=lambda w: w["id"])}

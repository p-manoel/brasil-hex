"""sources.json – the Almanac's bibliography, generated from the registry + manifests.

Each source cites only the raw files its latest process() used (interim "files"),
or every manifest entry if it did not say.
"""

from ..core.fetch import read_manifest
from ..core.store import load_interim_payload, write_web
from ..sources import SOURCES

REQUIRES: list[str] = []
PRODUCES = ["sources.json"]
RUN_LAST = True


LICENSE_EN = {
    "Dados abertos": "Open data",
    "Dados abertos do governo federal": "Federal government open data",
    "Dados abertos do IBGE (citar a fonte)": "IBGE open data (cite the source)",
    "Dados abertos do TSE (citar a fonte)": "TSE open data (cite the source)",
    "Dados abertos da Receita Federal (citar a fonte)": "Receita Federal open data (cite the source)",
    "Dados abertos (citar o INPE)": "Open data (cite INPE)",
    "Uso livre com atribuição: © DLR e.V. 2010-2014 e © Airbus Defence and Space GmbH 2014-2018, fornecido pelo COPERNICUS (União Europeia e ESA)":
        "Free use with attribution: © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA",
    "Domínio público (governo dos EUA)": "Public domain (US government)",
    "Domínio público": "Public domain",
    "ODbL": "ODbL", "CC BY": "CC BY", "CC BY 4.0": "CC BY 4.0", "CC BY-SA 4.0": "CC BY-SA 4.0",
    "Pesquisa de opinião divulgada pela imprensa (citar o instituto)": "Opinion poll published in the press (cite the pollster)",
    "Uso não comercial, sem redistribuição": "Non-commercial use, no redistribution",
}
# Vintages are written once, in either language, by the sources: (text, pt, en), applied in order.
VINTAGE_WORDS = [("DNIT geoservices", "Geosserviços do DNIT", "DNIT geoservices"), ("IBGE localities API", "API de localidades do IBGE", "IBGE localities API"),
                 ("downloaded", "baixado em", "downloaded"), ("2021 and 2023", "2021 e 2023", "2021 and 2023"),
                 ("Eleições 2024 e 2026", "Eleições 2024 e 2026", "2024 and 2026 elections"),
                 ("Censo da Educação Superior", "Censo da Educação Superior", "Higher Education Census"), ("Censo Escolar", "Censo Escolar", "School Census"),
                 ("ano de referência", "ano de referência", "reference year"), ("Setembro de", "Setembro de", "September"), ("Censo", "Censo", "Census"), ("Indicador Criança Alfabetizada", "Indicador Criança Alfabetizada", "Literate Child Indicator"),
                 ("Taxas de rendimento", "Taxas de rendimento", "School flow rates"), ("Tesouro Nacional", "Tesouro Nacional", "National Treasury"), ("PIB", "PIB", "GDP"),
                 ("série revisada 2022", "série revisada em 2022", "series revised in 2022"), ("Malha v3, 5.570 municípios", "Malha v3, 5.570 municípios", "Boundaries v3, 5,570 municipalities"),
                 ("Câmara, ", "Câmara, ", "Chamber of Deputies, "), ("Senado, ", "Senado, ", "Senate, "),
                 ("Localidades do Brasil", "Localidades do Brasil", "Localities of Brazil"), ("1:250.000", "1:250.000", "1:250,000")]


def vintage_text(text: str | None, lang: int) -> str | None:
    """`text` in Portuguese (lang 0) or English (lang 1)."""
    for word in VINTAGE_WORDS if text else ():
        if word[0] in text:
            text = text.replace(word[0], word[1 + lang])
            if word[0] in ("Censo da Educação Superior", "Censo Escolar"):
                break
    return text


def build() -> None:
    out = []
    for s in SOURCES:
        try:
            payload = load_interim_payload(s.id)
        except FileNotFoundError:
            payload = {}
        manifest = read_manifest(s.id)
        used = payload.get("files")  # raw files the latest process() said it used, else cite them all
        names = sorted(manifest) if used is None else [f for f in sorted(used) if f in manifest]
        if used is not None and len(names) < len(used):
            print(f"    ! {s.id}: {len(used) - len(names)} used file(s) missing from manifest")
        files = [
            {"file": name, "url": m["url"], "retrieved": m["retrieved"], "sha256": m["sha256"], "bytes": m["bytes"]}
            for name in names
            for m in [manifest[name]]
        ]
        vintage = payload.get("vintage")
        english = {f"{k}_en": v for k, v in getattr(s, "info_en", {}).items()}  # title, description, used_for
        out.append({**s.info.to_dict(), **english, "license_en": LICENSE_EN[s.info.license], "vintage": vintage_text(vintage, 0), "vintage_en": vintage_text(vintage, 1),
                    "files": files})
    write_web("sources.json", out)

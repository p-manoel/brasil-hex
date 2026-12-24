"""citizens.json: figure keys, rounding, and the neutral treatment of religion."""

import json
import re
from pathlib import Path

import pytest

from pipeline.build import citizens as C

ROOT = Path(__file__).parent.parent
WEB = ROOT / "web" / "data"
built = pytest.mark.skipif(not (WEB / "citizens.json").exists(), reason="web/data not built")


def test_largest_remainder():
    assert C.largest_remainder({"a": 1, "b": 1, "c": 1}, 10) == {"a": 4, "b": 3, "c": 3}
    assert C.largest_remainder({"a": 0, "b": 0}, 10) == {"a": 0, "b": 0}
    assert sum(C.largest_remainder({"a": 0.2, "b": 99, "c": 7}, 20).values()) == 20


def test_group_keys_are_the_figure_keys():
    kinds = set(re.findall(r"^- `(\w+)`", (ROOT / "docs" / "ICONS.md").read_text().split("## Citizen figures")[1].split("## ")[0], re.M))
    for name in C.FIGURES:
        assert {g[0] for g in C.ROWS[name][2]} <= kinds


@built
def test_rows():
    doc = json.loads((WEB / "citizens.json").read_text())
    assert len(doc["cities"]) == 467 and not [m for lv, m in C.check(WEB) if lv == "FAIL"]
    for r in [doc["national"], *doc["cities"].values()]:
        assert "figures" not in r["religion"] and all(s["row"] != "religion" for s in r["specialists"])
        assert sum(r["religion"]["shares"].values()) == pytest.approx(1, abs=1e-3)
    nat = doc["national"]
    assert nat["age"]["total"] == 203080756 and nat["education"]["bachelors_plus"] == pytest.approx(0.184, abs=0.001)
    assert nat["workforce"]["counts"]["military"] == 525260
    assert nat["workforce"]["total"] + nat["workforce"]["undefined"] == pytest.approx(88.7e6, rel=0.01)

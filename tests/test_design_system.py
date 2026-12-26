"""The site's tokens file is the one that the design system writes."""

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def test_the_site_uses_the_design_systems_tokens(monkeypatch):
    monkeypatch.syspath_prepend(str(ROOT / "design-system/src"))
    monkeypatch.setattr(sys, "dont_write_bytecode", True)
    import build
    import styles
    import tokens

    want = build.NOTE + tokens.css() + styles.site_css()
    assert (ROOT / "web/css/tokens.css").read_text(encoding="utf-8") == want, "run python3 design-system/src/build.py"

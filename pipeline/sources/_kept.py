"""Downloads of many small answers: each is kept in a folder, and one file with what is used of them goes into the manifest."""

import json
import time
import urllib.error
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable

from ..core import fetch
from ..core.paths import RAW
from ..core.store import atomic_write_text


def get(source_id: str, url: str, rel_path: str, *, force: bool = False, wait: float = 0.5, missing_ok: bool = False) -> Path | None:
    """The file of `url`, downloaded only if it is not there. A file saved earlier without a record is recorded with its own date.
    `missing_ok`: the publisher's "not found" gives None."""
    path = RAW / source_id / rel_path
    if path.exists() and not force:
        manifest = fetch.read_manifest(source_id)
        if rel_path not in manifest:
            sha, size = fetch._digest(path)
            when = datetime.fromtimestamp(path.stat().st_mtime, timezone.utc).isoformat(timespec="seconds")
            manifest[rel_path] = {"url": url, "sha256": sha, "bytes": size, "retrieved": when}
            atomic_write_text(fetch.manifest_path(source_id), json.dumps(manifest, indent=2, sort_keys=True))
        return path
    try:
        fetch.download(source_id, url, rel_path, force=force, timeout=300)
    except urllib.error.HTTPError as exc:
        if missing_ok and exc.code in (400, 404):
            return None
        raise
    time.sleep(wait)
    return path


def bundle(source_id: str, url: str, rel_path: str, content: Callable[[], object], note: str, *, force: bool = False) -> Path:
    """One JSON file made from the answers of a folder, recorded under `url`."""
    return fetch.save_with(source_id, url, rel_path, lambda tmp: tmp.write_text(json.dumps(content(), ensure_ascii=False), encoding="utf-8") and None,
                           force=force, extra={"partial": note})

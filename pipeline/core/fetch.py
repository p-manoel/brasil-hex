"""Cached downloads with provenance.

Every file a source downloads lands in data/raw/<source_id>/ and is recorded in
that folder's manifest.json (url, sha256, size, retrieval time). The manifest
feeds the in-app "Almanac", so every number on screen can be traced back to
an exact file.

Downloads are retried (RETRIES attempts, exponential backoff) on network errors,
timeouts and HTTP 5xx; a failed attempt never leaves a partial file behind.
download(resume=True) is for servers that cut long transfers: it goes on from where the last try
stopped and keeps the file only when it has exactly the size the server declares.
download_prefix() is the same for big sorted text files of which only one block
of lines is needed; discard() forgets a cached file that turned out to be bad.

Helpers for partial and unusual requests, all cached, retried and recorded the same way:
download_range() a byte range, download_zip_member() one member of a remote zip,
download_post() the answer to a POST, save_with() anything a callback writes (e.g. a
raster window), adopt() a file that is already on this disk (keeps the true URL).

OFFLINE (set by `python -m pipeline ... --offline`) means "use only what is
cached": download() of a missing file and url_exists() raise OfflineError.
Sources should consult it to skip discovery requests when cached data exists.
"""

from __future__ import annotations

import hashlib
import http.client
import itertools
import json
import shutil
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable

from .paths import RAW
from .store import atomic_write_text

USER_AGENT = "open-data-pipeline/0.1"
OFFLINE = False  # set by the CLI's --offline flag
RETRIES = 3  # total attempts per download
BACKOFF = 2.0  # seconds before the 2nd attempt; doubles each time


class OfflineError(RuntimeError):
    """A network request was needed while running with --offline."""


class UnexpectedContentError(RuntimeError):
    """The server answered 200 but with an HTML page instead of the expected file."""


def _request(url: str, method: str = "GET", headers: dict | None = None) -> urllib.request.Request:
    return urllib.request.Request(url, method=method, headers={"User-Agent": USER_AGENT, **(headers or {})})


def _retryable(exc: BaseException) -> bool:
    """True for transient failures: HTTP 5xx, connection problems and timeouts (not 4xx)."""
    if isinstance(exc, urllib.error.HTTPError):
        return exc.code >= 500
    return isinstance(exc, (urllib.error.URLError, TimeoutError, ConnectionError, http.client.HTTPException))


def url_exists(url: str, timeout: int = 30) -> bool:
    """True if the server has `url`. Tries HEAD, then a 1-byte ranged GET (some servers, e.g. EIA, 503 on HEAD)."""
    if OFFLINE:
        raise OfflineError(f"--offline: cannot check {url}")
    for method, headers in (("HEAD", None), ("GET", {"Range": "bytes=0-0"})):
        try:
            with urllib.request.urlopen(_request(url, method, headers), timeout=timeout) as r:
                if r.status in (200, 206):
                    return True
        except urllib.error.HTTPError as exc:
            exc.close()
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            pass
    return False


def manifest_path(source_id: str) -> Path:
    return RAW / source_id / "manifest.json"


def read_manifest(source_id: str) -> dict:
    p = manifest_path(source_id)
    return json.loads(p.read_text()) if p.exists() else {}


def _fetch_to(url: str, tmp: Path, timeout: int, headers: dict | None, expect_binary: bool) -> tuple[str, int]:
    """One download attempt into `tmp`. Returns (sha256 hex, size).

    A body shorter than the declared Content-Length (connection cut mid-transfer)
    raises ConnectionError, so the attempt is retried instead of cached.
    """
    digest = hashlib.sha256()
    size = 0
    with urllib.request.urlopen(_request(url, headers=headers), timeout=timeout) as resp:
        ctype = (resp.headers.get("Content-Type") or "").lower()
        length = resp.headers.get("Content-Length")
        identity = not resp.headers.get("Content-Encoding")
        if expect_binary and ctype.startswith("text/html"):
            raise UnexpectedContentError(f"{url} returned an HTML page (Content-Type {ctype!r}), not a data file")
        with open(tmp, "wb") as out:
            while chunk := resp.read(1 << 20):
                out.write(chunk)
                digest.update(chunk)
                size += len(chunk)
    if length and identity and length.strip().isdigit() and size != int(length):
        raise ConnectionError(f"short read: got {size} of {length} bytes from {url}")
    return digest.hexdigest(), size


def _fetch_resuming(url: str, tmp: Path, timeout: int, headers: dict | None, expect_binary: bool) -> tuple[str, int]:
    """Like _fetch_to(), for a server that cuts long transfers: each request asks for the rest of the same version of the file.

    The file is whole when it has the size the server declares; a server that declares none is an error. Gives up after
    RETRIES requests in a row that bring nothing new.
    """
    have = best = idle = 0
    total = version = None
    tmp.write_bytes(b"")
    while total is None or have < total:
        try:
            rest = {"Range": f"bytes={have}-", **({"If-Range": version} if version else {})} if have else {}
            with urllib.request.urlopen(_request(url, headers={**(headers or {}), **rest}), timeout=timeout) as resp:
                ctype, length = (resp.headers.get("Content-Type") or "").lower(), (resp.headers.get("Content-Length") or "").strip()
                if expect_binary and ctype.startswith("text/html"):
                    raise UnexpectedContentError(f"{url} returned an HTML page (Content-Type {ctype!r}), not a data file")
                if resp.status == 206:
                    span, _, whole = (resp.headers.get("Content-Range") or "").removeprefix("bytes ").partition("/")
                    if span.split("-")[0] != str(have) or whole != str(total):
                        raise UnexpectedContentError(f"{url}: asked for bytes {have}- of {total}, got {span}/{whole}")
                else:  # the first request, a new version of the file, or a server that ignores Range: from the start
                    if not length.isdigit() or resp.headers.get("Content-Encoding"):
                        raise UnexpectedContentError(f"{url} does not declare its size, so a cut file could not be told from a whole one")
                    have, total, version = 0, int(length), resp.headers.get("ETag") or resp.headers.get("Last-Modified")
                with open(tmp, "r+b") as out:
                    out.seek(have)
                    out.truncate()
                    while chunk := resp.read(1 << 16):
                        out.write(chunk)
                        have += len(chunk)
        except BaseException as exc:
            if not _retryable(exc):
                raise
            if isinstance(exc, urllib.error.HTTPError):
                exc.close()
        if total is None or have < total:
            idle, best = (0, have) if have > best else (idle + 1, best)
            if idle >= RETRIES:
                raise ConnectionError(f"short read: stuck at {best} of {total} bytes from {url}")
            time.sleep(BACKOFF * idle)
    if have != total:
        raise ConnectionError(f"got {have} bytes from {url}, which declares {total}")
    return _digest(tmp)


def _download_with(
    source_id: str, url: str, rel_path: str, attempt: Callable[[Path], tuple[str, int]], *,
    force: bool, note: str = "", extra: dict | None = None,
) -> Path:
    """Shared body of download() and download_prefix(): cache check, --offline, retries, atomic
    replace and the manifest entry. `attempt(tmp)` writes one try into `tmp` and returns
    (sha256 hex, size); `extra` (a dict, may be filled in by `attempt`) is merged into the entry."""
    dest = RAW / source_id / rel_path
    if dest.exists() and not force:
        return dest
    if OFFLINE:
        raise OfflineError(f"--offline: {source_id}/{rel_path} is not cached ({url})")
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_name(dest.name + ".part")
    print(f"    ↓ {url}{note}")
    for n in range(1, RETRIES + 1):
        try:
            sha, size = attempt(tmp)
            break
        except BaseException as exc:
            tmp.unlink(missing_ok=True)
            if n == RETRIES or not _retryable(exc):
                raise
            if isinstance(exc, urllib.error.HTTPError):
                exc.close()
            wait = BACKOFF * 2 ** (n - 1)
            print(f"      attempt {n} failed ({exc}); retrying in {wait:g}s")
            time.sleep(wait)
    tmp.replace(dest)

    manifest = read_manifest(source_id)
    manifest[rel_path] = {
        "url": url,
        "sha256": sha,
        "bytes": size,
        "retrieved": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        **(extra or {}),
    }
    atomic_write_text(manifest_path(source_id), json.dumps(manifest, indent=2, sort_keys=True))
    print(f"      {size / 1e6:.1f} MB")
    return dest


def download(
    source_id: str,
    url: str,
    rel_path: str,
    *,
    force: bool = False,
    timeout: int = 600,
    headers: dict | None = None,
    expect_binary: bool = False,
    resume: bool = False,
) -> Path:
    """Download `url` to data/raw/<source_id>/<rel_path> unless already cached.

    `headers` are extra request headers. With `expect_binary=True` a text/html
    response is an error (some publishers answer missing files with a 200 page).
    `resume=True` is for servers that cut long transfers (see _fetch_resuming).
    """
    attempt = _fetch_resuming if resume else _fetch_to
    return _download_with(
        source_id, url, rel_path, lambda tmp: attempt(url, tmp, timeout, headers, expect_binary), force=force
    )


def _stream_prefix(url: str, tmp: Path, prefix: bytes, header_start: bytes, timeout: int) -> tuple[str, int, int]:
    """One attempt of download_prefix(). Returns (sha256 hex, bytes, matching rows).

    The block is known to be complete only when a non-matching line follows it. If the stream
    ends first, it must be the true end of the body: with a declared Content-Length (identity
    encoding) a shorter read raises ConnectionError so the attempt is retried, not cached.
    (http.client's readline() returns b"" on a dropped connection instead of raising.)
    """
    digest, size, rows, inside, past_block, received = hashlib.sha256(), 0, 0, False, False, 0
    with urllib.request.urlopen(_request(url), timeout=timeout) as resp, open(tmp, "wb") as out:
        length = resp.headers.get("Content-Length")
        identity = not resp.headers.get("Content-Encoding")
        header = resp.readline()
        received += len(header)
        if not header.startswith(header_start):
            raise UnexpectedContentError(f"{url}: unexpected first line {header[:80]!r} (wanted {header_start!r}…)")
        for line in itertools.chain([header], iter(resp.readline, b"")):  # lazily: stop early
            if line is not header:
                received += len(line)
            is_match = line.startswith(prefix)
            if inside and not is_match:
                past_block = True
                break  # past the block: the rest of the file isn't needed
            inside = inside or is_match
            rows += is_match
            out.write(line)
            digest.update(line)
            size += len(line)
    if not past_block:  # reached EOF: make sure it was the real end of the body
        if length and identity and length.strip().isdigit() and received != int(length):
            raise ConnectionError(f"short read: stream ended after {received} of {length} bytes from {url}")
        # (a chunked body cut short raises IncompleteRead inside http.client: retried as well)
    if not rows:
        raise UnexpectedContentError(f"{url}: no rows starting with {prefix!r}")
    return digest.hexdigest(), size, rows


def download_prefix(
    source_id: str,
    url: str,
    rel_path: str,
    prefix: str,
    *,
    header_start: str = "",
    force: bool = False,
    timeout: int = 600,
) -> Path:
    """Like download(), but stop reading the response as soon as the contiguous block of lines
    that start with `prefix` has ended: the file keeps everything up to the end of that block.

    For big line-sorted files where one block is needed (e.g. the county rows of an ACS
    5-year table). The first line must start with `header_start` (publishers sometimes
    answer with an HTML page and a 2xx status). The manifest entry gets a "partial" note,
    and its sha256/bytes describe the saved prefix, not the whole remote file.
    """
    extra: dict = {}

    def attempt(tmp: Path) -> tuple[str, int]:
        sha, size, rows = _stream_prefix(url, tmp, prefix.encode(), header_start.encode(), timeout)
        extra["partial"] = f"header + rows up to the end of the {prefix} block ({rows} rows)"
        return sha, size

    return _download_with(
        source_id, url, rel_path, attempt, force=force, note=f" (rows {prefix}* only)", extra=extra
    )


def save_with(
    source_id: str, url: str, rel_path: str, write: Callable[[Path], None], *,
    force: bool = False, note: str = "", extra: dict | None = None,
) -> Path:
    """Let `write(tmp_path)` produce the file (retried like a download), then record it under `url`.

    `extra` goes into the manifest entry; say there which part of `url` was kept. sha256 and bytes
    describe the saved file.
    """

    def attempt(tmp: Path) -> tuple[str, int]:
        write(tmp)
        return _digest(tmp)

    return _download_with(source_id, url, rel_path, attempt, force=force, note=note, extra=extra)


def _digest(path: Path) -> tuple[str, int]:
    with open(path, "rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest(), path.stat().st_size


def download_range(source_id: str, url: str, rel_path: str, start: int, end: int, *, force: bool = False, timeout: int = 600) -> Path:
    """Save bytes start..end (inclusive) of `url`. A server that ignores Range is an error, not a full download."""

    def write(tmp: Path) -> None:
        with urllib.request.urlopen(_request(url, headers={"Range": f"bytes={start}-{end}"}), timeout=timeout) as resp:
            if resp.status != 206:
                raise UnexpectedContentError(f"{url}: status {resp.status}, the server ignored the byte range")
            body = resp.read()
        if len(body) != end - start + 1:
            raise ConnectionError(f"short read: got {len(body)} of {end - start + 1} bytes from {url}")
        tmp.write_bytes(body)

    return save_with(
        source_id, url, rel_path, write, force=force, note=f" (bytes {start}-{end})", extra={"partial": f"bytes {start}-{end}"}
    )


def download_zip_member(source_id: str, url: str, member: str, rel_path: str, *, force: bool = False) -> Path:
    """Save one member of a remote zip, unpacked, reading only its byte range. `member` is a full name or a suffix."""
    extra: dict = {}

    def write(tmp: Path) -> None:
        from remotezip import RemoteZip

        with RemoteZip(url, headers={"User-Agent": USER_AGENT}) as z:
            hits = [i for i in z.infolist() if i.filename == member] or [i for i in z.infolist() if i.filename.endswith(member)]
            if len(hits) != 1:
                raise UnexpectedContentError(f"{url}: {len(hits)} members match {member!r}")
            extra["partial"] = f"zip member {hits[0].filename} ({hits[0].compress_size} bytes compressed), unpacked"
            with z.open(hits[0]) as src, open(tmp, "wb") as out:
                shutil.copyfileobj(src, out, 1 << 22)

    return save_with(source_id, url, rel_path, write, force=force, note=f" ({member} only)", extra=extra)


def download_post(
    source_id: str, url: str, body: bytes | str | dict, rel_path: str, *,
    headers: dict | None = None, force: bool = False, timeout: int = 600, expect_binary: bool = False,
) -> Path:
    """Save the answer to a POST. A dict is sent as JSON; a str is sent form-encoded unless `headers` say otherwise."""
    if isinstance(body, dict):
        payload, ctype = json.dumps(body, sort_keys=True).encode(), "application/json"
    else:
        payload, ctype = body.encode() if isinstance(body, str) else body, "application/x-www-form-urlencoded"
    req = _request(url, "POST", {"Content-Type": ctype, **(headers or {})})
    req.data = payload

    def write(tmp: Path) -> None:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            answer = (resp.headers.get("Content-Type") or "").lower()
            if expect_binary and answer.startswith("text/html"):
                raise UnexpectedContentError(f"{url} returned an HTML page, not a data file")
            tmp.write_bytes(resp.read())

    extra = {"method": "POST", "request_body": payload.decode("utf-8", "replace")[:2000]}
    return save_with(source_id, url, rel_path, write, force=force, note=" (POST)", extra=extra)


def adopt(source_id: str, url: str, rel_path: str, local: Path, *, extra: dict | None = None) -> Path:
    """Use a file already downloaded from `url` (e.g. during research) instead of fetching it again.

    No-op if the cache already has it. "retrieved" is the local file's own date.
    """
    dest, local = RAW / source_id / rel_path, Path(local)
    if dest.exists():
        return dest
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_name(dest.name + ".part")
    shutil.copyfile(local, tmp)
    sha, size = _digest(tmp)
    tmp.replace(dest)
    manifest = read_manifest(source_id)
    when = datetime.fromtimestamp(local.stat().st_mtime, timezone.utc).isoformat(timespec="seconds")
    manifest[rel_path] = {"url": url, "sha256": sha, "bytes": size, "retrieved": when, **(extra or {})}
    atomic_write_text(manifest_path(source_id), json.dumps(manifest, indent=2, sort_keys=True))
    return dest


def discard(source_id: str, rel_path: str) -> None:
    """Delete a bad cached download and its manifest entry, so the next fetch retries it."""
    (RAW / source_id / rel_path).unlink(missing_ok=True)
    manifest = read_manifest(source_id)
    if manifest.pop(rel_path, None) is not None:
        atomic_write_text(manifest_path(source_id), json.dumps(manifest, indent=2, sort_keys=True))

"""Registry of data sources, discovered automatically.

To add a source, drop a module in this package containing a Source subclass
with an `info = SourceInfo(...)` class attribute. Nothing else to register.
"""

from __future__ import annotations

import importlib
import pkgutil
import sys

from ..core.source import Source


def _discover() -> list[Source]:
    found: dict[str, Source] = {}
    for m in pkgutil.iter_modules(__path__):
        try:
            mod = importlib.import_module(f"{__name__}.{m.name}")
        except Exception as exc:  # one unfinished module must not block the other sources
            BROKEN[m.name] = f"{type(exc).__name__}: {exc}"
            print(f"! source module {m.name} skipped: {BROKEN[m.name]}", file=sys.stderr)
            continue
        for obj in vars(mod).values():
            if (
                isinstance(obj, type)
                and issubclass(obj, Source)
                and obj.__module__ == mod.__name__
                and getattr(obj, "info", None) is not None
            ):
                inst = obj()
                if inst.id in found:
                    raise RuntimeError(f"duplicate source id {inst.id!r}")
                found[inst.id] = inst
    return ordered(sorted(found.values(), key=lambda s: s.id), found)


def ordered(sources: list, by_id: dict) -> list:
    """`sources` with whatever their `requires` names, each after the sources it reads."""
    out: dict = {}

    def add(source, chain=()):
        if source.id in chain:
            raise RuntimeError(f"source dependency cycle: {' -> '.join([*chain, source.id])}")
        for need in getattr(source, "requires", ()):
            if need not in by_id:
                raise RuntimeError(f"{source.id} requires unknown source {need!r}")
            add(by_id[need], (*chain, source.id))
        out[source.id] = source

    for source in sources:
        add(source)
    return list(out.values())


BROKEN: dict[str, str] = {}  # module -> import error; the CLI refuses to run "all" while there is any
SOURCES = _discover()
BY_ID = {s.id: s for s in SOURCES}

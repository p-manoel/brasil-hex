#!/bin/bash
# Give a git worktree its own data/, dist/ and .venv/, cloned from the main checkout.
#
#   scripts/setup_worktree.sh [worktree]     (default: the current directory)
#
# .claude/settings.json runs it with --hook when a Claude session starts; the session's folder then
# comes as JSON on stdin. On APFS the clones are copy-on-write: they take almost no disk, and a
# change in one checkout never reaches another. What already exists is left alone, and in the main
# checkout it does nothing.
set -euo pipefail

if [ "${1:-}" = "--hook" ]; then
  start=$(/usr/bin/plutil -extract cwd raw -o - - 2>/dev/null) || exit 0
else
  start=${1:-$PWD}
fi

tree=$(git -C "$start" rev-parse --show-toplevel 2>/dev/null) || exit 0
common=$(git -C "$start" rev-parse --path-format=absolute --git-common-dir)
main=$(dirname "$common")
[ "$tree" != "$main" ] || exit 0

part=
trap '[ -z "$part" ] || rm -rf "$part"' EXIT
made=()
for name in data dist .venv; do
  if [ ! -d "$main/$name" ] || [ -e "$tree/$name" ] || [ -L "$tree/$name" ]; then continue; fi
  part="$tree/$name.$$.part" # *.part is git-ignored; the rename makes an interrupted clone harmless
  cp -cRp "$main/$name" "$part"
  if [ "$name" = .venv ]; then
    # The environment's scripts name its folder; without this, pip would install into the main checkout.
    { grep -rIlF "$main/.venv" "$part/bin" "$part/pyvenv.cfg" || true; } | while IFS= read -r f; do
      OLD="$main/.venv" NEW="$tree/.venv" perl -pi -e 's/\Q$ENV{OLD}\E/$ENV{NEW}/g' "$f"
    done
  fi
  mv "$part" "$tree/$name"
  part=
  made+=("$name")
done
[ ${#made[@]} -eq 0 ] || echo "Worktree set up: cloned ${made[*]} from $main."

#!/bin/sh
# Starts the keeper and opens its page. Your key and rules are kept in ~/.nofunder.
set -eu
self="$0"
while [ -L "$self" ]; do
  link="$(readlink "$self")"
  case "$link" in /*) self="$link" ;; *) self="$(dirname "$self")/$link" ;; esac
done
root="$(cd "$(dirname "$self")/.." && pwd)"

case "${1:-}" in
  "") ;;
  --version) exec cat "$root/VERSION" ;;
  *)
    echo "Usage: nofunder            start the keeper and open its page"
    echo "       nofunder --version  print the version"
    [ "$1" = --help ] && exit 0 || exit 2
    ;;
esac

node="$root/../node/bin/node"
[ -x "$node" ] || node=node
export NOFUNDER_HOME="${NOFUNDER_HOME:-$HOME/.nofunder}" NOFUNDER_PAGE="$root/page" NOFUNDER_OPEN="${NOFUNDER_OPEN:-1}"
exec "$node" "$root/lib/main.mjs"

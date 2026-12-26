#!/bin/sh
# Installs release/ into an empty home and starts it, as a new user would.
# Only the download of the archive is replaced: the release is not published yet.
set -eu
DIST="$(cd "$(dirname "$0")/../release" && pwd)"
ARCHIVE="$(ls "$DIST" | grep 'tar.gz$')"
VERSION="$(echo "$ARCHIVE" | sed 's/^nofunder-\(v.*\)\.tar\.gz$/\1/')"
PORT=4198
home="$(mktemp -d)"
keeper=""
trap '[ -z "$keeper" ] || kill "$keeper" 2>/dev/null; rm -rf "$home"' EXIT

mkdir "$home/stub" "$home/empty"
cat > "$home/stub/curl" <<STUB
#!/bin/sh
# install.sh calls: curl ... -o <file> <url>
for last; do :; done
case "\$last" in
  */releases/download/$VERSION/*) while [ "\$1" != -o ]; do shift; done; cp "\${NOFUNDER_TEST_DIST:-$DIST}/\${last##*/}" "\$2" ;;
  *) exec /usr/bin/curl "\$@" ;;
esac
STUB
chmod +x "$home/stub/curl"
cd "$home/empty"

install() { # extra environment, then install.sh on stdin as in the one-liner
  env -i HOME="$home" PATH="$home/stub:/usr/bin:/bin:/usr/sbin:/sbin" NOFUNDER_VERSION="$VERSION" "$@" sh < "$DIST/install.sh"
}

mkdir "$home/bad"
cp "$DIST/SHA256SUMS" "$home/bad/"
echo tampered > "$home/bad/$ARCHIVE"
if install NOFUNDER_TEST_DIST="$home/bad" 2> "$home/refused"; then echo "a tampered archive was installed" >&2; exit 1; fi
grep -q "checksum mismatch" "$home/refused"
[ ! -e "$home/.local/bin/nofunder" ]

install
env -i HOME="$home" PATH=/usr/bin:/bin PORT="$PORT" NOFUNDER_OPEN=0 "$home/.local/bin/nofunder" > "$home/log" 2>&1 &
keeper=$!
tries=0
until /usr/bin/curl -fs "http://localhost:$PORT/api/state" > "$home/state"; do
  tries=$((tries + 1))
  [ "$tries" -lt 50 ] || { cat "$home/log"; exit 1; }
  sleep 0.2
done
grep -q '"configured":false' "$home/state"
/usr/bin/curl -fs "http://localhost:$PORT/" | grep -q "Your keeper"
echo "ok: a tampered archive is refused, and a clean install starts from an empty home"

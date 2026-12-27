#!/bin/sh
# Installs the Nofunder keeper on macOS or Linux, without root:
#   curl -fsSL https://github.com/irham3/nofunder/releases/latest/download/install.sh | sh
#
# Files go to ~/.local/share/nofunder, with a link at ~/.local/bin/nofunder.
# The download carries its own Node.js, so nothing else has to be installed.
# Optional: NOFUNDER_VERSION=v1.2.3 picks a release from v0.2.0 on, NOFUNDER_BIN_DIR another link folder.
# Your key and rules live in ~/.nofunder. This script never touches that folder.
set -eu

REPO="https://github.com/irham3/nofunder"

fail() {
  echo "nofunder install: $1" >&2
  exit 1
}

fetch() { # url file
  curl -fsSL --proto '=https' --tlsv1.2 -o "$2" "$1" || fail "cannot download $1"
}

verify() { # file expected-sha256
  if command -v sha256sum >/dev/null 2>&1; then sum="$(sha256sum "$1")"; else sum="$(shasum -a 256 "$1")"; fi
  [ "${sum%% *}" = "$2" ] || fail "checksum mismatch for ${1##*/}"
}

this_system() {
  case "$(uname -s)-$(uname -m)" in
    Darwin-arm64) echo macos-arm64 ;;
    Darwin-x86_64) echo macos-x64 ;;
    Linux-aarch64 | Linux-arm64) echo linux-arm64 ;;
    Linux-x86_64 | Linux-amd64) echo linux-x64 ;;
    *) fail "there is no download for $(uname -s) $(uname -m)" ;;
  esac
}

# Everything runs from main, so a download cut short does nothing.
main() {
  system="$(this_system)"
  version="${NOFUNDER_VERSION:-}"
  if [ -z "$version" ]; then
    latest="$(curl -fsSLI --proto '=https' --tlsv1.2 -o /dev/null -w '%{url_effective}' "$REPO/releases/latest")" ||
      fail "cannot reach $REPO"
    version="${latest##*/}"
  fi
  echo "$version" | grep -Eq '^v[0-9]+\.[0-9]+\.[0-9]+$' || fail "'$version' is not a release like v1.2.3"

  name="nofunder-$version"
  archive="nofunder-$system.tar.gz"
  data="${XDG_DATA_HOME:-$HOME/.local/share}/nofunder"
  bin="${NOFUNDER_BIN_DIR:-$HOME/.local/bin}"
  if [ -e "$bin/nofunder" ] && [ ! -L "$bin/nofunder" ]; then
    fail "$bin/nofunder exists and is not a link made by this script. Move it away first"
  fi

  tmp="$(mktemp -d)"
  trap 'rm -rf "$tmp"' EXIT
  echo "Downloading Nofunder $version for $system"
  fetch "$REPO/releases/download/$version/$archive" "$tmp/$archive"
  fetch "$REPO/releases/download/$version/SHA256SUMS" "$tmp/SHA256SUMS"
  want="$(awk -v file="$archive" '$2 == file { print $1 }' "$tmp/SHA256SUMS")"
  [ -n "$want" ] || fail "SHA256SUMS does not list $archive"
  verify "$tmp/$archive" "$want"

  tar -xzf "$tmp/$archive" -C "$tmp"
  "$tmp/$name/runtime/node" --version >/dev/null 2>&1 || fail "the Node.js in this download does not run here. It needs macOS 13.5 or later, or a Linux with glibc 2.28 or later"
  mkdir -p "$data" "$bin"
  rm -rf "${data:?}/$name"
  mv "$tmp/$name" "$data/$name"
  ln -sf "$data/$name/bin/nofunder" "$bin/nofunder"

  echo "Installed Nofunder $("$bin/nofunder" --version) to $bin/nofunder"
  case ":$PATH:" in
    *":$bin:"*) echo "Start it: nofunder" ;;
    *)
      echo "Start it: $bin/nofunder"
      echo "To type just 'nofunder', add this to your shell profile: export PATH=\"$bin:\$PATH\""
      ;;
  esac
}

main

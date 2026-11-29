#!/usr/bin/env bash
# Decide whether a push is "meaningful" and what the next version is.
#
# Only commits that touch the app (app/, packaging/) count. Conventional Commit types decide the bump:
#   feat!: / BREAKING CHANGE  -> major (minor while < 1.0)
#   feat:                     -> minor
#   fix: perf: refactor: build: -> patch
#   docs: chore: ci: style: test: wip: and anything else -> no release
# Outputs (GITHUB_OUTPUT): release=true|false, version=X.Y.Z, tag=vX.Y.Z, and RELEASE_NOTES.md.
set -euo pipefail

force="${1:-auto}"
last=$(git describe --tags --abbrev=0 --match 'v[0-9]*' 2>/dev/null || true)
range="${last:+$last..}HEAD"
mapfile -t commits < <(git log --format='%H' $range -- app packaging)

bump=none
feats=(); fixes=(); others=()
for c in "${commits[@]}"; do
  subj=$(git log -1 --format=%s "$c")
  body=$(git log -1 --format=%b "$c")
  short=$(git log -1 --format=%h "$c")
  if [[ "$subj" =~ ^[a-z]+(\([^\)]*\))?!: ]] || grep -q 'BREAKING CHANGE' <<<"$body"; then
    bump=major; feats+=("- ${subj#*: } ($short) **breaking**")
  elif [[ "$subj" =~ ^feat(\([^\)]*\))?: ]]; then
    [[ $bump == major ]] || bump=minor; feats+=("- ${subj#*: } ($short)")
  elif [[ "$subj" =~ ^(fix|perf|refactor|build)(\([^\)]*\))?: ]]; then
    [[ $bump == none ]] && bump=patch; fixes+=("- ${subj#*: } ($short)")
  else
    others+=("- $subj ($short)")
  fi
done
[[ "$force" != auto ]] && bump="$force"

cargo_version=$(grep -m1 '^version' app/Cargo.toml | sed -E 's/version = "(.*)"/\1/')
if [[ -z "$last" ]]; then
  version="$cargo_version"
else
  IFS=. read -r ma mi pa <<<"${last#v}"
  pa="${pa%%-*}"
  case "$bump" in
    major) if [[ "$ma" == 0 ]]; then mi=$((mi+1)); pa=0; else ma=$((ma+1)); mi=0; pa=0; fi ;;
    minor) mi=$((mi+1)); pa=0 ;;
    patch) pa=$((pa+1)) ;;
  esac
  version="$ma.$mi.$pa"
fi

release=false
if [[ "$bump" != none && ${#commits[@]} -gt 0 ]] || [[ "$force" != auto ]]; then
  release=true
fi
if [[ -z "$last" && ${#commits[@]} -gt 0 ]]; then
  # First release: publish if any app work landed at all.
  [[ "$bump" == none ]] && bump=initial
  release=true
fi

{
  echo "## Xen $version"
  echo
  if ((${#feats[@]})); then echo "### New"; printf '%s\n' "${feats[@]}"; echo; fi
  if ((${#fixes[@]})); then echo "### Fixes and improvements"; printf '%s\n' "${fixes[@]}"; echo; fi
  if ((${#others[@]})); then echo "### Other changes"; printf '%s\n' "${others[@]}"; echo; fi
  echo "### Downloads"
  echo "Windows installer and portable zip, macOS (Apple Silicon and Intel) dmg and app zip, Linux AppImage, tar.gz, deb and rpm."
  echo "Verify with \`SHA256SUMS.txt\`. Installed copies update themselves; deb and rpm update through your package manager."
  echo
  echo "Builds aren't signed with paid certificates yet: on macOS right-click › Open the first time; on Windows choose More info › Run anyway."
} > RELEASE_NOTES.md

echo "bump=$bump release=$release version=$version last=${last:-none} commits=${#commits[@]}"
if [[ -n "${GITHUB_OUTPUT:-}" ]]; then
  { echo "release=$release"; echo "version=$version"; echo "tag=v$version"; } >> "$GITHUB_OUTPUT"
fi

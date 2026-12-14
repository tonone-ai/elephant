#!/bin/sh
# launch.sh <hook> : run the Rust hook if an installed binary matches this
# plugin version, else the JS hook. stdin/stdout/exit code pass through (exec).
# Falls back when the binary is missing, not executable, cannot be exec'd (126/127),
# or bin/STAMP differs from plugin.json "version". Never after the binary has
# started: a crash must not re-run side effects. Pure sh, no forks beyond uname (hot path).
case $0 in */*) here=${0%/*} ;; *) here=. ;; esac
root=$here/..
name=$1
case $name in
  elephant_changelog_guard) js=hooks/elephant-changelog-guard.js ;;
  elephant_autorecord) js=hooks/elephant-autorecord.js ;;
  elephant_version_guard) js=hooks/elephant-version-guard.js ;;
  elephant_recall) js=hooks/elephant-recall.js ;;
  elephant_engrave) js=hooks/elephant-engrave.js ;;
  *) exit 0 ;;
esac
case $(uname -sm) in
  "Darwin arm64") t=darwin-arm64 ;;
  "Darwin x86_64") t=darwin-x64 ;;
  "Linux x86_64") t=linux-x64 ;;
  "Linux aarch64" | "Linux arm64") t=linux-arm64 ;;
  *) t= ;;
esac
bin=$root/bin/tonone-hook-$t
if [ -n "$t" ] && [ -x "$bin" ] && [ -r "$root/bin/STAMP" ] && [ -r "$root/.claude-plugin/plugin.json" ]; then
  read -r stamp < "$root/bin/STAMP"
  want=
  while IFS= read -r line; do
    case $line in
      *'"version"'*)
        want=${line#*'"version"'}
        want=${want#*'"'}
        want=${want%%'"'*}
        break ;;
    esac
  done < "$root/.claude-plugin/plugin.json"
  if [ -n "$stamp" ] && [ "$stamp" = "$want" ]; then
    "$bin" "$name"
    rc=$?
    # 126/127: the binary could not be executed (wrong CPU, corrupt file), so it
    # never ran and nothing happened yet: safe to fall back. Any other code,
    # including a crash, is final.
    [ "$rc" -eq 126 ] || [ "$rc" -eq 127 ] || exit "$rc"
  fi
fi
exec node "$root/$js"

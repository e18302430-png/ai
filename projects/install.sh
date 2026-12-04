#!/usr/bin/env bash
# بينزّل المشاريع (آخر نسخة بس) في projects/repos
set -euo pipefail

WEB="twbs/bootstrap freeCodeCamp/freeCodeCamp tailwindlabs/tailwindcss penpot/penpot GrapesJS/grapesjs webstudio-is/webstudio"
VIDEO="heygen-com/hyperframes obsproject/obs-studio remotion-dev/remotion FFmpeg/FFmpeg mifi/lossless-cut jub0t/Concat mltframework/shotcut"
OTHER="excalidraw/excalidraw HandBrake/HandBrake Zulko/moviepy"

case "${1:-all}" in
  web)   LIST="$WEB" ;;
  video) LIST="$VIDEO" ;;
  other) LIST="$OTHER" ;;
  all)   LIST="$WEB $VIDEO $OTHER" ;;
  *) echo "الاستخدام: $0 [all|web|video|other]"; exit 1 ;;
esac

DEST="$(cd "$(dirname "$0")" && pwd)/repos"
mkdir -p "$DEST"

for repo in $LIST; do
  dir="$DEST/${repo#*/}"
  if [ -d "$dir/.git" ]; then
    echo "موجود بالفعل: $repo"
  else
    echo "بنزّل: $repo"
    git clone --depth 1 "https://github.com/$repo.git" "$dir"
  fi
done
echo "خلصت. المشاريع في: $DEST"

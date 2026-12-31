#!/usr/bin/env bash
# Web copies of the finished 30 s ads for nskosolutions.co.uk (v6 homepage, /vigie/, /warehouse/).
#
#   bash scripts/encode_ads.sh            # every ad below
#   bash scripts/encode_ads.sh vigie      # one ad (name from the list below)
#   POSTERS_ONLY=1 bash scripts/encode_ads.sh drone   # only re-export the two posters (the mp4s stay as they are)
#
# Re-run it whenever a master is re-rendered: the master file names stay the same, the web names stay the same, and
# the pages need no change (the ?v= on each URL is refreshed by site-src/v6/build_v6.py from the file's own bytes,
# so run the build afterwards: python3 site-src/v6/build_v6.py).
#
# For each ad, into public/media/v6/:
#   <name>-1080.mp4        H.264 High, CRF 24 capped so the file stays <= 20 MB, AAC 160k, +faststart, BT.709 tags
#   <name>-720.mp4         the same at 720p, <= 9 MB (phones get this one: <source media> on the page)
#   <name>-teaser-720.mp4  a silent 8 s loop from the most striking seconds, <= 3 MB (muted autoplay above the ad)
#   <name>-poster.jpg      1600 wide, JPEG q82        <name>-poster-720.jpg  720 wide
# Cloudflare's static assets limit is 25 MiB a file; everything here stays under 20 MB.
# Keep big temporary files out of the repo: the encode writes next to the output and renames when done.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/public/media/v6"
mkdir -p "$OUT"

# name | master | poster time (s) | teaser start (s)
# A poster time must land where every on-screen callout is complete or none is showing: the poster stays up with
# reduced motion or Save-Data (no teaser). Drone: 5.8 s = the exploded view with all four callouts and its title fully
# typed (4.6 s caught "Flight comput" mid type-on; v6 QA fix round 1). The callouts are typed on from about 3.9 s and
# fade out from 6.0 s, so keep it between 5.6 and 5.95 s if the master is re-cut on the same timing.
ADS=(
  "vigie|/var/tmp/nskofilms/out/concepts/vigie_ad/nsko_vigie_ad30_v3_1080.mp4|1.2|0.0"
  "drone|/var/tmp/nskofilms/out/concepts/drone_ad/nsko_drone_ad30_1080p.mp4|5.8|16.0"
)

THREADS="${THREADS:-3}"            # the machine is shared: leave a core free
NICE="nice -n 10"
TAGS=(-colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv)
X264=(-c:v libx264 -profile:v high -preset medium -pix_fmt yuv420p -threads "$THREADS" -movflags +faststart)

size() { stat -c %s "$1"; }
mb() { awk -v b="$1" 'BEGIN{printf "%.2f", b/1000000}'; }

# encode IN OUT LIMIT_BYTES "VF" "AUDIO ARGS" START DURATION MAXRATE_KBPS CRF
encode() {
  local in="$1" out="$2" limit="$3" vf="$4" audio="$5" ss="$6" dur="$7" maxrate="$8" crf="$9"
  local tmp="$out.part.mp4" tries=0
  while :; do
    tries=$((tries + 1))
    # shellcheck disable=SC2086
    $NICE ffmpeg -v error -y -ss "$ss" -t "$dur" -i "$in" -vf "$vf" "${X264[@]}" -crf "$crf" \
      -maxrate "${maxrate}k" -bufsize "$((maxrate * 2))k" -g 48 -keyint_min 24 "${TAGS[@]}" $audio "$tmp"
    local s; s=$(size "$tmp")
    if [ "$s" -le "$limit" ]; then mv -f "$tmp" "$out"; echo "  $(basename "$out"): $(mb "$s") MB (crf $crf, max ${maxrate}k)"; return 0; fi
    if [ "$tries" -ge 5 ]; then rm -f "$tmp"; echo "  $(basename "$out"): still $(mb "$s") MB after $tries tries" >&2; return 1; fi
    maxrate=$((maxrate * 80 / 100)); crf=$((crf + 1))
    echo "  $(basename "$out"): $(mb "$s") MB is over $(mb "$limit") MB, again at ${maxrate}k"
  done
}

poster() {   # poster IN OUT TIME WIDTH
  $NICE ffmpeg -v error -y -ss "$3" -i "$1" -frames:v 1 -vf "scale=$4:-2:flags=lanczos" -q:v 3 "$2.part.jpg"
  # q82 with Pillow (ffmpeg's -q:v is not a 0-100 quality), progressive, sRGB
  python3 - "$2.part.jpg" "$2" <<'PY'
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB')
im.save(sys.argv[2], 'JPEG', quality=82, optimize=True, progressive=True)
PY
  rm -f "$2.part.jpg"
  echo "  $(basename "$2"): $(mb "$(size "$2")") MB"
}

want="${1:-}"
for row in "${ADS[@]}"; do
  IFS='|' read -r name master pt ts <<<"$row"
  [ -n "$want" ] && [ "$want" != "$name" ] && continue
  if [ ! -f "$master" ]; then echo "skip $name: master not found ($master)" >&2; continue; fi
  echo "$name <- $master"
  if [ -n "${POSTERS_ONLY:-}" ]; then
    poster "$master" "$OUT/$name-ad-poster.jpg" "$pt" 1600
    poster "$master" "$OUT/$name-ad-poster-720.jpg" "$pt" 720
    continue
  fi
  dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$master")
  encode "$master" "$OUT/$name-ad-1080.mp4" 20000000 "scale=1920:-2:flags=lanczos" "-c:a aac -b:a 160k -ac 2" 0 "$dur" 4800 24
  encode "$master" "$OUT/$name-ad-720.mp4" 9000000 "scale=-2:720:flags=lanczos" "-c:a aac -b:a 128k -ac 2" 0 "$dur" 2000 25
  encode "$master" "$OUT/$name-teaser-720.mp4" 3000000 "scale=-2:720:flags=lanczos" "-an" "$ts" 8 2400 26
  poster "$master" "$OUT/$name-ad-poster.jpg" "$pt" 1600
  poster "$master" "$OUT/$name-ad-poster-720.jpg" "$pt" 720
done
echo "done. Now: python3 site-src/v6/build_v6.py"

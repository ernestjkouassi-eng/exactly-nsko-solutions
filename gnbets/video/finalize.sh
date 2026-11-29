#!/usr/bin/env bash
# Two-pass loudnorm to -14 LUFS, mux with both video cuts, build contact sheets.
set -euo pipefail
cd "$(dirname "$0")"
TGT="I=-14:TP=-1.0:LRA=11"
J=$(ffmpeg -hide_banner -i audio/mix.wav -af "loudnorm=$TGT:print_format=json" -f null - 2>&1 | sed -n '/^{/,/^}/p')
g(){ echo "$J" | python3 -c "import sys,json;print(json.load(sys.stdin)['$1'])"; }
ffmpeg -y -loglevel error -i audio/mix.wav -af "loudnorm=$TGT:measured_I=$(g input_i):measured_TP=$(g input_tp):measured_LRA=$(g input_lra):measured_thresh=$(g input_thresh):offset=$(g target_offset):linear=true,aresample=48000" -ar 48000 audio/mix-norm.wav
for f in v h; do
  name=$([ $f = v ] && echo 9x16 || echo 16x9)
  ffmpeg -y -loglevel error -i frames/video-$f.mp4 -i audio/mix-norm.wav -map 0:v -map 1:a \
    -c:v libx264 -preset slow -crf 18 -profile:v high -pix_fmt yuv420p -r 30 -movflags +faststart \
    -c:a aac -b:a 192k -shortest out/gnbets-ad-$name.mp4
  sc=$([ $f = v ] && echo "270:480" || echo "480:270")
  tile=$([ $f = v ] && echo "13x6" || echo "8x10")
  ffmpeg -y -loglevel error -i out/gnbets-ad-$name.mp4 -vf "fps=2,scale=$sc,drawtext=text='%{pts\:hms}':x=6:y=6:fontsize=16:fontcolor=white:box=1:boxcolor=black@0.6,tile=$tile:padding=4:color=black" -frames:v 1 out/contact-$name.png
done
ffmpeg -hide_banner -i out/gnbets-ad-16x9.mp4 -af ebur128=peak=true -f null - 2>&1 | grep -E "I:|Peak:" | tail -n 2

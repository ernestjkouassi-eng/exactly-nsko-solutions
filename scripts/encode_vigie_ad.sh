#!/usr/bin/env bash
# The NSKO Vigie ad only (see scripts/encode_ads.sh, which does every ad). Agent 1 re-runs this when the final
# master lands at /var/tmp/nskofilms/out/concepts/vigie_ad/nsko_vigie_ad30_v3_1080.mp4 (same file name).
exec bash "$(dirname "$0")/encode_ads.sh" vigie

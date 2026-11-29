"""Synthesise the GN BETS promo soundtrack (music + SFX) from the shared timeline.
Writes audio/mix.wav (48 kHz stereo, pre-loudnorm)."""
import json, re, os
import numpy as np
from scipy.signal import butter, lfilter, sosfilt
from scipy.io import wavfile

HERE = os.path.dirname(os.path.abspath(__file__))
TL = json.loads(re.sub(r'^\s*window\.TL\s*=\s*', '', open(os.path.join(HERE, 'timeline.js')).read()))
SR = 48000
DUR = TL['duration']
N = int(DUR * SR) + SR
BEAT = 60 / TL['bpm']
rng = np.random.default_rng(7)
cuts = [s[1] for s in TL['scenes']][1:]
LINE_A, LINE_B = TL['scenes'][8][1], TL['scenes'][8][2]
END_A = TL['scenes'][9][1]
HIT = END_A + 0.12

L = np.zeros(N); R = np.zeros(N)
def add(sig, t, gain=1.0, pan=0.0):
    i = int(t * SR)
    if i >= N: return
    sig = sig[: N - i]
    l = np.cos((pan + 1) * np.pi / 4); r = np.sin((pan + 1) * np.pi / 4)
    L[i:i + len(sig)] += sig * gain * l * 1.414
    R[i:i + len(sig)] += sig * gain * r * 1.414

def tt(d): return np.arange(int(d * SR)) / SR
def env(d, a, rel):
    t = tt(d); e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / rel); return e
def lp(x, f, o=2): return sosfilt(butter(o, f / (SR / 2), 'low', output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f / (SR / 2), 'high', output='sos'), x)
def bp(x, f1, f2, o=2): return sosfilt(butter(o, [f1 / (SR / 2), f2 / (SR / 2)], 'band', output='sos'), x)
def saw(freq, d, det=0.0):
    t = tt(d); out = np.zeros_like(t)
    for dv in ([-det, 0, det] if det else [0]):
        f = freq * (1 + dv); out += 2 * ((t * f) % 1) - 1
    return out / (3 if det else 1)
def mtof(m): return 440 * 2 ** ((m - 69) / 12)

# ---------- drums ----------
def kick(g=1.0):
    t = tt(0.55); f = 46 + 90 * np.exp(-t * 28); ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) * np.exp(-t * 6.5); click = hp(rng.standard_normal(len(t)), 2000) * np.exp(-t * 200) * 0.25
    return np.tanh((s + click) * 1.6) * g * 0.62
def hat(d=0.05, g=1.0):
    n = rng.standard_normal(int(d * SR)); return hp(n, 7000) * np.exp(-tt(d) / (d / 4)) * g
def clap():
    t = tt(0.3); n = bp(rng.standard_normal(len(t)), 900, 3000)
    e = np.exp(-t * 18) + 0.6 * np.exp(-np.maximum(0, t - 0.012) * 30) * (t > 0.012)
    return n * e * 0.5

kick_times = []
nb = int(DUR / BEAT)
for b in range(2, nb + 1):
    t = b * BEAT
    if t >= END_A - 0.05: break
    if LINE_A - 0.05 <= t < END_A:  # breakdown: half time
        if b % 2: continue
        add(kick(0.55), t); kick_times.append(t); continue
    add(kick(), t); kick_times.append(t)
    if b % 2 == 1 and t > TL['scenes'][2][1] - 0.05: add(clap(), t, 0.35, 0.1)
# hats: 8ths from scene 2, 16ths from scene 3, off-beat open hats from scene 4
for k in range(int(DUR / (BEAT / 4))):
    t = k * BEAT / 4
    if t < TL['scenes'][1][1] or t >= LINE_A: continue
    if k % 2 == 0: add(hat(0.04, 0.22), t, 1, 0.3 if k % 4 else -0.3)
    elif t > TL['scenes'][2][1]: add(hat(0.03, 0.10), t, 1, 0.4)
    if k % 4 == 2 and t > TL['scenes'][3][1]: add(hat(0.18, 0.12), t, 1, -0.2)

# sidechain envelope from kicks
sc = np.ones(N)
for t in kick_times:
    i = int(t * SR); d = int(0.32 * SR); seg = 1 - 0.7 * np.exp(-tt(0.32) * 9)
    sc[i:i + d] = np.minimum(sc[i:i + d], seg[: len(sc[i:i + d])])

# ---------- harmony: D minor, Dm - Bb - Gm - A ----------
chords = [[50, 53, 57], [46, 50, 53], [43, 46, 50], [45, 49, 52]]
BAR = 4 * BEAT
music = np.zeros((2, N))
def madd(sig, t, g, pan=0):
    i = int(t * SR)
    if i >= N: return
    sig = sig[: N - i]
    music[0, i:i + len(sig)] += sig * g * np.cos((pan + 1) * np.pi / 4) * 1.414
    music[1, i:i + len(sig)] += sig * g * np.sin((pan + 1) * np.pi / 4) * 1.414

nbars = int(DUR / BAR) + 1
for bar in range(nbars):
    t0 = bar * BAR; ch = chords[bar % 4]
    if t0 > END_A + 0.5: break
    # pad
    d = BAR + 0.6
    for j, m in enumerate(ch):
        s = lp(saw(mtof(m + 12), d, 0.004), 1400 if t0 > 8 else 900)
        e = np.minimum(1, tt(d) / 0.5) * np.minimum(1, (d - tt(d)) / 0.6)
        madd(s * e, t0, 0.075, -0.5 + j * 0.5)
    # bass: 8th-note pulse
    if t0 + BAR > 1.1:
        for k in range(8):
            t = t0 + k * BEAT / 2
            if t < BEAT * 2 or t >= END_A: continue
            if LINE_A <= t < END_A and k % 2: continue
            m = ch[0] - 12 + (12 if k in (3, 7) else 0)
            s = lp(saw(mtof(m), BEAT / 2 * 0.95, 0.003), 520, 2) * env(BEAT / 2 * 0.95, 0.004, 0.16)
            s += np.sin(2 * np.pi * mtof(m) * tt(BEAT / 2 * 0.95)) * env(BEAT / 2 * 0.95, 0.004, 0.2) * 0.8
            madd(s, t, 0.40)
    # arp plucks in feature section
    if TL['scenes'][2][1] - 0.05 <= t0 < LINE_A:
        notes = [ch[0] + 24, ch[1] + 24, ch[2] + 24, ch[1] + 36]
        for k in range(16):
            t = t0 + k * BEAT / 4
            if t >= LINE_A: break
            m = notes[k % 4]; dd = 0.22
            s = (np.sign(np.sin(2 * np.pi * mtof(m) * tt(dd))) * 0.3 + np.sin(2 * np.pi * mtof(m) * tt(dd)))
            s = lp(s, 3200) * env(dd, 0.002, 0.06)
            madd(s, t, 0.075, -0.35 if k % 2 else 0.35)
# end-card chord ring
for j, m in enumerate([50, 57, 62, 65]):
    d = DUR - HIT + 0.5
    s = lp(saw(mtof(m), d, 0.005), 1800) * np.minimum(1, tt(d) / 0.05) * np.exp(-tt(d) / 2.2)
    madd(s, HIT, 0.06, -0.4 + j * 0.27)
music[0] *= sc; music[1] *= sc
L += music[0]; R += music[1]

# ---------- SFX ----------
def whoosh(d=0.55, up=True):
    t = tt(d); n = rng.standard_normal(len(t))
    out = np.zeros_like(t); seg = 256
    for i in range(0, len(t), seg):
        k = i / len(t); f = 300 + (5000 if up else 3000) * (k if up else 1 - k) ** 1.6
        out[i:i + seg] = n[i:i + seg]
    out = bp(out, 400, 6000)
    # moving band via crossfade of two filters
    lo = lp(n, 900); hi = hp(n, 2500); k = t / d
    out = lo * (1 - k) + hi * k if up else lo * k + hi * (1 - k)
    e = np.sin(np.pi * np.clip(t / d, 0, 1)) ** 2
    return out * e
for c in cuts:
    if c >= END_A - 0.01:
        continue
    add(whoosh(0.55), c - 0.42, 0.22, -0.6); add(whoosh(0.55), c - 0.40, 0.22, 0.6)
# whoosh + riser into the end card
d = END_A - LINE_A
rt = tt(d); n = rng.standard_normal(len(rt)); k = rt / d
riser = (lp(n, 800) * (1 - k) + hp(n, 3000) * k) * k ** 2.5
riser += np.sin(2 * np.pi * np.cumsum(200 + 600 * k ** 2) / SR) * 0.15 * k ** 3
add(riser, LINE_A, 0.45)
# UI ticks
for i, t in enumerate(TL['ticks']):
    dd = 0.05; f = 2400 if i % 2 else 1800
    s = np.sin(2 * np.pi * f * tt(dd)) * np.exp(-tt(dd) * 90) + hp(rng.standard_normal(int(dd * SR)), 5000) * np.exp(-tt(dd) * 300) * 0.4
    add(s, t, 0.16, (-0.3 if i % 2 else 0.3))
# intro: ball arrival thump + low drone swell
add(kick(0.7), 0.35); add(whoosh(0.6), 0.0, 0.25)
dr = tt(1.2); add(np.sin(2 * np.pi * 36.7 * dr) * np.minimum(1, dr / 0.8) * np.exp(-dr * 0.5), 0.0, 0.25)
# logo hit: low boom + sub drop + noise burst
t = tt(3.5); f = 38 + 60 * np.exp(-t * 6); boom = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 1.2)
boom = np.tanh(boom * 2.2) * 0.9 + lp(rng.standard_normal(len(t)), 1800) * np.exp(-t * 9) * 0.35
add(boom, HIT, 0.75)
add(clap(), HIT, 0.4)

# final fade
mix = np.stack([L, R])[:, : int(DUR * SR)]
fade = np.ones(mix.shape[1]); fl = int(1.2 * SR); fade[-fl:] = np.linspace(1, 0, fl) ** 1.5
mix *= fade
mix = np.tanh(mix * 0.9) * 0.9
mix /= np.max(np.abs(mix)) * 1.12
os.makedirs(os.path.join(HERE, 'audio'), exist_ok=True)
wavfile.write(os.path.join(HERE, 'audio', 'mix.wav'), SR, (mix.T * 32767).astype(np.int16))
print('ok', mix.shape[1] / SR, 's')

#!/usr/bin/env python3
"""NSKO v6 film soundtrack: an original trap-style beat made in code (numpy + scipy), 20.000 s.

140 bpm, half-time feel, G minor (Gm / Eb / Cm / D). 808 sub with punch, pitch drop and saturation; crisp hats
with rolls; clap + snare on beat 3; a dark detuned minor pad; a sparse FM bell with ping-pong delay. No samples
from anyone's music and no voice. The beat drops at 3.000 s (the whip into THE DROP), stops on the snare at
17.571 s, comes back on the cut to START at 18.000 s and ends clean on the last hit at 19.286 s (808 dive).
Sound effects from /var/tmp/nskofilms/audio/sfx are placed by the sync rules in audio/manifest.json. The mix is
peak-limited and then loudness-normalised with a two-pass ffmpeg loudnorm (-14 LUFS, true peak -1.5 dBTP).
Every random number is seeded, so a re-run gives the same file.
Writes WORK/music.wav (beat only), WORK/mix_pre.wav, WORK/audio_final.wav (48 kHz, 24-bit) and WORK/audio.json.
"""
import json, os, subprocess, sys
import numpy as np
from scipy import signal
from scipy.io import wavfile
from scipy.ndimage import minimum_filter1d, uniform_filter1d

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import film_v6 as F  # noqa: E402  (shares the cut: beat grid, camera, tag times)

SR = 48000
DUR = 20.0
N = int(SR * DUR)
B = F.BEAT
S16 = B / 4
MANIFEST = '/var/tmp/nskofilms/audio/manifest.json'
STOP = F.STOP                         # 16.286 - 16.714: the beat of silence before START (bar 8 lands on START)
END_HIT = F.END_HIT                   # 19.286: the last hit, on the footer lockup
INTRO_GAP = (F.DROP - S16, F.DROP)   # one sixteenth of air before the drop


def bar_t(n):
    return F.DROP + n * 4 * B


def step_t(bar, step):
    return bar_t(bar) + step * S16


NOTE = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'Ab': 8, 'A': 9, 'Bb': 10, 'B': 11}


def hz(name):
    n, o = name[:-1], int(name[-1])
    return 440.0 * 2 ** ((NOTE[n] + 12 * (o + 1) - 69) / 12)


def butter(x, kind, fc, order=2):
    wn = np.array(fc, dtype=float) / (SR / 2)
    b, a = signal.butter(order, wn, kind)
    return signal.lfilter(b, a, x, axis=0)


def lp(x, fc, o=2): return butter(x, 'low', fc, o)
def hp(x, fc, o=2): return butter(x, 'high', fc, o)
def bp(x, lo, hi, o=2): return butter(x, 'band', [lo, hi], o)


def stereo(x, pan=0.0):
    if x.ndim == 2:
        return x
    a = (pan + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], 1) * np.sqrt(2)


class Bus:
    def __init__(self):
        self.x = np.zeros((N, 2))

    def add(self, x, t, gain=1.0, pan=0.0):
        x = stereo(np.asarray(x, float), pan) * gain
        i = int(round(t * SR))
        if i < 0:
            x, i = x[-i:], 0
        n = min(len(x), N - i)
        if n > 0:
            self.x[i:i + n] += x[:n]


# ------------------------------------------------------------------ instruments
def s808(f, dur, drop_st=0.0, drop_len=0.3, glide_to=None):
    n = int((dur + 0.015) * SR)
    t = np.arange(n) / SR
    semis = 12 * np.exp(-t / 0.016)                              # punch: an octave above, falling in ~40 ms
    if drop_st:                                                  # pitch drop over the tail
        u = np.clip((t - (dur - drop_len)) / drop_len, 0, 1)
        semis = semis - drop_st * u * u * (3 - 2 * u)
    if glide_to:
        u = np.clip((t - (dur - 0.09)) / 0.09, 0, 1)
        semis = semis + 12 * np.log2(glide_to / f) * u * u * (3 - 2 * u)
    ph = 2 * np.pi * np.cumsum(f * 2 ** (semis / 12)) / SR
    env = (1 - np.exp(-t / 0.002)) * np.exp(-t / 0.8) * np.clip((dur + 0.015 - t) / 0.015, 0, 1)
    x = np.sin(ph) * env
    y = np.tanh(3.0 * x) / np.tanh(3.0)                          # saturation: harmonics that read on a phone
    return lp(y + 0.08 * np.sin(2 * ph) * env, 3200)


def kick(r):
    n = int(0.3 * SR); t = np.arange(n) / SR
    ph = 2 * np.pi * np.cumsum(50 + 125 * np.exp(-t / 0.032)) / SR
    x = np.sin(ph) * np.exp(-t / 0.1) * (1 - np.exp(-t / 0.0008))
    click = hp(r.standard_normal(n) * np.exp(-t / 0.0025), 1800) * 0.45
    return np.tanh(1.7 * (x + click)) / np.tanh(1.7)


def clap(r, big=False):
    n = int(0.5 * SR); t = np.arange(n) / SR
    env = np.zeros(n)
    for k, d in enumerate([0.0, 0.0085, 0.0175, 0.027]):
        tt = t - d
        env += np.where(tt >= 0, np.exp(-np.maximum(tt, 0) / (0.006 if k < 3 else (0.12 if big else 0.085))), 0) * (0.75 if k < 3 else 1.0)
    x = bp(r.standard_normal(n) * env, 850, 3400) * 1.25
    body = np.sin(2 * np.pi * np.cumsum(182 + 45 * np.exp(-t / 0.02)) / SR) * np.exp(-t / 0.075) * 0.55
    sn = hp(r.standard_normal(n), 2600) * np.exp(-t / (0.16 if big else 0.11)) * 0.38
    return x + body + sn


HAT_F = [205.3, 304.4, 369.6, 522.7, 540.0, 800.0]


def hat(r, decay=0.02, tone=7200):
    n = int((decay * 7 + 0.01) * SR); t = np.arange(n) / SR
    metal = sum(np.sign(np.sin(2 * np.pi * f * t + r.uniform(0, 6.283))) for f in HAT_F) / 6
    x = 0.55 * metal + 0.75 * r.standard_normal(n)
    return hp(x, tone, 4) * np.exp(-t / decay) * (1 - np.exp(-t / 0.0004))


def pad(r, notes, dur):
    n = int((dur + 1.3) * SR); t = np.arange(n) / SR
    L = np.zeros(n); R = np.zeros(n)
    for nm in notes:
        f = hz(nm)
        for det, w in [(-0.08, (1.0, 0.25)), (0.08, (0.25, 1.0)), (0.0, (0.7, 0.7))]:
            ff = f * 2 ** (det / 12)
            saw = 2 * ((ff * t + r.uniform(0, 1)) % 1) - 1
            L += w[0] * saw; R += w[1] * saw
    env = np.clip(t / 0.3, 0, 1) * np.clip((dur + 1.2 - t) / 1.2, 0, 1)
    x = np.stack([L, R], 1) * env[:, None]
    return lp(lp(x, 950), 1700) / (len(notes) * 2.2)


def bell(f):
    n = int(1.5 * SR); t = np.arange(n) / SR
    idx = 2.0 * np.exp(-t / 0.16) + 0.22
    x = np.sin(2 * np.pi * f * t + idx * np.sin(2 * np.pi * f * 2.0 * t)) * np.exp(-t / 0.42) * (1 - np.exp(-t / 0.002))
    return lp(x, 4200)


def impact(r):
    n = int(1.8 * SR); t = np.arange(n) / SR
    x = hp(lp(r.standard_normal((n, 2)) * np.exp(-t / 0.42)[:, None], 8500), 280) * 0.32
    sub = np.sin(2 * np.pi * np.cumsum(36 + 70 * np.exp(-t / 0.05)) / SR) * np.exp(-t / 0.55) * 0.6
    return x + sub[:, None]


def swell(r, dur):
    n = int(dur * SR); t = np.arange(n) / SR
    x = hp(lp(r.standard_normal((n, 2)), 7000), 400) * (np.exp((t - dur) / (dur * 0.28)))[:, None]
    return x * 0.4


def reverb(x, seconds=1.7, tau=0.27, seed=7):
    r = np.random.default_rng(seed)
    n = int(seconds * SR); t = np.arange(n) / SR
    ir = lp(r.standard_normal((n, 2)) * np.exp(-t / tau)[:, None], 5500)
    ir[:int(0.014 * SR)] = 0
    ir /= np.sqrt((ir ** 2).sum(0))
    return np.stack([signal.fftconvolve(x[:, c], ir[:, c])[:N] for c in range(2)], 1)


def pingpong(x, d, fb=0.36, taps=5):
    y = x.copy()
    for k in range(1, taps + 1):
        i = int(round(k * d * SR))
        g = fb ** k
        src = lp(x, 5200 - 700 * k)
        ch = (k % 2)                       # alternate sides
        y[i:, ch] += src[:N - i, 0] * g * 1.2
        y[i:, 1 - ch] += src[:N - i, 1] * g * 0.25
    return y


# ------------------------------------------------------------------ arrangement
CH = {
    'Gm': ('G1', ['G3', 'Bb3', 'D4'], ['D5', 'Bb4', 'G4', 'A4']),
    'Eb': ('Eb2', ['Eb3', 'G3', 'Bb3'], ['Eb5', 'Bb4', 'G4', 'F4']),
    'Cm': ('C2', ['C3', 'Eb3', 'G3'], ['Eb5', 'C5', 'G4', 'Bb4']),
    'D': ('D2', ['D3', 'F#3', 'A3'], ['D5', 'A4', 'F#4', 'A4']),
}
BARS = {-2: 'Gm', -1: 'Gm', 0: 'Gm', 1: 'Gm', 2: 'Eb', 3: 'Eb', 4: 'Cm', 5: 'Cm', 6: 'D', 7: 'Gm', 8: 'Eb', 9: 'Gm'}


def muted(t):
    return STOP[0] + 0.004 < t < STOP[1] - 0.004 or INTRO_GAP[0] - 0.002 < t < INTRO_GAP[1] - 0.002 or t > END_HIT + 0.01


def build_music():
    r = np.random.default_rng(1402)
    drums, sub, padb, bellb, fx, verb_send = Bus(), Bus(), Bus(), Bus(), Bus(), Bus()
    K = kick(np.random.default_rng(11))
    events = []                                                     # for the report

    def hit_hat(t, vel, decay=0.02, pan=0.0, tone=7200):
        if muted(t) or t < 0:
            return
        h = hat(r, decay, tone)
        drums.add(h, t, 0.38 * vel, pan)
        verb_send.add(h, t, 0.02 * vel, pan)

    # ---- intro (0 - 2.893): pad with an opening filter, bell motif, hats building
    padb_intro = pad(np.random.default_rng(3), CH['Gm'][1], F.DROP - 0.05)
    tt = np.arange(len(padb_intro)) / SR
    u = np.clip(tt / 2.85, 0, 1) ** 2
    dark = lp(padb_intro, 380)
    padb.add(dark * (1 - u)[:, None] + padb_intro * u[:, None], 0.0, 0.36)
    verb_send.add(padb_intro * u[:, None], 0.0, 0.05)
    for bar, steps in [(-2, [4, 7, 10, 14]), (-1, [0, 3, 6, 10])]:
        for j, st in enumerate(steps):
            t = step_t(bar, st)
            if t < 0 or muted(t):
                continue
            nm = CH['Gm'][2][j % 4]
            b = lp(bell(hz(nm)), 2200 + 600 * (bar + 2))
            bellb.add(b, t, 0.15)
            verb_send.add(b, t, 0.07)
    for st in range(0, 16):
        t = step_t(-1, st)
        if st < 12 and st % 2:
            continue
        hit_hat(t, 0.25 + 0.4 * st / 15, pan=0.12 if st % 4 else -0.08, tone=8500)

    # ---- the beat: bars 0-9
    for bar in range(0, 10):
        ch = BARS[bar]
        root, notes, bnotes = CH[ch]
        f0 = hz(root)
        # pad
        if bar < 8:
            p = pad(np.random.default_rng(100 + bar), notes, 4 * B)
            padb.add(p, bar_t(bar), 0.20)
            verb_send.add(p, bar_t(bar), 0.04)
        # kicks
        for st, vel in [(0, 1.0), (10, 0.85)] + ([(7, 0.5)] if bar in (1, 3, 5) else []):
            t = step_t(bar, st)
            if not muted(t) and (t < STOP[0] or t > STOP[1] + 1e-3):
                drums.add(K, t, 0.55 * vel)
        # 808
        nxt = hz(CH[BARS.get(bar + 1, 'Gm')][0])
        if bar in (0, 2, 4):
            pat = [(0, 7, None), (7, 3, None), (10, 6, None)]
        elif bar == 7:
            pat = [(0, 7, None), (7, 3, None), (10, 2, None)]
        elif bar in (1, 3, 5):
            pat = [(0, 6, None), (6, 2, None), (10, 4, None), (14, 2, nxt)]
        elif bar == 6:
            pat = [(0, 7, None), (7, 3, None), (10, 6, nxt)]
        elif bar == 8:
            pat = [(6, 2, None), (10, 4, None)]          # step 0 is the stop's own 808 (START)
        else:
            pat = []
        for st, ln, glide in pat:
            t = step_t(bar, st)
            if muted(t):
                continue
            ff = f0 * (2 if (bar in (1, 3, 5) and st == 14) else 1)
            sub.add(s808(ff, ln * S16 - 0.004, glide_to=glide), t, 0.44)
            events.append(('808', round(t, 3), root))
        # clap on 3 (half-time), ghost snares
        t = step_t(bar, 8)
        if bar <= 8 and not muted(t):
            c = clap(np.random.default_rng(200 + bar))
            drums.add(c, t, 0.52)
            verb_send.add(c, t, 0.12)
            events.append(('clap', round(t, 3)))
        for st in ({3: [15], 5: [13, 15]}.get(bar, [])):
            t = step_t(bar, st)
            drums.add(clap(np.random.default_rng(300 + bar * 16 + st)), t, 0.11)
        # hats
        if bar <= 8:
            for st in range(16):
                t = step_t(bar, st)
                sixteenths = (bar in (2, 4, 6, 8) and st >= 8) or bar == 7
                if st % 2 and not sixteenths:
                    continue
                if (bar == 1 and st >= 12) or (bar == 3 and st >= 14) or (bar == 5 and st >= 12) or (bar == 7 and 4 <= st < 8):
                    continue
                vel = (1.0 if st % 4 == 0 else 0.72 if st % 2 == 0 else 0.5) + r.uniform(-0.06, 0.06)
                hit_hat(t, vel, pan=0.14 if st % 4 == 2 else -0.06)
            # rolls
            if bar == 1:                                   # sixteenth triplets on beat 4
                for k in range(6):
                    hit_hat(step_t(1, 12) + k * B / 6, 0.5 + 0.09 * k, decay=0.016, pan=-0.1 + 0.04 * k)
            if bar == 3:                                   # 32nds into the bar line
                for k in range(4):
                    hit_hat(step_t(3, 14) + k * S16 / 2, 0.6 + 0.1 * k, decay=0.014)
            if bar == 5:                                   # 32nd triplets, rising (the machine-gun roll)
                for k in range(12):
                    hit_hat(step_t(5, 12) + k * B / 12, 0.45 + 0.05 * k, decay=0.012, tone=6800 + 220 * k, pan=0.15 - 0.025 * k)
            if bar == 7:
                for k in range(6):
                    hit_hat(step_t(7, 4) + k * B / 6, 0.55 + 0.06 * k, decay=0.015)
            for st in ({2: [6], 4: [14], 6: [6]}.get(bar, [])):
                hit_hat(step_t(bar, st), 0.8, decay=0.12, pan=0.2)
        # bell motif
        if bar <= 8:
            steps = [0, 3, 6, 10] if bar % 2 == 0 else [0, 3, 6, 11, 14]
            seq = bnotes if bar % 2 == 0 else [bnotes[0], bnotes[1], bnotes[2], bnotes[3], bnotes[1]]
            for st, nm in zip(steps, seq):
                t = step_t(bar, st)
                if muted(t) or t >= STOP[0]:
                    continue
                b = bell(hz(nm))
                bellb.add(b, t, 0.11)
                verb_send.add(b, t, 0.05)

    # ---- impacts, the stop and the end
    fx.add(impact(np.random.default_rng(21)), F.DROP, 0.55)
    fx.add(swell(np.random.default_rng(22), STOP[1] - STOP[0]), STOP[0], 0.9)
    pend = pad(np.random.default_rng(23), CH['Gm'][1], STOP[1] - STOP[0])
    padb.add(lp(pend, 600), STOP[0], 0.18)
    fx.add(impact(np.random.default_rng(24)), STOP[1], 0.6)
    drums.add(K, STOP[1], 0.6)
    sub.add(s808(hz('G1'), 4 * S16 - 0.004), STOP[1], 0.44)
    events.append(('808', round(STOP[1], 3), 'G1'))
    drums.add(K, bar_t(9), 0.6)
    sub.add(s808(hz('G1'), 8 * S16 - 0.004), bar_t(9), 0.44)
    for st in range(0, 8, 2):
        hit_hat(step_t(9, st), 0.9 if st % 4 == 0 else 0.65)
    p = pad(np.random.default_rng(109), CH['Gm'][1], END_HIT - STOP[1] + 0.2)
    padb.add(p, STOP[1], 0.2)
    verb_send.add(p, STOP[1], 0.05)
    # the last hit: big clap, kick, impact, 808 dive (an octave down over its tail)
    c = clap(np.random.default_rng(400), big=True)
    drums.add(c, END_HIT, 0.6); verb_send.add(c, END_HIT, 0.2)
    drums.add(K, END_HIT, 0.62)
    fx.add(impact(np.random.default_rng(25)), END_HIT, 0.45)
    sub.add(s808(hz('G1'), 0.64, drop_st=12, drop_len=0.5), END_HIT, 0.46)
    events.append(('808 dive', round(END_HIT, 3), 'G1'))

    bell_wet = pingpong(bellb.x, 3 * S16)
    mix = sub.x + drums.x + padb.x + bell_wet + fx.x + reverb(verb_send.x) * 0.9
    mix = hp(mix, 24, 2)
    mix = np.tanh(1.15 * mix) / np.tanh(1.15)
    # clean ending: everything is gone by 19.98 s
    t = np.arange(N) / SR
    mix *= np.clip((19.98 - t) / 0.5, 0, 1)[:, None] ** 1.5
    mix *= np.clip(t / 0.004, 0, 1)[:, None]
    return mix, events


# ------------------------------------------------------------------ sound effects (manifest sync rules)
def load_sfx(path):
    sr, x = wavfile.read(path)
    assert sr == SR, path
    if x.dtype.kind == 'i':
        x = x.astype(np.float64) / (2 ** (8 * x.dtype.itemsize - 1))
    x = np.asarray(x, np.float64)
    return x if x.ndim == 2 else np.stack([x, x], 1)


def cross_time(shot, y_target, view_lo, view_hi):
    lo, hi = view_lo, view_hi
    for _ in range(60):
        m = (lo + hi) / 2
        if F.herm(shot['keys'], m) < y_target:
            lo = m
        else:
            hi = m
    return (lo + hi) / 2


def peak_velocity_time(t0, t1):
    ts = np.linspace(t0, t1, 400)
    ys = np.array([F.cam(x) for x in ts])
    return float(ts[1:][np.argmax(np.abs(np.diff(ys)))])


def sfx_cues():
    man = json.load(open(MANIFEST))['sfx']
    cues = []                                                       # (name, sync time on the film, gain dB, why)
    cues.append(('riser_3s', F.DROP, -7, 'file end lands on the drop'))
    for i, tt in enumerate([1.05 + 0.28 * k + 1 / 38 - F.PT_OFF for k in range(3)]):   # first character appears
        cues.append(('tick', tt, -9, f'hero tag {i + 1} types on'))
    W = F.WHIPS
    cues.append(('whoosh_long', peak_velocity_time(*W['hero_drop']), -9, 'whip hero > drop (loudest point on peak speed)'))
    cues.append(('break', F.DROP, -7, 'break-apart starts'))
    s0 = F.DROP_SHOT
    for i in range(5):                                              # a spec lights up when its callout starts
        p = 0.4 + 0.075 * i - 0.005
        cues.append(('ui_blip', cross_time(s0, 1080 + p * 3024, F.DROP, W['drop_room'][0]), -13, f'drop spec {i + 1:02d} lights'))
    cues.append(('whoosh_short', peak_velocity_time(*W['drop_room']), -9, 'whip drop > no suits'))
    cues.append(('whoosh_short', peak_velocity_time(*W['room_work']), -12, 'whip no suits > four ways in'))
    cues.append(('whoosh_short', peak_velocity_time(*W['work_storm']), -9, 'whip work > storm'))
    cues.append(('rotor_spin', F.STORM[0], -19, 'swarm under the storm (looped, faded)'))
    lab = next(x for x in F.SHOTS if x['name'] == 'lab strip flick')
    cues.append(('whoosh_short', peak_velocity_time(lab['a'], lab['b'] - 0.01), -14, 'lab strip flick'))
    cues.append(('ui_blip', F.PHONE_SHOT['a'], -12, 'cut to the phone'))
    for i, tt in enumerate(F.phone_tag_times()):
        cues.append(('tick', tt + 1 / 38, -11, f'phone tag {i + 1} types on'))
    pa = F.PHONE_SHOT['a']
    cues.append(('whoosh_short', peak_velocity_time(pa + 0.52, pa + 1.02), -15, 'phone scroll into the drop'))
    cues.append(('whoosh_short', peak_velocity_time(W['start_foot'][0], END_HIT - 0.01), -16, 'glide START > footer'))
    cues.append(('logo_sting', END_HIT, -5, 'click (1.792 s into the file) on the last hit: the footer lockup lands'))
    out = []
    for name, ts, gdb, why in cues:
        m = man[name]
        sync = m.get('click_s', m.get('sync_s', 0.0)) if name == 'logo_sting' else m.get('sync_s', 0.0)
        out.append(dict(name=name, sync_time=round(ts, 3), start=round(ts - sync, 3), gain_db=gdb, why=why, path=m['path']))
    return out


def place_sfx(cues):
    bus = Bus()
    t = np.arange(N) / SR
    for c in cues:
        x = load_sfx(c['path'])
        g = 10 ** (c['gain_db'] / 20)
        if c['name'] == 'rotor_spin':                               # loop for the storm shot, faded in and out
            a, b = F.STORM
            n = int((b - a) * SR)
            x = np.tile(x, (int(np.ceil(n / len(x))) + 1, 1))[:n]
            tt = np.arange(n) / SR
            x = x * (np.clip(tt / 0.3, 0, 1) * np.clip((b - a - tt) / 0.25, 0, 1))[:, None]
        bus.add(x, c['start'], g)
    bus.x *= np.clip((19.98 - t) / 0.5, 0, 1)[:, None] ** 1.5
    return bus.x


# ------------------------------------------------------------------ loudness
def write(path, x, bits=32):
    if bits == 32:
        wavfile.write(path, SR, x.astype(np.float32))


def measure(path):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af',
                        'loudnorm=I=-14:TP=-1.5:LRA=20:print_format=json', '-f', 'null', '-'], capture_output=True, text=True)
    s = r.stderr
    return json.loads(s[s.rfind('{'):s.rfind('}') + 1])


def limit(x, ceiling_db=-2.2, look=0.004, rel=0.09):
    c = 10 ** (ceiling_db / 20)
    up = signal.resample_poly(x, 4, 1, axis=0)
    pk = np.abs(up).max(1)[:len(x) * 4].reshape(-1, 4).max(1)      # true-peak estimate per sample
    g = np.minimum(1.0, c / np.maximum(pk, 1e-9))
    L = int(look * SR)
    g = minimum_filter1d(g, size=2 * L + 1, mode='nearest')
    g = uniform_filter1d(g, size=L, mode='nearest')
    g = np.minimum(g, minimum_filter1d(np.minimum(1.0, c / np.maximum(pk, 1e-9)), size=3, mode='nearest'))
    a = np.exp(-1 / (rel * SR))
    out = signal.lfilter([1 - a], [1, -a], g - 1.0) + 1.0           # smooth release toward unity
    g = np.minimum(g, out)
    return x * g[:, None]


def main():
    work = F.WORK
    os.makedirs(work, exist_ok=True)
    music, events = build_music()
    cues = sfx_cues()
    sfx = place_sfx(cues)
    write(os.path.join(work, 'music.wav'), music)
    mix = music + sfx
    pre = os.path.join(work, 'mix_pre.wav')
    # level the mix to about -14 LUFS under a true-peak limiter, so loudnorm's linear pass only trims
    gain = 1.0
    for it in range(4):
        y = limit(mix * gain)
        write(pre, y)
        m = measure(pre)
        err = -14.0 - float(m['input_i'])
        print(f'  level pass {it}: I {m["input_i"]} LUFS, TP {m["input_tp"]} dBTP, LRA {m["input_lra"]}')
        if abs(err) < 0.15:
            break
        gain *= 10 ** (err / 20)
    final = os.path.join(work, 'audio_final.wav')
    af = (f'loudnorm=I=-14:TP=-1.5:LRA=20:measured_I={m["input_i"]}:measured_TP={m["input_tp"]}:'
          f'measured_LRA={m["input_lra"]}:measured_thresh={m["input_thresh"]}:offset={m["target_offset"]}:linear=true:print_format=json')
    r = subprocess.run(['ffmpeg', '-y', '-hide_banner', '-nostats', '-i', pre, '-af', af, '-ar', str(SR), '-c:a', 'pcm_s24le', '-t', f'{DUR:.3f}', final],
                       capture_output=True, text=True)
    s = r.stderr
    j2 = json.loads(s[s.rfind('{'):s.rfind('}') + 1])
    print('  loudnorm pass 2:', {k: j2[k] for k in ('output_i', 'output_tp', 'output_lra', 'normalization_type')})
    json.dump(dict(bpm=140, key='G minor', bars=BARS, drop=F.DROP, stop=STOP, end_hit=END_HIT, events=events, sfx=cues,
                   loudnorm_pass1=m, loudnorm_pass2=j2), open(os.path.join(work, 'audio.json'), 'w'), indent=1)
    print('audio ->', final)


if __name__ == '__main__':
    main()

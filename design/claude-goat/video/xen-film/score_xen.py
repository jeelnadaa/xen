#!/usr/bin/env python3
"""Xen film score: "four voices". Every chord is sung by four detuned copies (the four friends) that drift apart through
the bar and lock into unison on each downbeat — the audio twin of the picture's lock. Plus dive, lock, swell and the sonic logo.
Original, code-built, no samples. Run: python score_xen.py  ->  out/score.wav (mastered by the kit)."""
import numpy as np
import score as K

SR = K.SR
DETUNE = [-0.028, 0.019, -0.011, 0.024]          # max drift per voice (fraction of pitch) at the end of a bar
PAN = [-.6, .6, -.25, .25]


def voice(freqs, dur, drift_max, vol=.05, bright=.35):
    """One friend's copy of a chord: pitch drifts from unison toward drift_max across the bar (quadratic), soft attack."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    drift = 1 + drift_max * (t / dur) ** 2
    out = np.zeros(n)
    for f in freqs:
        ph = 2 * np.pi * np.cumsum(f * drift) / SR
        out += np.sin(ph) + bright * np.sin(2 * ph + .3) + bright * .4 * np.sin(3 * ph)
    env = np.minimum(1, t / .04) * np.clip((dur - t) / .08, 0, 1)
    return out * env * vol / len(freqs)


def fourvoices(m, bt, N):
    music = np.zeros(N)
    t, bar = m["from"], 0
    lift = m.get("lift", 1e9)
    while t < m["to"] - 1e-6:
        chord = [m["key_hz"] * 2 ** (s / 12) for s in m["progression"][bar % len(m["progression"])]]
        bar_len = 4 * bt
        for i in range(4):                                         # four friends, out of step, locking on the downbeat
            K.place(music, voice([f * (1 if i % 2 == 0 else 2) for f in chord], bar_len, DETUNE[i], .045 if t < lift else .055), t)
        K.place(music, K.fm(chord[0] / 2, bar_len, 1.0, 1.4, 1.2, .2), t)        # bass on the lock
        if t >= lift:                                              # pulse after the first dive
            for b in range(8):
                tb = t + b * bt / 2
                if tb >= m["to"]:
                    break
                if b in (0, 4):
                    K.place(music, K.kick(.55), tb)
                K.place(music, K.hat(.045, open_=(b == 7)), tb)
                if b % 2 == 1:
                    K.place(music, K.fm(chord[(b // 2 + 1) % 4] * 2, .25, 3.5, 1.2, 8, .05), tb)
        t += bar_len
        bar += 1
    for s0, s1 in m.get("drop", []):
        a, b = int(s0 * SR), int(s1 * SR)
        f = int(.04 * SR)
        music[a:b] *= 0.0
        music[max(0, a - f):a] *= np.linspace(1, 0, a - max(0, a - f))
    return music


def dive(ev):
    """Pass through a letter: filtered noise rises over 0.55 s, then a pitch drop at the moment we pass through."""
    n1, n2 = int(.55 * SR), int(.35 * SR)
    noise = K.rng.standard_normal(n1) * np.linspace(0, 1, n1) ** 2
    rise = K.lp(noise, 2500) * .35 + noise * .05
    t = np.arange(n2) / SR
    drop = np.sin(2 * np.pi * np.cumsum(np.linspace(520, 70, n2)) / SR) * np.exp(-t * 7) * .45
    return np.concatenate([rise, drop])


def lock(ev):
    """The snap into one: a sub thump with a short tight click."""
    n = int(.4 * SR)
    t = np.arange(n) / SR
    sub = np.sin(2 * np.pi * np.cumsum(np.linspace(95, 48, n)) / SR) * np.exp(-t * 9) * .8
    click = K.rng.standard_normal(n) * np.exp(-t * 180) * .15
    return sub + click


def swell(ev):
    """Climax: four detuned tones spread apart over 0.25 s (then the drop gives near-silence)."""
    n = int(.3 * SR)
    out = np.zeros(n)
    for i, d in enumerate(DETUNE):
        out += voice([220, 330], .3, d * 4, .18)
    return out * np.linspace(.3, 1, n)


def xenlogo(ev):
    """Sonic logo: three notes (A, E, C#) start detuned in four copies and resolve to unison, with a room tail."""
    out = np.zeros(int(2.8 * SR))
    for j, f in enumerate([440, 659.25, 554.37]):
        for i in range(4):
            n = int(1.8 * SR)
            t = np.arange(n) / SR
            dr = 1 + DETUNE[i] * np.exp(-t * 6)                      # detuned → unison
            ph = 2 * np.pi * np.cumsum(f * dr) / SR
            s = (np.sin(ph) + .2 * np.sin(2 * ph)) * np.exp(-t * 2.2) * .08
            K.place(out, s, j * .18)
    return out


for name, fn in {"dive": dive, "lock": lock, "swell": swell, "xenlogo": xenlogo}.items():
    K.register_sfx(name, fn)
K.register_style("fourvoices", fourvoices)

if __name__ == "__main__":
    K.main()

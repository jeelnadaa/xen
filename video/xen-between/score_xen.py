"""Xen 'The Zoetrope' score. Sound world: Act 1 is a dry 12 fps projector (shutter clicks, motor hum, a low drone);
at 8 s Xen pours the missing frames and the music turns liquid: glassy FM arpeggios flowing in 16ths over warm pads,
a half-time pulse for the proofs, the full groove for the watch party, and a three-note sonic logo (the >◆< chord).
Everything synthesised here from the kit's instruments: no samples, no licences."""
import numpy as np
import score as K

SR, T, rng = K.SR, K.T, K.rng


def bp(x, lo, hi):
    return K.lp(x, hi) - K.lp(x, lo)


# ---------------------------------------------------------------- SFX
def shutter_click():
    t = T(.035)
    n = rng.standard_normal(len(t))
    return .55 * (n - K.lp(n, 2500)) * np.exp(-t * 160) + .25 * np.sin(2 * np.pi * 95 * t) * np.exp(-t * 60)


SHUT = shutter_click()


def shutter(e):                          # one click per new frame, exactly 12 per second
    dur = e.get("dur", 2.0)
    out = np.zeros(int((dur + .1) * SR))
    for i in range(int(dur * 12)):
        s = int(i / 12 * SR)
        out[s:s + len(SHUT)] += SHUT * (1.0 if i % 2 == 0 else .7)
    return out


def projector(e):                        # motor hum + softer clatter under the camera move
    dur = e.get("dur", 5.0)
    t = T(dur)
    hum = .07 * (np.sin(2 * np.pi * 50 * t) + .5 * np.sin(2 * np.pi * 100 * t + .3)) * (1 + .3 * np.sin(2 * np.pi * 12 * t))
    out = hum * np.minimum(1, t / .3) * np.minimum(1, (dur - t) / .4)
    for i in range(int(dur * 12)):
        s = int(i / 12 * SR)
        seg = SHUT[: max(0, min(len(SHUT), len(out) - s))]
        out[s:s + len(seg)] += seg * .45
    return out


def pour(e):                             # liquid glass gliss: many short FM grains rising through the chord
    dur = e.get("dur", 1.0)
    out = np.zeros(int((dur + 1.2) * SR))
    notes = [146.83 * 2 ** (s / 12) for s in (12, 15, 19, 22, 24, 26, 27, 31, 34, 36, 38, 39)]
    n = max(6, int(dur * 14))
    for i in range(n):
        f = notes[int(i / n * len(notes))]
        g = K.fm(f, .9, 3.5, 1.4, 5.5, .07 * (1 - .4 * i / n))
        s = int(i / n * dur * SR)
        out[s:s + len(g)] += g
    return out


def pane(e):                             # flying through a glass frame: an air push into a bright ping on the cut
    hz = e.get("hz", 1318.5)
    pre = .42
    t = T(pre)
    n = rng.standard_normal(len(t))
    swoosh = bp(n, 400, 3500) * (t / pre) ** 2.5 * .55
    ping = K.layer(K.fm(hz, 1.4, 2.76, 1.1, 3.4, .14), K.fm(hz * 2, .7, 3.9, .6, 6, .05))
    out = np.zeros(int((pre + 1.5) * SR))
    out[: len(swoosh)] += swoosh
    s = int(pre * SR)
    out[s:s + len(ping)] += ping
    return out


def chevrons(e):                         # the two halves of the X meet: a deep weighted hit + a metallic snap
    t = T(1.6)
    body = .8 * np.sin(2 * np.pi * np.cumsum(48 + 70 * np.exp(-t * 20)) / SR) * np.exp(-t * 3)
    snap = K.fm(1567.98, .5, 1.41, 4, 12, .18)
    return K.layer(body, snap, K.taiko(.5))


for name, fn in {"shutter": shutter, "projector": projector, "pour": pour, "pane": pane, "chevrons": chevrons}.items():
    K.register_sfx(name, fn)


# ---------------------------------------------------------------- music
def zoetrope(m, bt, N):
    music = np.zeros(N)
    key = m["key_hz"]
    prog = m["progression"]
    bar = 4 * bt
    # Act 1 (0 - 7.4): a low drone that steps up a semitone-free fifth as the camera reaches the gap
    t = T(7.4)
    drone = .09 * (np.sin(2 * np.pi * key / 2 * t) + .5 * np.sin(2 * np.pi * key * .75 * t + .2)) * np.minimum(1, t / .2)
    drone *= np.clip((7.4 - t) / .05, 0, 1) * (1 + .35 * np.minimum(1, t / 7))
    K.place(music, drone, 0)
    # Act 2+ : liquid from 8.0
    start = 8.0
    nb = int((m["to"] - start) / bar + .999)
    for b in range(nb):
        t0 = start + b * bar
        chord = [key * 2 ** (s / 12) for s in prog[b % len(prog)]]
        lifted = t0 >= m.get("lift", 1e9)
        ending = t0 >= 35.0
        # pad
        K.place(music, K.pad(chord[:4], bar + .6, .045 if not lifted else .06, 1100 if t0 < 11.5 else 1900 if not lifted else 2600), t0)
        # flowing 16th arps: up then down through the chord, two octaves
        tones = [c * 2 for c in chord] + [c * 4 for c in chord[:3]]
        seq = tones + tones[-2:0:-1]
        for i in range(16):
            tt = t0 + i * bt / 4
            if tt >= m["to"] - .3:
                break
            f = seq[i % len(seq)]
            v = .055 if t0 < 11.5 else .05
            if lifted:
                v = .062
            if ending:
                v *= max(0, 1 - (tt - 35) / 4.5)
            K.place(music, K.fm(f, .55, 3.0, 1.0, 7.0, v), tt)
        if ending:
            continue
        # pulse: half-time for the proofs, full groove at the party
        for q in range(8):
            tq = t0 + q * bt / 2
            if t0 < 11.5:
                break
            if lifted:
                if q in (0, 2, 4, 6):
                    K.place(music, K.kick(.55, 90), tq)
                if q in (2, 6):
                    K.place(music, K.snare(.18), tq)
                K.place(music, K.hat(.04, open_=(q == 7)), tq + (bt / 4 if q % 2 else 0))
            else:
                if q in (0, 5):
                    K.place(music, K.kick(.45, 80), tq)
                if q in (4,):
                    K.place(music, K.snare(.1), tq)
                K.place(music, K.hat(.025), tq)
            if q % 2 == 0:
                K.place(music, K.fm(chord[0] / 2, bt * .9, 1.0, 1.3, 3.5, .16), tq)
    # final ringing chord
    K.place(music, K.pad([key, key * 1.5, key * 2 ** (10 / 12) * 2, key * 2 ** (14 / 12) * 2], 5.0, .05, 1500), 35.0)
    for s0, s1 in m.get("drop", []):
        a, b = int(s0 * SR), int(s1 * SR)
        music[a:b] = 0
    return music


K.register_style("zoetrope", zoetrope)

# sonic logo: the >◆< chord, D - A - E rising (white chevron, gold diamond, emerald chevron)
K.SFX["logo"] = lambda e: K.layer(*[np.pad(K.fm(f, 3.2, 3.5, 2.2, 1.4, .17), (int(i * .16 * SR), 0)) for i, f in enumerate((587.33, 880.0, 1318.51))])

if __name__ == "__main__":
    raise SystemExit(K.main())

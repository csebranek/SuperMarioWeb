#!/usr/bin/env python3
"""Generate a short chiptune overworld loop and write it to public/audio/overworld.wav.

Standard library only (no installs needed). Run from the project root:
    python3 scripts/make_music.py

Writes two tracks:
  overworld.wav  8 bars of 4/4 (Am F C G | Am F G C) at 150 BPM, about 12.8 s, seamless loop.
                 square-wave lead, triangle bass, quiet noise hi-hat.
  scary.wav      8 bars at 84 BPM, about 22.9 s, seamless loop. Slow D minor drone,
                 heartbeat thumps, sparse vibrato lead with minor 2nds and a tritone.
  underground.wav  8 bars at 100 BPM, about 19.2 s, loop. E minor cave groove: pulsing
                 bass ostinato, triangle lead with echoes, water drips, soft shaker.
"""
import math
import os
import random
import struct
import wave

SAMPLE_RATE = 22050
BPM = 150
EIGHTH = 60.0 / BPM / 2  # seconds per eighth note
TOTAL_EIGHTHS = 64       # 8 bars x 8 eighths

AMP_LEAD = 0.22
AMP_BASS = 0.30
AMP_HAT = 0.12

NOTE_OFFSETS = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}

# Each bar is a list of (note, length_in_eighths). Every bar must total 8 eighths.
MELODY = [
    [("A4", 2), ("C5", 1), ("E5", 2), ("C5", 1), ("A4", 2)],          # Am
    [("F4", 1), ("A4", 1), ("C5", 2), ("F5", 2), ("E5", 1), ("C5", 1)],  # F
    [("E5", 2), ("G5", 1), ("C5", 1), ("E5", 2), ("D5", 1), ("C5", 1)],  # C
    [("B4", 2), ("D5", 1), ("G4", 1), ("B4", 2), ("A4", 1), ("G4", 1)],  # G
    [("E5", 2), ("A5", 2), ("G5", 1), ("E5", 1), ("C5", 2)],          # Am
    [("A4", 1), ("C5", 1), ("F5", 2), ("E5", 1), ("D5", 1), ("C5", 2)],  # F
    [("D5", 2), ("G5", 2), ("F5", 1), ("D5", 1), ("B4", 2)],          # G
    [("C5", 4), ("G4", 2), ("C5", 2)],                                # C
]

# Bass root for each bar (matches the chord above).
BASS_ROOTS = ["A2", "F2", "C3", "G2", "A2", "F2", "G2", "C3"]


def midi_number(name):
    # Accepts names like "A4", "C#5", "Bb3".
    letter = name[0]
    accidental = 0
    idx = 1
    if len(name) > 1 and name[1] == "#":
        accidental, idx = 1, 2
    elif len(name) > 1 and name[1] == "b":
        accidental, idx = -1, 2
    octave = int(name[idx:])
    return 12 * (octave + 1) + NOTE_OFFSETS[letter] + accidental


def midi_freq(midi):
    return 440.0 * 2 ** ((midi - 69) / 12.0)


def square(cycles):
    return 1.0 if (cycles % 1.0) < 0.5 else -1.0


def triangle(cycles):
    p = cycles % 1.0
    return 4.0 * abs(p - 0.5) - 1.0


def sine(cycles):
    return math.sin(2.0 * math.pi * cycles)


def saw(cycles):
    return 2.0 * (cycles % 1.0) - 1.0


def envelope(t, length, decay):
    """Quick attack, exponential decay, short fade-out so notes never click."""
    attack = min(1.0, t / 0.004)
    release = min(1.0, max(0.0, length - t) / 0.01)
    return attack * release * math.exp(-decay * t)


def add_tone(buf, start_s, length_s, hz, amp, decay, wave_fn, vibrato=0.0):
    i0 = int(round(start_s * SAMPLE_RATE))
    n = int(round(length_s * SAMPLE_RATE))
    for i in range(n):
        j = i0 + i
        if j >= len(buf):
            break
        t = i / SAMPLE_RATE
        if vibrato:
            cycles = hz * t * (1.0 + vibrato * math.sin(2.0 * math.pi * 5.0 * t))
        else:
            cycles = hz * t
        buf[j] += amp * wave_fn(cycles) * envelope(t, length_s, decay)


def add_noise(buf, rng, start_s, length_s, amp, decay):
    i0 = int(round(start_s * SAMPLE_RATE))
    n = int(round(length_s * SAMPLE_RATE))
    for i in range(n):
        j = i0 + i
        if j >= len(buf):
            break
        t = i / SAMPLE_RATE
        buf[j] += amp * rng.uniform(-1.0, 1.0) * envelope(t, length_s, decay)


def render_loop():
    for bar in MELODY:
        assert sum(length for _, length in bar) == 8, "every melody bar must be 8 eighths"
    assert len(MELODY) == 8 and len(BASS_ROOTS) == 8

    n_samples = int(round(TOTAL_EIGHTHS * EIGHTH * SAMPLE_RATE))
    buf = [0.0] * n_samples
    rng = random.Random(1)  # fixed seed so the file is reproducible

    # Lead melody (square wave, slightly gated for articulation).
    cursor = 0
    for bar in MELODY:
        for name, length in bar:
            add_tone(buf, cursor * EIGHTH, length * EIGHTH * 0.9,
                     midi_freq(midi_number(name)), AMP_LEAD, 1.0, square)
            cursor += length

    # Bass (triangle wave): root on even eighths, octave up on odd eighths.
    for bar_index, root in enumerate(BASS_ROOTS):
        base = midi_number(root)
        for i in range(8):
            midi = base + (0 if i % 2 == 0 else 12)
            add_tone(buf, (bar_index * 8 + i) * EIGHTH, EIGHTH * 0.85,
                     midi_freq(midi), AMP_BASS, 0.8, triangle)

    # Hi-hat tick on each off-beat eighth.
    for i in range(TOTAL_EIGHTHS):
        if i % 2 == 1:
            add_noise(buf, rng, i * EIGHTH, 0.06, AMP_HAT, 40.0)

    return buf


# Scary track: slow, chromatic, unresolved. Rests are ("R", length).
SCARY_BPM = 84
SCARY_EIGHTH = 60.0 / SCARY_BPM / 2
SCARY_EIGHTHS = 64
SCARY_MELODY = [
    [("D5", 4), ("C#5", 2), ("Bb4", 2)],
    [("A4", 2), ("R", 2), ("F4", 2), ("E4", 2)],
    [("D4", 4), ("Eb4", 2), ("D4", 2)],
    [("C#4", 2), ("R", 2), ("Bb3", 2), ("A3", 2)],
    [("D4", 2), ("Eb4", 2), ("D4", 2), ("C#4", 2)],
    [("R", 4), ("A4", 2), ("Bb4", 2)],
    [("C#5", 2), ("B4", 2), ("A4", 2), ("G4", 2)],
    [("D4", 8)],
]
# Drone root per bar: chromatic creep around D with a low Bb and A.
SCARY_BASS = ["D2", "C#2", "D2", "Bb1", "D2", "C#2", "Bb1", "A1"]


def render_scary():
    for bar in SCARY_MELODY:
        assert sum(length for _, length in bar) == 8, "every scary bar must be 8 eighths"
    assert len(SCARY_MELODY) == 8 and len(SCARY_BASS) == 8

    n_samples = int(round(SCARY_EIGHTHS * SCARY_EIGHTH * SAMPLE_RATE))
    buf = [0.0] * n_samples

    # Sustained sawtooth drone, one root per bar.
    for bar_index, root in enumerate(SCARY_BASS):
        add_tone(buf, bar_index * 8 * SCARY_EIGHTH, 8 * SCARY_EIGHTH * 0.97,
                 midi_freq(midi_number(root)), 0.20, 0.3, saw)

    # Heartbeat: a low thump on beats 1 and 3 of every bar.
    for bar_index in range(8):
        for beat_eighth in (0, 4):
            start = (bar_index * 8 + beat_eighth) * SCARY_EIGHTH
            add_tone(buf, start, 0.22, 55.0, 0.40, 14.0, sine)

    # Sparse lead with vibrato; rests are skipped.
    cursor = 0
    for bar in SCARY_MELODY:
        for name, length in bar:
            if name != "R":
                add_tone(buf, cursor * SCARY_EIGHTH, length * SCARY_EIGHTH * 0.95,
                         midi_freq(midi_number(name)), 0.16, 0.6, square, vibrato=0.012)
            cursor += length
    return buf


# Underground track: a slow cave loop in E minor (Em C Am B). Pulsing bass ostinato,
# triangle lead with a quiet echo, dripping water pings and soft shaker ticks.
UNDER_BPM = 100
UNDER_EIGHTH = 60.0 / UNDER_BPM / 2
UNDER_EIGHTHS = 64
UNDER_MELODY = [
    [("E5", 2), ("G5", 1), ("B4", 1), ("E5", 2), ("D5", 2)],       # Em
    [("C5", 2), ("E5", 2), ("G5", 2), ("R", 2)],                   # C
    [("A4", 2), ("C5", 1), ("E5", 1), ("D5", 2), ("C5", 2)],       # Am
    [("B4", 2), ("D5", 1), ("F#5", 1), ("B4", 2), ("R", 2)],       # B
    [("R", 2), ("G5", 2), ("E5", 2), ("B4", 2)],                   # Em
    [("G4", 1), ("C5", 1), ("E5", 2), ("D5", 2), ("C5", 2)],       # C
    [("A4", 2), ("E5", 2), ("D5", 2), ("R", 2)],                   # Am
    [("F#5", 2), ("D5", 2), ("B4", 4)],                            # B
]
UNDER_BASS = ["E2", "C2", "A1", "B1", "E2", "C2", "A1", "B1"]
UNDER_PATTERN = [0, 0, 12, 0, 7, 0, 12, 0]  # semitone offsets per eighth within a bar


def render_underground():
    for bar in UNDER_MELODY:
        assert sum(length for _, length in bar) == 8, "every underground bar must be 8 eighths"
    assert len(UNDER_MELODY) == 8 and len(UNDER_BASS) == 8

    n_samples = int(round(UNDER_EIGHTHS * UNDER_EIGHTH * SAMPLE_RATE))
    buf = [0.0] * n_samples
    rng = random.Random(7)  # fixed seed so the file is reproducible

    # Bass ostinato (triangle): one root per bar, pulsing eighths.
    for bar_index, root in enumerate(UNDER_BASS):
        base = midi_number(root)
        for i, offset in enumerate(UNDER_PATTERN):
            add_tone(buf, (bar_index * 8 + i) * UNDER_EIGHTH, UNDER_EIGHTH * 0.8,
                     midi_freq(base + offset), 0.26, 0.9, triangle)

    # Lead (triangle) with a quieter echo two eighths later, like cave reverb.
    cursor = 0
    for bar in UNDER_MELODY:
        for name, length in bar:
            if name != "R":
                start = cursor * UNDER_EIGHTH
                hz = midi_freq(midi_number(name))
                add_tone(buf, start, length * UNDER_EIGHTH * 0.9, hz, 0.20, 0.7, triangle)
                add_tone(buf, start + 2 * UNDER_EIGHTH, length * UNDER_EIGHTH * 0.6,
                         hz, 0.08, 1.2, triangle)
            cursor += length

    # Dripping water: short high sine pings at random points in the loop.
    for i in range(UNDER_EIGHTHS):
        if rng.random() < 0.18:
            hz = rng.choice([1568.0, 1760.0, 2093.0, 2349.0])
            add_tone(buf, i * UNDER_EIGHTH + rng.uniform(0.0, UNDER_EIGHTH * 0.5),
                     0.25, hz, 0.07, 18.0, sine)

    # Soft shaker on the off-beats of every other beat.
    for i in range(UNDER_EIGHTHS):
        if i % 4 == 2:
            add_noise(buf, rng, i * UNDER_EIGHTH, 0.04, 0.06, 60.0)
    return buf


def write_wav(path, samples):
    peak = max(abs(s) for s in samples) or 1.0
    scale = 0.9 / peak
    frames = b"".join(struct.pack("<h", int(max(-1.0, min(1.0, s * scale)) * 32767)) for s in samples)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(frames)


def main():
    audio_dir = os.path.normpath(
        os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "audio"))
    tracks = [
        ("overworld.wav", render_loop()),
        ("scary.wav", render_scary()),
        ("underground.wav", render_underground()),
    ]
    for name, samples in tracks:
        out = os.path.join(audio_dir, name)
        write_wav(out, samples)
        print("wrote %s (%.2f s, %d Hz, mono 16-bit)" % (out, len(samples) / SAMPLE_RATE, SAMPLE_RATE))


if __name__ == "__main__":
    main()

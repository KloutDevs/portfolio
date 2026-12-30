import math
import pathlib
import random
import struct
import subprocess
import tempfile
import wave

RATE = 32000
OUTPUT = pathlib.Path(__file__).resolve().parent.parent / "src/assets/sounds/volley"
random.seed(12)


def blank(seconds):
    return [0.0] * int(seconds * RATE)


def noise(seconds):
    return [random.uniform(-1, 1) for _ in range(int(seconds * RATE))]


def low_pass(samples, cutoff):
    k = 1 - math.exp(-math.tau * cutoff / RATE)
    out, state = [], 0.0
    for value in samples:
        state += (value - state) * k
        out.append(state)
    return out


def band_pass(samples, centre, width):
    r = math.exp(-math.pi * width / RATE)
    a1, a2 = 2 * r * math.cos(math.tau * centre / RATE), -r * r
    gain, y1, y2, out = (1 - r) * 1.6, 0.0, 0.0, []
    for value in samples:
        y = value * gain + a1 * y1 + a2 * y2
        y2, y1 = y1, y
        out.append(y)
    return out


def shape(samples, attack, decay):
    return [v * min(1, i / RATE / attack) * math.exp(-i / RATE / decay) for i, v in enumerate(samples)]


def thump(seconds, start, stop, decay, bend=.03):
    out, phase = [], 0.0
    for i in range(int(seconds * RATE)):
        t = i / RATE
        phase += math.tau * (stop + (start - stop) * math.exp(-t / bend)) / RATE
        out.append(math.sin(phase) * math.exp(-t / decay) * min(1, t / .0008))
    return out


def mix(*layers):
    out = [0.0] * max(len(samples) for samples, _ in layers)
    for samples, level in layers:
        for i, value in enumerate(samples):
            out[i] += value * level
    return out


def save(name, samples, peak=.85, bitrate="64k"):
    top = max(abs(v) for v in samples) or 1
    data = b"".join(struct.pack("<h", int(max(-1, min(1, v / top * peak)) * 32767)) for v in samples)
    with tempfile.NamedTemporaryFile(suffix=".wav") as temporary:
        with wave.open(temporary.name, "wb") as file:
            file.setnchannels(1)
            file.setsampwidth(2)
            file.setframerate(RATE)
            file.writeframes(data)
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", temporary.name, "-b:a", bitrate, str(OUTPUT / f"{name}.mp3")], check=True)


def ball_hit(slap, body, ring):
    skin = shape(band_pass(noise(.3), 1900, 1500), .0006, .013 + .012 * slap)
    air = shape(band_pass(noise(.3), 520, 260), .001, .045)
    return mix((thump(.35, 240 * ring, 118 * ring, .07), body), (thump(.3, 520 * ring, 410 * ring, .03), .3), (skin, 1.5 * slap), (air, .9))


def whistle():
    out, phase = [], [0.0, 0.0]
    length = .62
    breath = band_pass(noise(length), 3000, 900)
    for i in range(int(length * RATE)):
        t = i / RATE
        flutter = math.sin(math.tau * 38 * t)
        envelope = min(1, t / .02) * min(1, (length - t) / .06) * (.72 + .28 * flutter)
        value = 0
        for k, frequency in enumerate((2780, 3010)):
            phase[k] += math.tau * (frequency + 45 * flutter) / RATE
            value += math.sin(phase[k]) * .5
        out.append((value + breath[i] * .5) * envelope)
    return out


def crowd(seconds, energy, claps):
    total = blank(seconds)
    for _ in range(34):
        pitch, start, length = random.choice((random.uniform(130, 210), random.uniform(230, 380))), random.uniform(0, .35), random.uniform(.6, 1) * seconds * .8
        rise, wobble, phase = random.uniform(1.1, 1.5), random.uniform(4, 7), 0.0
        raw = []
        for i in range(int(length * RATE)):
            t = i / RATE
            bend = 1 + (rise - 1) * math.sin(min(1, t / length * 1.4) * math.pi) + .02 * math.sin(math.tau * wobble * t)
            phase = (phase + pitch * bend / RATE) % 1
            raw.append((1 - 2 * phase + random.uniform(-.5, .5)) * min(1, t / .09) * min(1, (length - t) / .5))
        vowel = random.choice(((730, 1150), (640, 1190), (520, 950)))
        voiced = mix((band_pass(raw, vowel[0], 110), 1), (band_pass(raw, vowel[1], 160), .7), (band_pass(raw, 2600, 300), .22))
        offset = int(start * RATE)
        for i, value in enumerate(voiced):
            if offset + i < len(total):
                total[offset + i] += value * energy
    for _ in range(claps):
        at = int(random.triangular(.1, seconds - .1, seconds * .45) * RATE)
        burst = shape(band_pass(noise(.05), random.uniform(1100, 2400), 900), .0005, .009)
        level = random.uniform(.25, .8)
        for i, value in enumerate(burst):
            if at + i < len(total):
                total[at + i] += value * level
    return [v * min(1, i / RATE / .06) * min(1, (len(total) - i) / RATE / .7) for i, v in enumerate(total)]


def clapping(beats, tempo):
    total = blank(beats * tempo + .4)
    for beat in range(beats):
        for _ in range(26):
            at = int((beat * tempo + abs(random.gauss(.03, .022))) * RATE)
            burst = shape(band_pass(noise(.05), random.uniform(1000, 2100), 800), .0005, .01)
            level = random.uniform(.25, .8)
            for i, value in enumerate(burst):
                total[at + i] += value * level
    return total


def waves():
    seconds = 14
    deep, wash, hiss = low_pass(noise(seconds), 260), band_pass(noise(seconds), 700, 900), band_pass(noise(seconds), 3600, 3200)
    out = []
    for i in range(len(deep)):
        t = i / RATE
        swell = .5 + .5 * math.sin(math.tau * t / 7 - 1.2)
        second = .5 + .5 * math.sin(math.tau * t / 4.67 + .8)
        out.append(deep[i] * (1.3 + swell) + wash[i] * (.12 + .55 * swell ** 2.2) + hiss[i] * (.02 + .24 * swell ** 4 + .07 * second ** 3))
    return out


def sand(seconds, low, decay):
    return mix((shape(band_pass(noise(seconds), 1500, 1700), .004, decay), 1), (shape(low_pass(noise(seconds), low), .002, decay * .7), 2.2))


OUTPUT.mkdir(parents=True, exist_ok=True)
save("bump", ball_hit(.35, 1, .9))
save("finger", ball_hit(.12, .55, 1.25), .6)
save("spike", mix((ball_hit(1.3, 1.25, .8), 1), (shape(noise(.12), .0004, .01), .5)), .98)
save("sand", mix((sand(.5, 220, .07), 1), (thump(.3, 120, 62, .06), .8)))
save("step", sand(.22, 300, .035), .5)
save("net", mix((shape(band_pass(noise(.6), 900, 700), .004, .09), 1), (shape(band_pass(noise(.6), 2400, 1200), .01, .14), .5), (thump(.4, 95, 70, .12), .5)), .7)
save("whistle", whistle(), .6)
save("cheer", crowd(3.0, 1, 170), .85)
save("sigh", low_pass(crowd(1.8, .8, 14), 1100), .6)
save("clap", clapping(8, .34), .7)
save("gasp", mix((crowd(1.1, .9, 0), 1), (shape(band_pass(noise(1.1), 1500, 1200), .12, .22), .5)), .6)
save("waves", waves(), .8)

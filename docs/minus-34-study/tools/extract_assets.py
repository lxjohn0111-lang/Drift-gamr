#!/usr/bin/env python3
"""Unpack the media embedded in a local copy of minus-34.html (v96).

    python3 -I extract_assets.py /path/to/minus-34.html /path/outside/this/repo

The output belongs to the game's author (all rights reserved). Keep it private:
do not commit it here and do not ship it in another game.
"""
import array, base64, hashlib, json, pathlib, re, struct, sys, wave, zlib

text = open(sys.argv[1], encoding="utf-8").read()
out = pathlib.Path(sys.argv[2])
manifest = []


def save(rel, data, **info):
    path = out / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    manifest.append(dict(file=rel, bytes=len(data), sha256=hashlib.sha256(data).hexdigest(), **info))


def save_wav(rel, raw, channels, width, rate, **info):
    path = out / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(channels), w.setsampwidth(width), w.setframerate(rate)
        w.writeframes(raw)
    manifest.append(dict(file=rel, seconds=round(len(raw) / channels / width / rate, 3),
                         channels=channels, bits=width * 8, rate=rate, **info))


def blob_after(marker):
    """First long base64 string decoded after a named function."""
    return base64.b64decode(re.compile(r'atob\("([A-Za-z0-9+/=]{1000,})"\)').search(text, text.index(marker))[1])


def gray_png(width, height, pixels):
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data))
    rows = b"".join(b"\0" + pixels[y * width:(y + 1) * width] for y in range(height))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 0, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b""))


# Audio
save("audio/unused_loop.m4a", base64.b64decode(re.search(r'<audio id="sound"[^>]*base64,([A-Za-z0-9+/=]+)', text)[1]),
     note="muted <audio> tag that no script refers to")
save_wav("audio/wave_forest_loop.wav", blob_after("function getWavePCM"), 1, 2, 8000)
wipers = array.array("f", blob_after("function getWiperPCM"))
size = len(wipers) // 3
for k in range(3):
    part = wipers[k * size:(k + 1) * size]
    pcm = struct.pack(f"<{len(part)}h", *(max(-32768, min(32767, round(v * 32767))) for v in part))
    save_wav(f"audio/wiper_{k + 1}.wav", pcm, 2, 2, 48000, note="stored as float32 in the game")
bank = blob_after("function getImpactPCM")
for name, first, frames in (("pole", 0, 52800), ("tree", 52800, 32640), ("fatal_layer", 85440, 48000), ("marker_post", 133440, 8640)):
    save_wav(f"audio/impact_{name}.wav", bank[first * 4:(first + frames) * 4], 2, 2, 48000)
save_wav("audio/race_entry.wav", blob_after("function enterRace"), 2, 3, 48000)

# Pictures
lo, hi = text.index("var countryFlags"), text.index("var driverBook")
for m in re.finditer(r'(\w\w): "data:image/webp;base64,([A-Za-z0-9+/=]+)"', text[lo:hi]):
    save(f"flags/{m[1]}.webp", base64.b64decode(m[2]), licence="MIT, flag-icons")
for n, m in enumerate(re.finditer(r'return \[(\d+), (\d+), "([A-Za-z0-9+/=]{800,})"\]', text)):
    w, h, pixels = int(m[1]), int(m[2]), bytearray()
    for byte in base64.b64decode(m[3]):          # top 2 bits: brightness, low 6 bits: run length - 1
        pixels += bytes([(byte >> 6) * 85]) * ((byte & 63) + 1)
    assert len(pixels) == w * h, n
    save(f"lantern_text/{n:02d}.png", gray_png(w, h, bytes(pixels)))

# The only stored 3D model: the car stereo. Vertices are int16 [x y z nx ny nz], x/200 = millimetres.
start = text.index('const chunks = { "shell"')
line = text[start:text.index("\n", start)]
colours = {n: int(c) for n, c in re.findall(r"(\w+): (?:lit|finish)\((\d+),", text[start + len(line):start + len(line) + 1500])}
obj, base, triangles = [], 1, 0
mtl = []
for name, v, f in re.findall(r'"?([\w-]+)"?: \["([A-Za-z0-9+/=]+)", "([A-Za-z0-9+/=]+)"\]', line):
    v, f = base64.b64decode(v), base64.b64decode(f)
    a, idx = struct.unpack(f"<{len(v) // 2}h", v), struct.unpack(f"<{len(f) // 2}H", f)
    count = len(a) // 6
    assert len(a) % 6 == 0 and len(idx) % 3 == 0 and max(idx) < count, name
    c = colours.get(name, 0x808080)
    mtl.append("newmtl %s\nKd %.4f %.4f %.4f\n" % (name, (c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255))
    obj += [f"o {name}", f"usemtl {name}"]
    obj += ["v %.3f %.3f %.3f" % tuple(x / 200 for x in a[k * 6:k * 6 + 3]) for k in range(count)]
    obj += ["vn %.4f %.4f %.4f" % tuple(x / 32767 for x in a[k * 6 + 3:k * 6 + 6]) for k in range(count)]
    obj += ["f " + " ".join(f"{q + base}//{q + base}" for q in idx[k:k + 3]) for k in range(0, len(idx), 3)]
    base += count
    triangles += len(idx) // 3
save("model/radio.obj", ("mtllib radio.mtl\n" + "\n".join(obj)).encode(), triangles=triangles, vertices=base - 1)
save("model/radio.mtl", "\n".join(mtl).encode())

(out / "manifest.json").write_text(json.dumps(manifest, indent=1))
print(len(manifest), "files written to", out)

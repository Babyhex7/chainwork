"""Narration: one mp3 per scene plus word timings (seconds) for caption sync.

Uses Edge TTS (free, no key). Run: .venv/bin/python tts.py
"""
import asyncio, json, pathlib, subprocess, sys
import edge_tts

ROOT = pathlib.Path(__file__).parent
OUT = ROOT / "out" / "vo"


async def synth(text, voice, rate, mp3):
    words = []
    comm = edge_tts.Communicate(text, voice, rate=rate, boundary="WordBoundary")
    with open(mp3, "wb") as f:
        async for chunk in comm.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                words.append({"w": chunk["text"], "t": chunk["offset"] / 1e7, "d": chunk["duration"] / 1e7})
    return words


def duration(path):
    out = subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)])
    return float(out)


async def main():
    script = json.loads((ROOT / "script.json").read_text())
    OUT.mkdir(parents=True, exist_ok=True)
    total = 0.0
    only = set(sys.argv[1:])  # optional scene filter: tts.py S2
    for s in script["scenes"]:
        if only and s["id"] not in only:
            continue
        mp3 = OUT / f"{s['id']}.mp3"
        words = await synth(s["vo"], script["voice"], script["rate"], mp3)
        d = duration(mp3)
        (OUT / f"{s['id']}.json").write_text(json.dumps({"duration": d, "words": words}, indent=1))
        total += d
        print(f"{s['id']}: {d:5.1f}s  {len(words)} words")
    print(f"narration total: {total:.1f}s")


asyncio.run(main())

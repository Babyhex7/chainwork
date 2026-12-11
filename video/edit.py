#!/usr/bin/env python3
"""Cuts the raw clips to the narration and renders out/chainwork-demo.mp4.

Each scene is a list of clips. A clip is pinned to the narration by anchors: a marker the recorder
wrote (a moment in the raw clip) and the time it must land on in the scene. Between two anchors the
footage plays at whatever speed makes it fit:
  * shorter than its slot  -> plays at 1x, then holds its last frame
  * up to 1.5x             -> sped up silently (cursor moves, zooms)
  * up to 24x              -> sped up to a whole number, with an "N× speed" label
  * beyond that            -> the middle is cut, with a "wait cut" label
Narration starts LEAD seconds into each scene. Captions appear on their trigger word.
"""
import json, math, os, re, shutil, subprocess, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "out")
RAW, VO, CAP = (os.path.join(OUT, d) for d in ("raw", "vo", "captions"))
WORK = os.path.join(OUT, "edit")
LEAD, FPS = 0.4, 30
QUIET = 1.5      # silent speed-up limit
MAX_SPEED = 24   # labelled speed-up limit

script = json.load(open(os.path.join(ROOT, "script.json")))
vo = {s["id"]: json.load(open(os.path.join(VO, f"{s['id']}.json"))) for s in script["scenes"]}
captions = json.load(open(os.path.join(CAP, "index.json")))


def raw(name):
    return json.load(open(os.path.join(RAW, f"{name}.json")))


def has(name):
    return os.path.exists(os.path.join(RAW, f"{name}.mp4"))


def W(scene, word, n=1):
    """Scene time at which the n-th occurrence of `word` is spoken."""
    want = re.sub(r"\W", "", word).lower()
    hits = [w for w in vo[scene]["words"] if re.sub(r"\W", "", w["w"]).lower() == want]
    if len(hits) < n:
        sys.exit(f"{scene}: word {word!r} #{n} not in narration")
    return hits[n - 1]["t"] + LEAD


def END(scene):
    return vo[scene]["duration"] + LEAD


def ff(*args):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *map(str, args)], check=True)


ENC = ["-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", "-r", FPS]


# ---------- the cut ----------

def scenes():
    aevum = has("S7b")
    S = {}

    S["S1"] = [("S1", [("start", 0), ("funds", W("S1", "Nobody") - 0.1), ("__end", END("S1") + 0.8)])]
    # S2: the sourced cards (HTML) until "Today", then the before/after DAG (Remotion).
    cut = remotion_props()["cut"]
    S["S2"] = [("S2", [("start", 0), (f"@{cut}", cut)]), ("S2ba", "full")]
    S["S3"] = [("S3", "full")]

    S["S4"] = [("S4", [
        ("start", 0),
        ("permit", W("S4", "permit") - 0.2),
        ("rows", W("S4", "split")),
        ("cap0", W("S4", "thirty") - 0.35),
        ("cap1", W("S4", "fifty")),
        ("cap2", W("S4", "twenty") + 0.3),
        ("agents", W("S4", "registered")),
        ("deadline", W("S4", "deadline")),
        ("lock", W("S4", "click") - 0.5, "quiet"),
        ("signing", W("S4", "click") + 0.5),
        ("job", W("S4", "onchain") + 0.4),
        ("settled", W("S4", "onchain") + 1.9),
        ("__end", W("S4", "onchain") + 2.3),
    ])]

    S["S5"] = [("S5", [
        ("start", 0),
        ("run", 1.6),
        ("paid0", W("S5", "proof")),
        ("paid1", W("S5", "gas")),
        ("paid2", W("S5", "lands")),
        ("inspector", W("S5", "work", 2) + 0.3, "quiet"),
        ("verified", W("S5", "matches")),
        ("__end", END("S5") + 1.2),
    ])]

    fan_at = W("S6", "fanout") - 0.3
    S["S6"] = [
        ("S6", [
            ("start", 0),
            ("overcap", W("S6", "signs")),
            ("overcap_refused", W("S6", "ExceedsCap") - 0.6),
            ("overcap_out", W("S6", "moved") + 0.6),
            ("skip", W("S6", "auditor") + 0.8),
            ("skip_refused", W("S6", "DependencyNotPaid") - 1.6),
            ("skip_out", W("S6", "Now", 2) + 0.4),
            ("timeout", W("S6", "silent") + 0.8),
            ("deadline", W("S6", "passes") + 0.6),
            ("expired", W("S6", "expire") + 0.5),
            ("funds", W("S6", "fifty") + 0.3),
            ("end", fan_at),
        ]),
        ("S6fan", [("start", fan_at), ("run", fan_at + 0.6), ("paid", W("S6", "paid", 2) + 0.3), ("__end", END("S6") + 1.0)]),
    ]

    reg = W("S7", "Reputation") + 0.7
    S["S7"] = [("S7a", [("start", 0), ("trail", W("S7", "audit") + 0.4), ("__end", W("S7", "and") if aevum else reg - 1.6)])]
    if aevum:
        S["S7"].append(("S7b", [("start", W("S7", "and")), ("__end", reg - 1.6)]))
    card = W("S7", "And", 2) - 0.1
    S["S7"] += [
        ("S7c", [("start", reg - 1.6), ("registry", reg), ("__end", card)]),
        ("S7card", [("start", card), ("__end", END("S7") + 1.0)]),
    ]
    S["S8"] = [("S8", "full")]
    return S


def remotion_props():
    t = json.load(open(os.path.join(OUT, "remotion", "props.json")))["t"]
    cut = float(re.search(r"CUT = ([\d.]+)", open(os.path.join(ROOT, "remotion", "props.mjs")).read()).group(1))
    return {"cut": cut, **t}


# Sound: a soft click on every real click in the recordings, a low accent on the big reveals.
CLICKS = {"S4": [("signing", 0)], "S5": [("run", 0), ("verified", -0.3)], "S6": [("overcap", 0), ("skip", 0), ("timeout", 0)]}


def accents(plan, starts):
    clicks = []
    for sid, names in CLICKS.items():
        anchors = {x[0]: x[1] for x in plan[sid][0][1]}
        clicks += [starts[sid] + anchors[n] + dt for n, dt in names if n in anchors]
    r = remotion_props()
    hits = [starts["S1"] + 0.05, starts["S2"] + r["cut"] + r["cw"] - 0.35, starts["S8"] + 0.3]
    return sorted(clicks), hits


def soundtrack(total, clicks, hits, narration, out):
    """Restrained pad (Dm9 <-> Bbmaj7) ducked under the voice, plus clicks and low accents."""
    def pad(detune):
        ch = lambda fs: "+".join(f"{a}*sin(2*PI*{f * detune:.3f}*t)" for a, f in zip((0.30, 0.20, 0.12, 0.08, 0.05), fs))
        return (f"(0.85+0.15*sin(2*PI*t/5.3))*((0.5+0.5*sin(2*PI*t/16))*({ch((73.42, 110.0, 174.61, 220.0, 329.63))})"
                f"+(0.5-0.5*sin(2*PI*t/16))*({ch((58.27, 116.54, 174.61, 220.0, 293.66))}))")
    music = os.path.join(WORK, "music.wav")
    ff("-f", "lavfi", "-i", f"aevalsrc=exprs='{pad(1.0)}|{pad(1.004)}':s=48000:d={total:.3f}",
       "-af", f"lowpass=f=900,aecho=0.8:0.6:140|260:0.22|0.12,afade=t=in:d=2.5,afade=t=out:st={total - 3.5:.3f}:d=3.5",
       music)
    # bring the bed to about -31 LUFS before ducking
    stats = subprocess.run(["ffmpeg", "-i", music, "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
    lufs = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", stats)[-1])
    gain = -31 - lufs

    click = lambda c: (f"if(between(t,{c:.3f},{c + 0.12:.3f}),exp(-(t-{c:.3f})*70)*(0.35*sin(2*PI*1400*(t-{c:.3f}))"
                       f"+0.2*sin(2*PI*2900*(t-{c:.3f}))),0)")
    hit = lambda h: (f"if(between(t,{h:.3f},{h + 2.5:.3f}),exp(-(t-{h:.3f})*2.4)*0.8*sin(2*PI*46*(t-{h:.3f}))"
                     f"+exp(-(t-{h:.3f})*9)*0.25*sin(2*PI*92*(t-{h:.3f})),0)")
    expr = "+".join([click(c) for c in clicks] + [hit(h) for h in hits]) or "0"
    sfx = os.path.join(WORK, "sfx.wav")
    ff("-f", "lavfi", "-i", f"aevalsrc=exprs='{expr}':s=48000:d={total:.3f}", "-af", "volume=0.55", sfx)

    ff("-i", narration, "-i", music, "-i", sfx, "-filter_complex",
       f"[0:a]aresample=48000,asplit=2[vo][key];"
       f"[1:a]volume={gain:.2f}dB[bed];"
       f"[bed][key]sidechaincompress=threshold=0.02:ratio=6:attack=40:release=650[duck];"
       f"[2:a]pan=stereo|c0=0.7071*c0|c1=0.7071*c0[fx];"
       f"[vo]pan=stereo|c0=0.7071*c0|c1=0.7071*c0[v2];"
       f"[v2][duck][fx]amix=inputs=3:normalize=0,alimiter=limit=0.89:level=false[a]",
       "-map", "[a]", "-c:a", "aac", "-b:a", "192k", "-t", f"{total:.3f}", out)


# Captions on the screen recordings only; the animated scenes carry their own text.
CAPTIONED = {"S1", "S4", "S5", "S6", "S7"}


# ---------- rendering ----------

def label_png(speed):
    return os.path.join(CAP, "label_wait.png" if speed == "cut" else f"label_{speed}x.png")


def render_piece(src, a, b, d, out, labels, t0, hold_end, quiet=False):
    """Raw [a, b] into `d` seconds. Appends label spans (scene time) to `labels`."""
    r = max(0.0, b - a)
    frames = max(1, round(d * FPS))
    pieces = []  # (start, length, speed)
    if hold_end or r <= d * 1.02:
        pieces.append((a, min(r, d), 1.0))
    elif r / d <= QUIET or quiet:
        pieces.append((a, r, r / d))
    elif r / d <= MAX_SPEED:
        n = max(2, round(r / d))
        # land exactly on the anchor at b
        pieces.append((max(a, b - n * d), min(r, n * d), n))
        labels.append((t0, t0 + d, n))
    else:
        h1, h2 = d * 0.45, d * 0.55
        pieces += [(a, h1, 1.0), (b - h2, h2, 1.0)]
        labels.append((t0 + h1, t0 + d, "cut"))

    parts = []
    for i, (s, ln, sp) in enumerate(pieces):
        p = f"{out}.{i}.mp4"
        n = max(1, round(ln / sp * FPS)) if len(pieces) > 1 else frames
        ff("-ss", f"{s:.3f}", "-t", f"{ln + 0.2:.3f}", "-i", src,
           "-vf", f"setpts=(PTS-STARTPTS)/{sp},fps={FPS},tpad=stop_mode=clone:stop_duration=30",
           "-frames:v", n, "-an", *ENC, p)
        parts.append(p)
    if len(parts) == 1:
        os.replace(parts[0], out)
    else:
        concat(parts, out)


def concat(parts, out):
    lst = out + ".txt"
    with open(lst, "w") as f:
        f.writelines(f"file '{p}'\n" for p in parts)
    ff("-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", out)
    for p in parts:
        os.remove(p)
    os.remove(lst)


def duration(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
                         capture_output=True, text=True, check=True).stdout
    return float(out)


def build_scene(sid, clips):
    parts, labels = [], []
    t = 0.0
    for name, anchors in clips:
        src = os.path.join(RAW, f"{name}.mp4")
        m = raw(name)
        m.setdefault("start", 0.0)
        if anchors == "full":
            p = os.path.join(WORK, f"{sid}_{name}.mp4")
            ff("-i", src, "-t", f"{m['__duration']:.3f}", "-vf", f"fps={FPS}", "-an", *ENC, p)
            parts.append(p)
            t += duration(p)
            continue
        for x in anchors:  # "@12.5" is a raw-clip time, for clips timed to the narration already
            if x[0].startswith("@"):
                m[x[0]] = float(x[0][1:])
        anchors = [(x[0], x[1], len(x) > 2) for x in anchors if x[0] == "__end" or x[0] in m]
        for i in range(len(anchors) - 1):
            (ka, oa, _), (kb, ob, quiet) = anchors[i], anchors[i + 1]
            a = m[ka] if ka != "__end" else m["__duration"]
            b = m[kb] if kb != "__end" else m["__duration"]
            if kb == "__end":
                b = min(m["__duration"], a + (ob - oa))  # holds are trimmed, never sped up
            d = ob - oa
            if d <= 0.02:
                continue
            p = os.path.join(WORK, f"{sid}_{name}_{i:02d}.mp4")
            render_piece(src, a, b, d, p, labels, oa, hold_end=(kb == "__end"), quiet=quiet)
            parts.append(p)
            t = ob
    body = os.path.join(WORK, f"{sid}_body.mp4")
    concat(parts, body)
    length = duration(body)
    return body, length, labels


def overlay(sid, body, length, labels):
    """Captions (bottom) and speed labels (top right), each with a short fade."""
    layers = []
    if sid in CAPTIONED:
        caps = captions.get(sid, [])
        starts = []
        for c in caps:
            if c["at"] == "@end":
                starts.append(VERIFIED.get(sid, END(sid)))
            else:
                starts.append(W(sid, c["at"]) - 0.05)
        for i, c in enumerate(caps):
            s = starts[i]
            e = min(s + 3.2, starts[i + 1] - 0.15 if i + 1 < len(caps) else length - 0.2, length - 0.2)
            layers.append((os.path.join(CAP, c["file"]), s, e))
    for s, e, sp in labels:
        if e - s >= 0.5:
            layers.append((label_png(sp), s, e))
    out = os.path.join(WORK, f"{sid}.mp4")
    if not layers:
        shutil.copy(body, out)
        return out
    args = ["-i", body]
    for png, _, _ in layers:
        args += ["-loop", "1", "-framerate", FPS, "-t", f"{length:.3f}", "-i", png]
    chain, last = [], "0:v"
    for i, (_, s, e) in enumerate(layers, start=1):
        f = min(0.22, (e - s) / 3)
        chain.append(f"[{i}:v]format=rgba,fade=t=in:st={s:.3f}:d={f:.3f}:alpha=1,"
                     f"fade=t=out:st={e - f:.3f}:d={f:.3f}:alpha=1[o{i}]")
        chain.append(f"[{last}][o{i}]overlay=0:0:enable='between(t,{s:.3f},{e:.3f})'[v{i}]")
        last = f"v{i}"
    ff(*args, "-filter_complex", ";".join(chain), "-map", f"[{last}]", "-t", f"{length:.3f}", *ENC, out)
    return out


VERIFIED = {}


def main():
    only = set(sys.argv[1:])
    os.makedirs(WORK, exist_ok=True)
    plan = scenes()
    VERIFIED["S5"] = next(x[1] for x in plan["S5"][0][1] if x[0] == "verified")
    built = []
    for s in script["scenes"]:
        sid = s["id"]
        path = os.path.join(WORK, f"{sid}.mp4")
        if only and sid not in only and os.path.exists(path):
            built.append((sid, path, duration(path)))
            continue
        missing = [n for n, _ in plan[sid] if not has(n)]
        if missing:
            sys.exit(f"{sid}: missing raw clips {missing}")
        body, length, labels = build_scene(sid, plan[sid])
        if length < END(sid) + 0.3:
            print(f"  ! {sid} is {length:.1f}s, narration needs {END(sid) + 0.3:.1f}s")
        path = overlay(sid, body, length, labels)
        built.append((sid, path, length))
        tags = ", ".join(f"{sp}{'' if sp == 'cut' else 'x'}@{a:.1f}" for a, _, sp in labels) or "none"
        print(f"{sid}: {length:5.1f}s  speed labels: {tags}")

    # picture
    video = os.path.join(WORK, "picture.mp4")
    concat_list = os.path.join(WORK, "picture.txt")
    with open(concat_list, "w") as f:
        f.writelines(f"file '{p}'\n" for _, p, _ in built)
    ff("-f", "concat", "-safe", "0", "-i", concat_list, "-c", "copy", video)
    total = sum(l for _, _, l in built)

    # narration: each scene's VO starts LEAD into the scene
    args, mix, t = [], [], 0.0
    for i, (sid, _, length) in enumerate(built):
        args += ["-i", os.path.join(VO, f"{sid}.mp3")]
        ms = round((t + LEAD) * 1000)
        mix.append(f"[{i}:a]aresample=48000,adelay={ms}|{ms}[a{i}]")
        t += length
    mix.append("".join(f"[a{i}]" for i in range(len(built))) +
               f"amix=inputs={len(built)}:normalize=0,apad,atrim=0:{total:.3f},"
               "loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[a]")
    audio = os.path.join(WORK, "narration.m4a")
    ff(*args, "-filter_complex", ";".join(mix), "-map", "[a]", "-c:a", "aac", "-b:a", "192k", audio)

    starts, t = {}, 0.0
    for sid, _, length in built:
        starts[sid] = t
        t += length
    clicks, hits = accents(plan, starts)
    mixed = os.path.join(WORK, "mix.m4a")
    soundtrack(total, clicks, hits, audio, mixed)

    final = os.path.join(OUT, "chainwork-demo.mp4")
    ff("-i", video, "-i", mixed, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "copy",
       "-movflags", "+faststart", "-shortest", final)
    print(f"\n{final}  {total:.1f}s ({int(total // 60)}:{total % 60:04.1f})")


if __name__ == "__main__":
    main()

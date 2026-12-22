from pathlib import Path
import stable_whisper

AUDIO = "public/audio/come_nigh.mp3"
OUT_LRC = Path("public/data/lyrics.lrc")

LINES = [
    "Whan midnight calleth,",
    "my shadow falleth.",
    "Thy name I keep",
    "where dead men sleep.",
    "come nigh",
    "come nigh",
    "come nigh",
    "come nigh",
    "If love be sin,",
    "then let me in.",
    "Beneath black sky",
    "with thee",
    "I die.",
    "with thee I die",
    "Whan midnight calleth",
    "come nigh",
]

def fmt(sec: float) -> str:
    sec = max(0.0, float(sec))
    m = int(sec // 60)
    s = sec % 60
    return f"[{m:02d}:{s:05.2f}]"

print("Loading Whisper small.en for forced alignment...")
model = stable_whisper.load_model("small.en")

print(f"Aligning {len(LINES)} lines to {AUDIO}...")
result = model.align(
    AUDIO,
    "\n".join(LINES),
    language="en",
    original_split=True,
    vad=False,
)

lrc_rows = []
segs = result.segments
for i, seg in enumerate(segs):
    text = seg.text.strip()
    if not text:
        continue
    lrc_rows.append(f"{fmt(seg.start)}{text}")
    next_start = segs[i + 1].start if i + 1 < len(segs) else None
    if next_start is None or (next_start - seg.end) > 1.8:
        lrc_rows.append(f"{fmt(seg.end + 0.35)}")

OUT_LRC.parent.mkdir(parents=True, exist_ok=True)
OUT_LRC.write_text("\n".join(lrc_rows) + "\n", encoding="utf-8")

print("\n✓ Generated public/data/lyrics.lrc:\n")
print(OUT_LRC.read_text(encoding="utf-8"))

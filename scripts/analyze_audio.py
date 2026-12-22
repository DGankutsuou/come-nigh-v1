import json
from pathlib import Path
import librosa
import numpy as np

AUDIO_PATH = Path("public/audio/come_nigh.mp3")
OUT_PATH = Path("public/data/audio_map.json")
FPS = 30

y, sr = librosa.load(str(AUDIO_PATH), sr=22050, mono=True)
duration = float(librosa.get_duration(y=y, sr=sr))
total_frames = int(np.ceil(duration * FPS))

y_harm, y_perc = librosa.effects.hpss(y)
tempo, beat_frames = librosa.beat.beat_track(y=y_perc, sr=sr)
bpm = float(np.atleast_1d(tempo)[0])
beats = [round(float(t), 3) for t in librosa.frames_to_time(beat_frames, sr=sr)]

S_perc = np.abs(librosa.stft(y_perc, n_fft=2048, hop_length=512))
freqs = librosa.fft_frequencies(sr=sr, n_fft=2048)
snare_mask = (freqs >= 900) & (freqs <= 7500)
snare_env = S_perc[snare_mask].mean(axis=0)
snare_env = snare_env / (snare_env.max() + 1e-8)
peaks = librosa.util.peak_pick(snare_env, pre_max=4, post_max=4, pre_avg=6, post_avg=6, delta=0.14, wait=6)
snare_times = librosa.frames_to_time(peaks, sr=sr, hop_length=512)
snares = [
    {"time": round(float(t), 3), "strength": round(float(snare_env[p]), 3)}
    for p, t in zip(peaks, snare_times)
]

hop = max(1, int(round(sr / FPS)))
S_full = np.abs(librosa.stft(y, n_fft=2048, hop_length=hop))
S_harm = np.abs(librosa.stft(y_harm, n_fft=2048, hop_length=hop))

def band_curve(S, lo, hi):
    m = (freqs >= lo) & (freqs <= hi)
    v = S[m].mean(axis=0)
    p97 = np.percentile(v, 97) + 1e-8
    v = np.clip(v / p97, 0.0, 1.0)
    x_old = np.linspace(0, 1, len(v))
    x_new = np.linspace(0, 1, total_frames)
    return [round(float(x), 3) for x in np.interp(x_new, x_old, v)]

data = {
    "fps": FPS,
    "durationSec": round(duration, 3),
    "totalFrames": total_frames,
    "bpm": round(bpm, 2),
    "beats": beats,
    "snares": snares,
    "subBass30Hz": band_curve(S_full, 25, 130),
    "vocalBand30Hz": band_curve(S_harm, 280, 3200),
    "kick30Hz": band_curve(S_perc, 40, 160),
}

OUT_PATH.write_text(json.dumps(data))
print(f"✓ Analyzed {AUDIO_PATH.name}: {duration:.2f}s ({total_frames} frames @ {FPS}fps) | BPM: {bpm:.1f} | Beats: {len(beats)} | Snares: {len(snares)}")

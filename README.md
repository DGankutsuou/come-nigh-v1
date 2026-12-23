# Come Nigh

A melancholic 1980s haunted VHS camcorder music video built with Remotion for the darkwave track *Come Nigh*.  
Every skull jaw movement, slow crimson eye glow, lyric fade, and analog VHS tracking glitch is 100% deterministic from the analyzed audio map and timed Middle English lyrics.

## File Structure

```text
~/come_nigh_v/
├── public/
│   ├── assets/                 # 4 pixel-locked skull frames (closed, whisper, open, wide)
│   ├── audio/
│   │   └── come_nigh.mp3       # Master darkwave audio track
│   └── data/
│       ├── audio_map.json      # Pre-analyzed beats, snares, kick, sub-bass & vocal bands (30fps)
│       └── lyrics.lrc          # Timed Middle English lyrics + blank clear lines for gaps
├── scripts/
│   ├── analyze_audio.py        # Extracts beats, snares & frequency curves into audio_map.json
│   └── align_lyrics.py         # Runs Whisper forced alignment to generate lyrics.lrc
├── src/
│   ├── data/
│   │   └── loadTimeline.ts     # Loads audio/lyrics, jaw overrides, scary solo & slow eye gating
│   ├── components/
│   │   ├── SingingSkull.tsx    # 4-frame jaw crossfade, slow crimson eyes & scary solo zoom/abyss
│   │   ├── MelancholicLyrics.tsx # Monochrome ash-ivory serif lyrics with subtle tape wobble
│   │   ├── VhsCamcorderHud.tsx # 1986 camcorder PLAY/REC, SP, live MM:SS:FF timecode & date
│   │   └── VhsGlitchEngine.tsx # Beat-synced tracking tears, RGB edge bleed, grain & CRT vignette
│   ├── ComeNighVideo.tsx       # Main composition wiring audio and all VHS visual layers
│   ├── Root.tsx                # Registers the Remotion composition (`ComeNigh`, 1280x720 @ 30fps)
│   └── index.ts                # Remotion entry point
├── Makefile                    # Shortcut commands for setup, preview, stills & rendering
├── package.json                # Node dependencies and npm scripts
└── tsconfig.json               # TypeScript compiler configuration
```

## Usage (`make` commands)

| Command | When to use it |
| --- | --- |
| `make help` | Show all available commands (default target). |
| `make setup` | First-time setup: install npm packages and create `.venv` with `librosa`, `numpy`, and `stable-ts`. |
| `make analyze` | Rebuild `public/data/audio_map.json` after replacing or editing `public/audio/come_nigh.mp3`. |
| `make align` | Regenerate `public/data/lyrics.lrc` from the audio using Whisper forced alignment. |
| `make dev` | Open Remotion Studio in the browser to scrub and preview frames live. |
| `make lint` | Type-check all TypeScript files (`tsc --noEmit`). |
| `make still` | Render a single verification frame to `out/check.png` (default `FRAME=1560`; pass e.g. `make still FRAME=4050`). |
| `make render` | Render the full video to `out/come_nigh.mp4` (`H.264`, CRF 18). |
| `make render-1440p` | Render `out/come_nigh.mp4` and upscale via FFmpeg to `out/come_nigh_1440p.mp4` for YouTube's VP9 quality tier. |
| `make clean` | Delete generated renders and caches in `out/` and `.remotion/`. |

## Quick Editing Guide

- **Lyric text & timings**: Edit `public/data/lyrics.lrc`. Each `[MM:SS.xx]line` shows text and wakes the slow crimson eyes; an empty `[MM:SS.xx]` line clears the lyrics and turns the eyes off during instrumental breaks. You can use the live `MM:SS:FF` camcorder timecode in Remotion Studio (`make dev`) to dial in exact timestamps.
- **Custom mouth windows & scary solo timestamps**: Edit the constants near the top of `src/data/loadTimeline.ts`:
  - `JAW_WIN_A_START_SEC` / `JAW_WIN_A_END_SEC` — restrained non-lyric singing window (`01:41.15`–`01:43.15`).
  - `JAW_WIN_B_START_SEC` / `JAW_WIN_B_END_SEC` — sustained tiny parted mouth window (`03:18.27`–`03:30.15`).
  - `SOLO_START_SEC` / `SOLO_END_SEC` — dark creeping scary solo period (`02:05.00`–`02:21.00`).

.DEFAULT_GOAL := help

COMP_ID := ComeNigh
FRAME ?= 1560
VENV_PY := .venv/bin/python

.PHONY: help setup analyze align dev lint still render render-1440p clean

help:
	@echo "Come Nigh — Remotion VHS Music Video Commands:"
	@echo ""
	@echo "  make setup          Install npm packages and create .venv (librosa, numpy, stable-ts)"
	@echo "  make analyze        Rebuild public/data/audio_map.json from public/audio/come_nigh.mp3"
	@echo "  make align          Regenerate public/data/lyrics.lrc using Whisper forced alignment"
	@echo "  make dev            Launch Remotion Studio for live preview"
	@echo "  make lint           Run TypeScript type checking (tsc --noEmit)"
	@echo "  make still          Render single check frame to out/check.png (FRAME=$(FRAME))"
	@echo "  make render         Render 720p H.264 MP4 to out/come_nigh.mp4 (CRF 18)"
	@echo "  make render-1440p   Render & upscale to 1440p MP4 at out/come_nigh_1440p.mp4 (YouTube VP9)"
	@echo "  make clean          Remove generated files in out/ and .remotion/"

setup:
	npm install
	@if [ ! -x "$(VENV_PY)" ]; then \
		python3 -m venv .venv; \
	fi
	@if ! $(VENV_PY) -c "import librosa, numpy, stable_whisper" 2>/dev/null; then \
		$(VENV_PY) -m pip install --upgrade pip && \
		$(VENV_PY) -m pip install librosa numpy stable-ts; \
	else \
		echo "Python .venv already has librosa, numpy, and stable-ts."; \
	fi

analyze:
	$(VENV_PY) scripts/analyze_audio.py

align:
	$(VENV_PY) scripts/align_lyrics.py

dev:
	npm run dev

lint:
	npm run lint

still:
	mkdir -p out
	npx remotion still $(COMP_ID) out/check.png --frame=$(FRAME)

render:
	mkdir -p out
	npx remotion render $(COMP_ID) out/come_nigh.mp4 --codec=h264 --crf=18

render-1440p: render
	ffmpeg -y -i out/come_nigh.mp4 -vf "scale=2560:1440:flags=lanczos" -c:v libx264 -crf 16 -preset slow -pix_fmt yuv420p -c:a copy out/come_nigh_1440p.mp4

clean:
	rm -rf out .remotion

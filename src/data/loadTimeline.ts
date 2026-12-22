import { getStaticFiles, staticFile } from 'remotion';

export interface SnareEvent {
  time: number;
  strength: number;
}

export interface AudioMapData {
  fps: number;
  durationSec: number;
  totalFrames: number;
  bpm: number;
  beats: number[];
  snares: SnareEvent[];
  subBass30Hz: number[];
  vocalBand30Hz: number[];
  kick30Hz: number[];
}

export interface LyricCue {
  startSec: number;
  endSec: number;
  startFrame: number;
  endFrame: number;
  text: string;
}

export interface SkullAssetPaths {
  closed: string;
  whisper: string;
  open: string;
  wide: string;
}

export interface TimelineData {
  audioMap: AudioMapData;
  fps: number;
  durationSec: number;
  totalFrames: number;
  bpm: number;
  cues: LyricCue[];
  skullAssets: SkullAssetPaths;
  /** Per-frame precomputed signals (length = totalFrames) */
  lyricDuck: number[];
  lyricNeonEnvelope: number[];
  snareImpulse: number[];
  snareAnchorFrame: number[];
  beatImpulse: number[];
  eyeGate: number[];
  eyeIntensity: number[];
  scarySoloFactor: number[];
  scarySoloProgress: number[];
  jawLevel: number[];
  kickEnergy: number[];
}

export interface FrameTimelineState {
  frame: number;
  timeSec: number;
  activeLyric: string;
  lyricProgress: number;
  lyricEnvelope: number;
  lyricDuck: number;
  lyricNeonEnvelope: number;
  snareImpulse: number;
  snareAnchorFrame: number;
  beatImpulse: number;
  eyeGate: number;
  eyeIntensity: number;
  scarySoloFactor: number;
  scarySoloProgress: number;
  jawLevel: number;
  kickEnergy: number;
}

const LYRIC_FADE_FRAMES = 12;
const LYRIC_DUCK_RAMP_FRAMES = 15;
const LYRIC_SLOW_FADE_IN_FRAMES = 22;
const LYRIC_SLOW_FADE_OUT_FRAMES = 26;
const VOCAL_SLOW_RADIUS = 30; // 61-frame (~2s) moving average for silky slow breathing
const TAPE_END_SEC = 2.5;

// Custom non-lyric jaw override Window A: [01:41.15] -> [01:43.15] (restrained singing, capped 0.22..0.52)
const JAW_WIN_A_START_SEC = 1 * 60 + 41.15;
const JAW_WIN_A_END_SEC = 1 * 60 + 43.15;
const JAW_WIN_A_FADE_IN_FRAMES = 6;
const JAW_WIN_A_FADE_OUT_FRAMES = 8;
const EYE_WIN_A_FADE_IN_FRAMES = 20;
const EYE_WIN_A_FADE_OUT_FRAMES = 24;

// Custom non-lyric jaw override Window B: [03:18.27] -> [03:30.15] (sustained tiny parted whisper ~0.28..0.32)
const JAW_WIN_B_START_SEC = 3 * 60 + 18.27;
const JAW_WIN_B_END_SEC = 3 * 60 + 30.15;
const JAW_WIN_B_RAMP_FRAMES = 12;
const EYE_WIN_B_FADE_IN_FRAMES = 26;
const EYE_WIN_B_FADE_OUT_FRAMES = 32;

// Special Scary Solo Period: [02:05.00] -> [02:21.00]
const SOLO_START_SEC = 2 * 60 + 5.0;
const SOLO_END_SEC = 2 * 60 + 21.0;
const SOLO_FADE_IN_FRAMES = 30;
const SOLO_FADE_OUT_FRAMES = 24;

const SKULL_BASES = {
  closed: 'skull_0_closed',
  whisper: 'skull_1_whisper',
  open: 'skull_2_open',
  wide: 'skull_3_wide',
} as const;

const SUPPORTED_EXTENSIONS = ['png', 'jpg', 'jpeg'] as const;

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export const lerp = (a: number, b: number, t: number): number =>
  a + (b - a) * clamp(t, 0, 1);

export const smoothstep = (edge0: number, edge1: number, x: number): number => {
  if (edge1 <= edge0) {
    return x >= edge1 ? 1 : 0;
  }
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * Silky sine-eased 0..1 curve for lingering ember wakes and fades.
 */
export const sineEase = (edge0: number, edge1: number, x: number): number => {
  if (edge1 <= edge0) {
    return x >= edge1 ? 1 : 0;
  }
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return 0.5 - 0.5 * Math.cos(Math.PI * t);
};

/**
 * Parse LRC text containing `[MM:SS.xx]lyric` entries and blank `[MM:SS.xx]`
 * clear lines for instrumental breaks.
 */
export function parseLyricsLrc(
  lrcText: string,
  fps: number,
  durationSec: number,
  totalFrames: number,
): LyricCue[] {
  const lineRegex = /^\s*\[(\d+):(\d+(?:\.\d+)?)\]\s*(.*)$/;
  const rawEntries: Array<{ timeSec: number; text: string }> = [];

  for (const rawLine of lrcText.split(/\r?\n/)) {
    const match = rawLine.match(lineRegex);
    if (!match) {
      continue;
    }
    const minutes = Number(match[1]);
    const seconds = Number(match[2]);
    const text = match[3].trim();
    if (!Number.isFinite(minutes) || !Number.isFinite(seconds)) {
      continue;
    }
    rawEntries.push({
      timeSec: minutes * 60 + seconds,
      text,
    });
  }

  rawEntries.sort((a, b) => a.timeSec - b.timeSec);

  const cues: LyricCue[] = [];
  for (let i = 0; i < rawEntries.length; i++) {
    const entry = rawEntries[i];
    if (!entry.text) {
      continue;
    }
    const startSec = entry.timeSec;
    const nextSec = i + 1 < rawEntries.length ? rawEntries[i + 1].timeSec : durationSec;
    const endSec = Math.max(startSec, Math.min(nextSec, durationSec));
    const startFrame = Math.round(startSec * fps);
    const endFrame = Math.min(totalFrames, Math.round(endSec * fps));

    if (startFrame >= totalFrames || endFrame <= startFrame) {
      continue;
    }

    cues.push({
      startSec,
      endSec,
      startFrame,
      endFrame,
      text: entry.text,
    });
  }

  return cues;
}

/**
 * Resolve the exact `.png`, `.jpg`, or `.jpeg` path in `public/assets/`
 * for each of the 4 skull frames automatically.
 */
export async function resolveSkullAssets(): Promise<SkullAssetPaths> {
  let staticFiles: ReturnType<typeof getStaticFiles> = [];
  try {
    staticFiles = getStaticFiles() ?? [];
  } catch {
    staticFiles = [];
  }

  const resolveOne = async (baseName: string): Promise<string> => {
    const targetPrefix = `assets/${baseName}.`.toLowerCase();
    for (const ext of SUPPORTED_EXTENSIONS) {
      const target = `${targetPrefix}${ext}`;
      const found = staticFiles.find((f) => f.name.toLowerCase() === target);
      if (found) {
        return found.src;
      }
    }

    // Fallback probe when getStaticFiles() is unavailable (e.g. player/test context)
    if (typeof fetch === 'function') {
      for (const ext of SUPPORTED_EXTENSIONS) {
        const candidate = staticFile(`assets/${baseName}.${ext}`);
        try {
          const res = await fetch(candidate, { method: 'HEAD' });
          if (res.ok) {
            return candidate;
          }
        } catch {
          // Try next supported extension
        }
      }
    }

    return staticFile(`assets/${baseName}.png`);
  };

  const [closed, whisper, open, wide] = await Promise.all([
    resolveOne(SKULL_BASES.closed),
    resolveOne(SKULL_BASES.whisper),
    resolveOne(SKULL_BASES.open),
    resolveOne(SKULL_BASES.wide),
  ]);

  return { closed, whisper, open, wide };
}

/**
 * Precompute all deterministic per-frame audio, lyric, jaw-override, somber-neon,
 * scary-solo, and strictly-gated slow-motion eye curves once.
 */
export function buildTimeline(
  audioMap: AudioMapData,
  lrcText: string,
  skullAssets: SkullAssetPaths,
): TimelineData {
  const fps = audioMap.fps || 30;
  const totalFrames = audioMap.totalFrames;
  const durationSec = audioMap.durationSec;
  const cues = parseLyricsLrc(lrcText, fps, durationSec, totalFrames);

  const voc = audioMap.vocalBand30Hz;
  const kick = audioMap.kick30Hz;

  // 1. Merge contiguous non-empty lyric cues into singing spans for glitch ducking
  const singingSpans: Array<{ start: number; end: number }> = [];
  for (const cue of cues) {
    const prev = singingSpans[singingSpans.length - 1];
    if (prev && cue.startFrame <= prev.end + 2) {
      prev.end = Math.max(prev.end, cue.endFrame);
    } else {
      singingSpans.push({ start: cue.startFrame, end: cue.endFrame });
    }
  }

  const lyricDuck = new Array<number>(totalFrames).fill(0);
  for (const span of singingSpans) {
    const spanLen = Math.max(1, span.end - span.start);
    const ramp = Math.min(LYRIC_DUCK_RAMP_FRAMES, Math.max(1, Math.floor(spanLen / 2)));
    for (let f = span.start; f < span.end && f < totalFrames; f++) {
      const fromStart = f - span.start;
      const toEnd = span.end - 1 - f;
      lyricDuck[f] = Math.min(smoothstep(0, ramp, fromStart), smoothstep(0, ramp, toEnd));
    }
  }

  // Slow silky envelope strictly gated to actual lyric cues (drives both lyric neon and lyric eye gate)
  const lyricSlowEnv = new Array<number>(totalFrames).fill(0);
  for (const cue of cues) {
    const spanLen = Math.max(1, cue.endFrame - cue.startFrame);
    const fadeIn = Math.min(LYRIC_SLOW_FADE_IN_FRAMES, Math.max(1, Math.floor(spanLen / 2)));
    const fadeOut = Math.min(
      LYRIC_SLOW_FADE_OUT_FRAMES,
      Math.max(1, spanLen - fadeIn),
    );
    for (let f = cue.startFrame; f < cue.endFrame && f < totalFrames; f++) {
      const enter = sineEase(0, fadeIn, f - cue.startFrame);
      const exit = sineEase(0, fadeOut, cue.endFrame - 1 - f);
      const env = Math.min(enter, exit);
      if (env > lyricSlowEnv[f]) {
        lyricSlowEnv[f] = env;
      }
    }
  }

  // 2. Snare impulse (drives VHS horizontal tears & chroma split — NEVER drives eye blinking)
  const snareImpulse = new Array<number>(totalFrames).fill(0);
  const snareAnchorFrame = new Array<number>(totalFrames).fill(-1);
  const snareDecayFrames = 3.2;
  const snareHorizon = 18;

  for (const snare of audioMap.snares) {
    const hitFrame = Math.round(snare.time * fps);
    const strength = clamp(snare.strength, 0, 1);
    const endFrame = Math.min(totalFrames - 1, hitFrame + snareHorizon);
    for (let f = Math.max(0, hitFrame); f <= endFrame; f++) {
      const dt = f - hitFrame;
      const val = strength * Math.exp(-dt / snareDecayFrames);
      if (val > snareImpulse[f]) {
        snareImpulse[f] = val;
        snareAnchorFrame[f] = hitFrame;
      }
    }
  }

  // 3. Beat impulse (subtle VHS ambient hum) & Kick energy (skull micro-thump — NEVER drives eye blinking)
  const beatImpulse = new Array<number>(totalFrames).fill(0);
  const beatDecayFrames = 4.6;
  const beatHorizon = 20;

  for (const beatSec of audioMap.beats) {
    const hitFrame = Math.round(beatSec * fps);
    const endFrame = Math.min(totalFrames - 1, hitFrame + beatHorizon);
    for (let f = Math.max(0, hitFrame); f <= endFrame; f++) {
      const dt = f - hitFrame;
      const val = Math.exp(-dt / beatDecayFrames);
      if (val > beatImpulse[f]) {
        beatImpulse[f] = val;
      }
    }
  }

  const kickEnergy = new Array<number>(totalFrames).fill(0);
  for (let f = 0; f < totalFrames; f++) {
    const kPrev = kick[Math.max(0, f - 1)] ?? 0;
    const kCurr = kick[f] ?? 0;
    const kNext = kick[Math.min(totalFrames - 1, f + 1)] ?? 0;
    kickEnergy[f] = clamp(kCurr * 0.65 + Math.max(kPrev, kNext) * 0.35, 0, 1);
  }

  // 4. Ultra-slow 60-frame moving average of vocalBand30Hz (zero fast blinking!)
  const vocalSlow60 = new Array<number>(totalFrames).fill(0);
  let runningSum = 0;
  let runningCount = 0;
  for (let j = 0; j <= Math.min(totalFrames - 1, VOCAL_SLOW_RADIUS); j++) {
    runningSum += voc[j] ?? 0;
    runningCount++;
  }
  for (let f = 0; f < totalFrames; f++) {
    vocalSlow60[f] = runningCount > 0 ? runningSum / runningCount : 0;
    const addIdx = f + VOCAL_SLOW_RADIUS + 1;
    if (addIdx < totalFrames) {
      runningSum += voc[addIdx] ?? 0;
      runningCount++;
    }
    const remIdx = f - VOCAL_SLOW_RADIUS;
    if (remIdx >= 0) {
      runningSum -= voc[remIdx] ?? 0;
      runningCount--;
    }
  }

  // 5. Special Scary Solo Period: [02:05.00] -> [02:21.00]
  // Smooth 30f ramp-in at 02:05.00, hold 1.0, smooth 24f ramp-out ending at 02:21.00.
  const soloStartFrame = Math.round(SOLO_START_SEC * fps);
  const soloEndFrame = Math.round(SOLO_END_SEC * fps);
  const scarySoloFactor = new Array<number>(totalFrames).fill(0);
  const scarySoloProgress = new Array<number>(totalFrames).fill(0);

  for (
    let f = Math.max(0, soloStartFrame);
    f <= Math.min(totalFrames - 1, soloEndFrame);
    f++
  ) {
    const enter = smoothstep(soloStartFrame, soloStartFrame + SOLO_FADE_IN_FRAMES, f);
    const exit = 1 - smoothstep(soloEndFrame - SOLO_FADE_OUT_FRAMES, soloEndFrame, f);
    scarySoloFactor[f] = clamp(Math.min(enter, exit), 0, 1);
    scarySoloProgress[f] = clamp(
      (f - soloStartFrame) / Math.max(1, soloEndFrame - soloStartFrame),
      0,
      1,
    );
  }

  // Strictly gate somber lyric neon ONLY to actual lyric cues (0 during instrumentals,
  // non-lyric mouth windows, and scary solo).
  const lyricNeonEnvelope = new Array<number>(totalFrames).fill(0);
  for (let f = 0; f < totalFrames; f++) {
    lyricNeonEnvelope[f] =
      scarySoloFactor[f] > 0.001 ? 0 : lyricSlowEnv[f];
  }

  // 6. Strict 4-Case Eye Gate & Ultra-Slow Motion Eye Intensity (ZERO fast blinking!)
  // Active ONLY on:
  //   (1) Active lyric lines
  //   (2) Custom soft-singing mouth window [01:41.15..01:43.15]
  //   (3) Custom tiny-parted mouth window [03:18.27..03:30.15]
  //   (4) Special scary solo period [02:05.00..02:21.00]
  // Everywhere else: eyeGate === 0 and eyeIntensity === 0 strictly!
  const winAStart = Math.round(JAW_WIN_A_START_SEC * fps);
  const winAEnd = Math.round(JAW_WIN_A_END_SEC * fps);
  const winBStart = Math.round(JAW_WIN_B_START_SEC * fps);
  const winBEnd = Math.round(JAW_WIN_B_END_SEC * fps);

  const eyeGate = new Array<number>(totalFrames).fill(0);
  const eyeIntensity = new Array<number>(totalFrames).fill(0);
  const tapeEndFrames = Math.round(TAPE_END_SEC * fps);
  const tapeEndStart = totalFrames - tapeEndFrames;

  for (let f = 0; f < totalFrames; f++) {
    const timeSec = f / fps;
    const slowVocal = vocalSlow60[f];
    // Ultra-slow ~3.2-second sine breath wave + 60-frame vocal average (strictly <= ±10% variation)
    const slowSine = Math.sin(timeSec * ((2 * Math.PI) / 3.2));
    const slowBreathMod = clamp(
      1.0 + 0.06 * (slowVocal * 2 - 1) + 0.04 * slowSine,
      0.9,
      1.1,
    );

    // Case 1: Active lyric lines (smooth ember glow 0.55 -> 0.85)
    const lyricEnv = lyricSlowEnv[f];
    const lyricEye =
      lyricEnv > 0
        ? clamp(lerp(0.62, 0.8, slowVocal) * slowBreathMod, 0.55, 0.85) * lyricEnv
        : 0;

    // Case 2: Soft-singing window [01:41.15..01:43.15] (gentle slow swell peaking ~0.55)
    let winAEnv = 0;
    let winAEye = 0;
    if (f >= winAStart && f <= winAEnd) {
      const enter = sineEase(winAStart, winAStart + EYE_WIN_A_FADE_IN_FRAMES, f);
      const exit = 1 - sineEase(winAEnd - EYE_WIN_A_FADE_OUT_FRAMES, winAEnd, f);
      winAEnv = Math.min(enter, exit);
      winAEye = clamp(0.55 * (0.95 + 0.05 * slowSine), 0.5, 0.56) * winAEnv;
    }

    // Case 3: Sustained tiny-parted mouth window [03:18.27..03:30.15] (ghostly slow rise ~0.42..0.58)
    let winBEnv = 0;
    let winBEye = 0;
    if (f >= winBStart && f <= winBEnd) {
      const enter = sineEase(winBStart, winBStart + EYE_WIN_B_FADE_IN_FRAMES, f);
      const exit = 1 - sineEase(winBEnd - EYE_WIN_B_FADE_OUT_FRAMES, winBEnd, f);
      winBEnv = Math.min(enter, exit);
      const ghostWave = Math.sin(((f - winBStart) / fps) * 0.72);
      const ghostTarget = clamp(
        0.5 + 0.055 * ghostWave + 0.025 * (slowVocal * 2 - 1),
        0.42,
        0.58,
      );
      winBEye = ghostTarget * winBEnv;
    }

    // Case 4: Special scary solo [02:05.00..02:21.00] (slow heavy unblinking dread swell 0.95 -> 1.58)
    const scaryFactor = scarySoloFactor[f];
    let scaryEye = 0;
    if (scaryFactor > 0) {
      const prog = scarySoloProgress[f];
      const dreadBuild = smoothstep(0.0, 0.82, prog);
      const slowDreadWave = 0.04 * Math.sin(prog * Math.PI * 3);
      const scaryTarget = clamp(
        lerp(0.95, 1.54, dreadBuild) + slowDreadWave,
        0.95,
        1.6,
      );
      scaryEye = scaryTarget * scaryFactor;
    }

    let gate = clamp(Math.max(lyricEnv, winAEnv, winBEnv, scaryFactor), 0, 1);
    let intensity = Math.max(lyricEye, winAEye, winBEye, scaryEye);

    // Final 2.5 seconds: smoothly extinguish before tape collapse
    if (f >= tapeEndStart) {
      const fadeProgress = (f - tapeEndStart) / Math.max(1, tapeEndFrames - 14);
      const endMult = 1 - smoothstep(0, 1, fadeProgress);
      gate *= endMult;
      intensity *= endMult;
    }

    eyeGate[f] = gate;
    eyeIntensity[f] = intensity;
  }

  // 7. Jaw Level: smoothed vocalBand30Hz gated by lyricDuck PLUS both intact custom mouth windows
  const jawKernel = [0.12, 0.23, 0.3, 0.23, 0.12];
  const smoothedVocal5 = new Array<number>(totalFrames).fill(0);
  for (let f = 0; f < totalFrames; f++) {
    let smoothed = 0;
    let totalW = 0;
    for (let k = -2; k <= 2; k++) {
      const idx = clamp(f + k, 0, totalFrames - 1);
      const w = jawKernel[k + 2];
      smoothed += (voc[idx] ?? 0) * w;
      totalW += w;
    }
    smoothedVocal5[f] = totalW > 0 ? smoothed / totalW : 0;
  }

  const jawLevel = new Array<number>(totalFrames).fill(0);
  for (let f = 0; f < totalFrames; f++) {
    const duck = lyricDuck[f];
    let level = 0;

    if (duck > 0) {
      const shapedVocal = Math.pow(clamp((smoothedVocal5[f] - 0.08) / 0.84, 0, 1), 0.92);
      level = clamp(shapedVocal * duck, 0, 1);
    }

    // Window A: [01:41.15] -> [01:43.15] restrained non-lyric singing (strictly capped 0.22..0.52)
    if (f >= winAStart && f <= winAEnd) {
      const enter = smoothstep(winAStart, winAStart + JAW_WIN_A_FADE_IN_FRAMES, f);
      const exit = 1 - smoothstep(winAEnd - JAW_WIN_A_FADE_OUT_FRAMES, winAEnd, f);
      const blend = Math.min(enter, exit);
      const normVocal = clamp((smoothedVocal5[f] - 0.3) / 0.65, 0, 1);
      const restrainedJaw = clamp(lerp(0.22, 0.52, normVocal), 0.22, 0.52) * blend;
      level = Math.max(level, restrainedJaw);
    }

    // Window B: [03:18.27] -> [03:30.15] sustained tiny parted whisper (~0.28..0.32 with ±0.015 ripple)
    if (f >= winBStart && f <= winBEnd) {
      const enter = smoothstep(winBStart, winBStart + JAW_WIN_B_RAMP_FRAMES, f);
      const exit = 1 - smoothstep(winBEnd - JAW_WIN_B_RAMP_FRAMES, winBEnd, f);
      const blend = Math.min(enter, exit);
      const ripple = 0.015 * Math.sin((f - winBStart) * 0.032);
      const heldWhisper = (0.3 + ripple) * blend;
      level = Math.max(level, heldWhisper);
    }

    jawLevel[f] = clamp(level, 0, 1);
  }

  return {
    audioMap,
    fps,
    durationSec,
    totalFrames,
    bpm: audioMap.bpm,
    cues,
    skullAssets,
    lyricDuck,
    lyricNeonEnvelope,
    snareImpulse,
    snareAnchorFrame,
    beatImpulse,
    eyeGate,
    eyeIntensity,
    scarySoloFactor,
    scarySoloProgress,
    jawLevel,
    kickEnergy,
  };
}

/**
 * Look up the active lyric line, normalized progress, and 12-frame fade envelope.
 */
export function getActiveLyricAtFrame(
  timeline: TimelineData,
  frame: number,
): { activeLyric: string; lyricProgress: number; lyricEnvelope: number } {
  const f = clamp(Math.floor(frame), 0, Math.max(0, timeline.totalFrames - 1));

  for (let i = 0; i < timeline.cues.length; i++) {
    const cue = timeline.cues[i];
    if (f < cue.startFrame) {
      break;
    }
    if (f >= cue.startFrame && f < cue.endFrame) {
      const span = Math.max(1, cue.endFrame - cue.startFrame);
      const local = f - cue.startFrame;
      const remaining = cue.endFrame - 1 - f;
      const fadeLen = Math.min(LYRIC_FADE_FRAMES, Math.max(1, Math.floor(span / 2)));
      const fadeIn = smoothstep(0, fadeLen, local);
      const fadeOut = smoothstep(0, fadeLen, remaining);
      return {
        activeLyric: cue.text,
        lyricProgress: clamp(local / Math.max(1, span - 1), 0, 1),
        lyricEnvelope: Math.min(fadeIn, fadeOut),
      };
    }
  }

  return {
    activeLyric: '',
    lyricProgress: 0,
    lyricEnvelope: 0,
  };
}

/**
 * Deterministic O(1) per-frame timeline snapshot for any component.
 */
export function getFrameTimelineState(
  timeline: TimelineData,
  frame: number,
): FrameTimelineState {
  const f = clamp(Math.floor(frame), 0, Math.max(0, timeline.totalFrames - 1));
  const { activeLyric, lyricProgress, lyricEnvelope } = getActiveLyricAtFrame(
    timeline,
    f,
  );

  return {
    frame: f,
    timeSec: f / timeline.fps,
    activeLyric,
    lyricProgress,
    lyricEnvelope,
    lyricDuck: timeline.lyricDuck[f] ?? 0,
    lyricNeonEnvelope: timeline.lyricNeonEnvelope[f] ?? 0,
    snareImpulse: timeline.snareImpulse[f] ?? 0,
    snareAnchorFrame: timeline.snareAnchorFrame[f] ?? -1,
    beatImpulse: timeline.beatImpulse[f] ?? 0,
    eyeGate: timeline.eyeGate[f] ?? 0,
    eyeIntensity: timeline.eyeIntensity[f] ?? 0,
    scarySoloFactor: timeline.scarySoloFactor[f] ?? 0,
    scarySoloProgress: timeline.scarySoloProgress[f] ?? 0,
    jawLevel: timeline.jawLevel[f] ?? 0,
    kickEnergy: timeline.kickEnergy[f] ?? 0,
  };
}

let cachedTimeline: TimelineData | null = null;
let pendingLoad: Promise<TimelineData> | null = null;

export function getCachedTimeline(): TimelineData | null {
  return cachedTimeline;
}

/**
 * Fetch and parse `public/data/audio_map.json`, `public/data/lyrics.lrc`,
 * and resolve `public/assets/skull_*` once, caching the deterministic timeline.
 */
export async function loadTimelineData(): Promise<TimelineData> {
  if (cachedTimeline) {
    return cachedTimeline;
  }
  if (pendingLoad) {
    return pendingLoad;
  }

  pendingLoad = (async () => {
    const [audioRes, lrcRes, skullAssets] = await Promise.all([
      fetch(staticFile('data/audio_map.json')),
      fetch(staticFile('data/lyrics.lrc')),
      resolveSkullAssets(),
    ]);

    if (!audioRes.ok) {
      throw new Error(`Failed to load public/data/audio_map.json (${audioRes.status})`);
    }
    if (!lrcRes.ok) {
      throw new Error(`Failed to load public/data/lyrics.lrc (${lrcRes.status})`);
    }

    const [audioMap, lrcText] = await Promise.all([
      audioRes.json() as Promise<AudioMapData>,
      lrcRes.text(),
    ]);

    const timeline = buildTimeline(audioMap, lrcText, skullAssets);
    cachedTimeline = timeline;
    return timeline;
  })();

  try {
    return await pendingLoad;
  } catch (err) {
    pendingLoad = null;
    throw err;
  }
}

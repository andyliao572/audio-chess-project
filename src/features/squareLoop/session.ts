import { Asset } from 'expo-asset';
import { File, Paths } from 'expo-file-system';

import { randomSquare, squareColor, type Square } from './chess';
import { colorClips, squareClips } from './clips';

// All clips are 22050 Hz / mono / 16-bit PCM. We render the whole drill into one
// continuous WAV of this format — spoken clips with the pauses baked in as
// silence (zero) samples — so it plays as a single uninterrupted stream. That's
// what lets it keep going with the screen off (like a podcast): the OS audio
// pipeline plays it through with no per-clip JS scheduling.
const SAMPLE_RATE = 22050;
const BYTES_PER_SAMPLE = 2; // mono, 16-bit
const BYTES_PER_MS = (SAMPLE_RATE * BYTES_PER_SAMPLE) / 1000;

// How much audio to render per Start. A single uninterrupted screen-off run
// lasts this long; it auto-continues while the app is foregrounded.
const TARGET_SESSION_MS = 3 * 60 * 60 * 1000; // 3 hours
// Hard cap on file size as a safety net (~3h10m at this format).
const MAX_DATA_BYTES = 512 * 1024 * 1024;

export type ScheduleEntry = { atMs: number; square: Square };
export type Session = { uri: string; schedule: ScheduleEntry[]; totalMs: number };

const SESSION_FILENAME = 'square-loop-session.wav';

// Whether a previously rendered session file is still on disk (so it can be
// replayed without re-rendering).
export function sessionFileExists(): boolean {
  try {
    return new File(Paths.cache, SESSION_FILENAME).exists;
  } catch {
    return false;
  }
}

// Cache of header-stripped PCM per clip module, populated once.
const pcmCache = new Map<number, Uint8Array>();

function pcmFromWav(wav: Uint8Array): Uint8Array {
  const dv = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  let off = 12;
  while (off + 8 <= wav.length) {
    const id = String.fromCharCode(wav[off], wav[off + 1], wav[off + 2], wav[off + 3]);
    const size = dv.getUint32(off + 4, true);
    if (id === 'data') return wav.subarray(off + 8, off + 8 + size);
    off += 8 + size + (size & 1);
  }
  return wav.subarray(44); // fallback: standard 44-byte header
}

async function loadPcm(moduleId: number): Promise<Uint8Array> {
  const cached = pcmCache.get(moduleId);
  if (cached) return cached;
  const asset = Asset.fromModule(moduleId);
  await asset.downloadAsync();
  const uri = asset.localUri ?? asset.uri;
  const pcm = pcmFromWav(new File(uri).bytesSync());
  pcmCache.set(moduleId, pcm);
  return pcm;
}

async function preloadClips(): Promise<void> {
  const modules = [...Object.values(squareClips), ...Object.values(colorClips)];
  await Promise.all(modules.map(loadPcm));
}

function buildWavHeader(dataSize: number): Uint8Array {
  const out = new Uint8Array(44);
  const dv = new DataView(out.buffer);
  let o = 0;
  const str = (s: string) => {
    for (let i = 0; i < s.length; i++) out[o++] = s.charCodeAt(i);
  };
  const u32 = (v: number) => {
    dv.setUint32(o, v, true);
    o += 4;
  };
  const u16 = (v: number) => {
    dv.setUint16(o, v, true);
    o += 2;
  };
  str('RIFF');
  u32(36 + dataSize);
  str('WAVE');
  str('fmt ');
  u32(16);
  u16(1); // PCM
  u16(1); // mono
  u32(SAMPLE_RATE);
  u32(SAMPLE_RATE * BYTES_PER_SAMPLE);
  u16(BYTES_PER_SAMPLE);
  u16(16);
  str('data');
  u32(dataSize);
  return out;
}

const yieldToUi = () => new Promise<void>((r) => setTimeout(r, 0));

// Builds one continuous-audio drill of ~TARGET_SESSION_MS and streams it to a
// cache file (never holding the whole ~hundreds-of-MB buffer in memory).
// Returns the file URI plus a schedule mapping playback time to square (used to
// drive the on-screen display while foregrounded). `onProgress` reports 0..1.
export async function renderSession(
  delayMs: number,
  onProgress?: (fraction: number) => void,
): Promise<Session> {
  await preloadClips();

  const silenceBytes =
    Math.max(1, Math.round((SAMPLE_RATE * delayMs) / 1000)) * BYTES_PER_SAMPLE;
  const silence = new Uint8Array(silenceBytes); // zero-filled == silence, reused
  const targetBytes = Math.min(MAX_DATA_BYTES, Math.round(BYTES_PER_MS * TARGET_SESSION_MS));

  // Pass 1: pick the sequence, compute the schedule and exact data size (no big
  // allocation — we only reference the cached clip PCM).
  type Step = { squarePcm: Uint8Array; colorPcm: Uint8Array };
  const steps: Step[] = [];
  const schedule: ScheduleEntry[] = [];
  let cursor = 0;
  let prev: Square | undefined;

  while (cursor < targetBytes) {
    const sq = randomSquare(prev);
    prev = sq;
    const squarePcm = pcmCache.get(squareClips[sq])!;
    const colorPcm = pcmCache.get(colorClips[squareColor(sq)])!;
    const stepBytes = squarePcm.length + silenceBytes + colorPcm.length + silenceBytes;
    if (cursor + stepBytes > MAX_DATA_BYTES) break;

    schedule.push({ atMs: Math.round(cursor / BYTES_PER_MS), square: sq });
    steps.push({ squarePcm, colorPcm });
    cursor += stepBytes;
  }
  const dataSize = cursor;

  // Pass 2: stream header + clips to disk, with the gaps written as silence.
  const file = new File(Paths.cache, SESSION_FILENAME);
  try {
    if (file.exists) file.delete();
  } catch {
    // ignore
  }
  file.create();
  const handle = file.open();
  try {
    handle.writeBytes(buildWavHeader(dataSize));
    for (let i = 0; i < steps.length; i++) {
      handle.writeBytes(steps[i].squarePcm);
      handle.writeBytes(silence);
      handle.writeBytes(steps[i].colorPcm);
      handle.writeBytes(silence);
      if ((i & 63) === 0) {
        onProgress?.(steps.length ? i / steps.length : 1);
        await yieldToUi(); // keep the UI responsive during the long write
      }
    }
  } finally {
    handle.close();
  }
  onProgress?.(1);

  return { uri: file.uri, schedule, totalMs: Math.round(dataSize / BYTES_PER_MS) };
}

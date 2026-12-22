import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import ffmpegStatic from 'ffmpeg-static';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/errors.js';

const activeFfmpegProcs = new Set();
let detectedEncoder = null;

process.once('exit', () => {
  for (const proc of activeFfmpegProcs) {
    try {
      proc.kill('SIGKILL');
    } catch {
      // Ignore already-exited child process.
    }
  }
});

function resolveFfmpegBin() {
  return env.ffmpegPath || ffmpegStatic || 'ffmpeg';
}

function killProcessTree(proc) {
  if (!proc || proc.killed || proc.exitCode !== null) return;
  try {
    proc.kill('SIGTERM');
  } catch {
    // Ignore kill race.
  }
  const timer = setTimeout(() => {
    if (proc.exitCode === null) {
      try {
        proc.kill('SIGKILL');
      } catch {
        // Ignore kill race.
      }
    }
  }, 600);
  timer.unref?.();
}

/**
 * Probes which hardware H.264 encoder works on this host (NVENC -> Intel QuickSync -> AMF),
 * falling back cleanly to software `libx264` when no GPU encoder is available.
 * Result is cached once per process lifetime.
 * @returns {string}
 */
export function detectBestH264Encoder() {
  if (detectedEncoder) return detectedEncoder;
  const bin = resolveFfmpegBin();

  for (const candidate of ['h264_nvenc', 'h264_qsv', 'h264_amf']) {
    try {
      const probe = spawnSync(
        bin,
        [
          '-hide_banner',
          '-loglevel',
          'error',
          '-f',
          'lavfi',
          '-i',
          'testsrc=duration=0.2:size=640x360:rate=15',
          '-c:v',
          candidate,
          '-f',
          'null',
          '-',
        ],
        { encoding: 'utf8', timeout: 6000 }
      );
      if (probe.status === 0) {
        detectedEncoder = candidate;
        return candidate;
      }
    } catch {
      // Continue trying next candidate.
    }
  }

  detectedEncoder = 'libx264';
  return detectedEncoder;
}

/**
 * Probes duration (seconds) and whether an audio track exists using `ffmpeg -i`.
 * Avoids requiring a separate ffprobe binary.
 * @param {string} inputPath
 * @param {AbortSignal} [signal]
 * @returns {Promise<{ durationSec: number, hasAudio: boolean }>}
 */
export function probeVideoInfo(inputPath, signal = null) {
  if (signal?.aborted) {
    return Promise.reject(new AppError(409, 'UPLOAD_CANCELLED', 'Video processing was cancelled.'));
  }

  return new Promise((resolve, reject) => {
    const bin = resolveFfmpegBin();
    let stderr = '';
    const proc = spawn(bin, ['-hide_banner', '-i', inputPath], {
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    activeFfmpegProcs.add(proc);

    const onAbort = () => {
      killProcessTree(proc);
      reject(new AppError(409, 'UPLOAD_CANCELLED', 'Video processing was cancelled.'));
    };
    if (signal) signal.addEventListener('abort', onAbort, { once: true });

    const cleanup = () => {
      activeFfmpegProcs.delete(proc);
      if (signal) signal.removeEventListener('abort', onAbort);
    };

    proc.stderr.on('data', (chunk) => {
      if (stderr.length < 24000) stderr += chunk.toString('utf8');
    });
    proc.on('error', () => {
      cleanup();
      resolve({ durationSec: 0, hasAudio: true });
    });
    proc.on('close', () => {
      cleanup();
      if (signal?.aborted) return;
      const durMatch = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/i);
      let durationSec = 0;
      if (durMatch) {
        durationSec =
          Number(durMatch[1]) * 3600 +
          Number(durMatch[2]) * 60 +
          Math.round(Number(durMatch[3]));
      }
      const hasAudio = /Stream\s+#\d+:\d+.*Audio:/i.test(stderr);
      resolve({ durationSec, hasAudio });
    });
  });
}

/**
 * Computes H.264/AAC encoding parameters tuned for speed + readability on screen/chart
 * recordings while capping average bitrate so long files stay near or below `targetMaxBytes`.
 */
function buildEncodeArgs({ inputPath, outputPath, durationSec, hasAudio, targetMaxBytes, encoder }) {
  const audioKbps = hasAudio ? 64 : 0;
  let maxVideoKbps = 1200;

  if (durationSec > 0 && targetMaxBytes > 0) {
    const totalBudgetKbps = Math.floor(((targetMaxBytes * 8) / durationSec) / 1000);
    // Reserve ~16 kbps for MP4 container overhead
    maxVideoKbps = Math.max(160, Math.min(1800, totalBudgetKbps - audioKbps - 16));
  }

  const targetVideoKbps = Math.max(140, Math.round(maxVideoKbps * 0.85));
  const crf = durationSec > 2400 ? 30 : durationSec > 900 ? 28 : 27;
  const maxHeight = maxVideoKbps < 260 ? 576 : 720;
  const maxWidth = maxVideoKbps < 260 ? 1024 : 1280;
  const pixFmtFilter = encoder === 'h264_qsv' ? ',format=nv12' : '';

  const args = [
    '-y',
    '-hide_banner',
    '-i',
    inputPath,
    '-vf',
    `scale='min(${maxWidth},iw)':'min(${maxHeight},ih)':force_original_aspect_ratio=decrease:flags=fast_bilinear,scale=trunc(iw/2)*2:trunc(ih/2)*2${pixFmtFilter}`,
  ];

  if (encoder === 'h264_qsv') {
    args.push(
      '-c:v',
      'h264_qsv',
      '-preset',
      'veryfast',
      '-b:v',
      `${targetVideoKbps}k`,
      '-maxrate',
      `${maxVideoKbps}k`,
      '-bufsize',
      `${maxVideoKbps * 2}k`
    );
  } else if (encoder === 'h264_nvenc') {
    args.push(
      '-c:v',
      'h264_nvenc',
      '-preset',
      'p2',
      '-rc',
      'vbr',
      '-cq',
      String(crf),
      '-b:v',
      '0',
      '-maxrate',
      `${maxVideoKbps}k`,
      '-bufsize',
      `${maxVideoKbps * 2}k`,
      '-pix_fmt',
      'yuv420p'
    );
  } else if (encoder === 'h264_amf') {
    args.push(
      '-c:v',
      'h264_amf',
      '-quality',
      'speed',
      '-rc',
      'vbr_latency',
      '-b:v',
      `${targetVideoKbps}k`,
      '-maxrate',
      `${maxVideoKbps}k`,
      '-bufsize',
      `${maxVideoKbps * 2}k`,
      '-pix_fmt',
      'yuv420p'
    );
  } else {
    args.push(
      '-c:v',
      'libx264',
      '-preset',
      'superfast',
      '-threads',
      '0',
      '-crf',
      String(crf),
      '-maxrate',
      `${maxVideoKbps}k`,
      '-bufsize',
      `${maxVideoKbps * 2}k`,
      '-pix_fmt',
      'yuv420p'
    );
  }

  args.push('-r', durationSec > 1800 ? '24' : '30');

  if (hasAudio) {
    args.push('-c:a', 'aac', '-b:a', `${audioKbps}k`, '-ac', '2', '-ar', '44100');
  } else {
    args.push('-an');
  }

  args.push('-movflags', '+faststart', '-progress', 'pipe:1', '-nostats', outputPath);
  return { args, maxVideoKbps, crf };
}

function runFfmpegEncode({ args, durationSec, encoder, onProgress, onMeta, signal }) {
  return new Promise((resolve, reject) => {
    const bin = resolveFfmpegBin();
    const startedAt = Date.now();
    let stderr = '';
    let settled = false;
    const proc = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    activeFfmpegProcs.add(proc);

    const onAbort = () => {
      killProcessTree(proc);
      if (!settled) {
        settled = true;
        reject(new AppError(409, 'UPLOAD_CANCELLED', 'Video processing was cancelled.'));
      }
    };
    if (signal) signal.addEventListener('abort', onAbort, { once: true });

    const cleanup = () => {
      activeFfmpegProcs.delete(proc);
      if (signal) signal.removeEventListener('abort', onAbort);
    };

    proc.stdout.on('data', (chunk) => {
      if (signal?.aborted || durationSec <= 0) return;
      const text = chunk.toString('utf8');
      const matchUs = text.match(/out_time_us=(\d+)/);
      const matchMs = !matchUs ? text.match(/out_time_ms=(\d+)/) : null;
      const rawUs = matchUs ? Number(matchUs[1]) : matchMs ? Number(matchMs[1]) : 0;
      if (rawUs > 0) {
        const mediaElapsedSec = rawUs / 1_000_000;
        const pct = Math.max(1, Math.min(99, Math.round((mediaElapsedSec / durationSec) * 100)));
        const wallElapsedSec = Math.max(0.25, (Date.now() - startedAt) / 1000);
        const speedX = Number((mediaElapsedSec / wallElapsedSec).toFixed(2));
        const remainingMediaSec = Math.max(0, durationSec - mediaElapsedSec);
        const etaSec =
          speedX > 0.05 && wallElapsedSec >= 1.5 ? Math.round(remainingMediaSec / speedX) : null;

        if (typeof onProgress === 'function') onProgress(pct);
        if (typeof onMeta === 'function') onMeta({ pct, etaSec, speedX, encoder });
      }
    });

    proc.stderr.on('data', (chunk) => {
      if (stderr.length < 16000) stderr += chunk.toString('utf8');
    });

    proc.on('error', (err) => {
      cleanup();
      if (!settled) {
        settled = true;
        reject(new AppError(500, 'FFMPEG_ERROR', `Failed to start ffmpeg: ${err.message}`));
      }
    });

    proc.on('close', (code) => {
      cleanup();
      if (settled) return;
      settled = true;
      if (signal?.aborted) {
        reject(new AppError(409, 'UPLOAD_CANCELLED', 'Video processing was cancelled.'));
      } else if (code === 0) {
        resolve();
      } else {
        const tail = stderr.trim().split('\n').slice(-4).join(' ');
        reject(
          new AppError(
            500,
            'VIDEO_COMPRESSION_FAILED',
            `Video compression failed (${encoder}, exit ${code}): ${tail || 'unknown ffmpeg error'}`
          )
        );
      }
    });
  });
}

/**
 * Compresses an uploaded video file on local disk into an optimized faststart MP4
 * before uploading to Backblaze B2, keeping only the smaller file if already tiny.
 * Uses hardware H.264 acceleration when available and falls back automatically to `libx264`.
 * @param {{ inputPath: string, outputPath: string, targetMaxBytes?: number, onProgress?: (pct: number) => void, onMeta?: (meta: { pct: number, etaSec: number|null, speedX: number, encoder: string }) => void, signal?: AbortSignal }} params
 */
export async function compressVideoFile({
  inputPath,
  outputPath,
  targetMaxBytes = Math.max(10, env.videoTargetMaxMb) * 1024 * 1024,
  onProgress = null,
  onMeta = null,
  signal = null,
}) {
  if (signal?.aborted) {
    throw new AppError(409, 'UPLOAD_CANCELLED', 'Video processing was cancelled.');
  }

  const inputStat = await fs.stat(inputPath);
  const { durationSec, hasAudio } = await probeVideoInfo(inputPath, signal);
  if (signal?.aborted) {
    throw new AppError(409, 'UPLOAD_CANCELLED', 'Video processing was cancelled.');
  }

  await fs.mkdir(path.dirname(outputPath), { recursive: true });

  let chosenEncoder = detectBestH264Encoder();
  let encodeMeta = buildEncodeArgs({
    inputPath,
    outputPath,
    durationSec,
    hasAudio,
    targetMaxBytes,
    encoder: chosenEncoder,
  });

  if (typeof onMeta === 'function') {
    onMeta({ pct: 1, etaSec: null, speedX: 0, encoder: chosenEncoder });
  }

  try {
    await runFfmpegEncode({
      args: encodeMeta.args,
      durationSec,
      encoder: chosenEncoder,
      onProgress,
      onMeta,
      signal,
    });
  } catch (err) {
    if (signal?.aborted || err?.code === 'UPLOAD_CANCELLED' || chosenEncoder === 'libx264') {
      throw err;
    }
    // Automatic software fallback if a hardware driver rejects an unusual source format.
    chosenEncoder = 'libx264';
    encodeMeta = buildEncodeArgs({
      inputPath,
      outputPath,
      durationSec,
      hasAudio,
      targetMaxBytes,
      encoder: chosenEncoder,
    });
    if (typeof onMeta === 'function') {
      onMeta({ pct: 1, etaSec: null, speedX: 0, encoder: chosenEncoder });
    }
    await runFfmpegEncode({
      args: encodeMeta.args,
      durationSec,
      encoder: chosenEncoder,
      onProgress,
      onMeta,
      signal,
    });
  }

  if (signal?.aborted) {
    throw new AppError(409, 'UPLOAD_CANCELLED', 'Video processing was cancelled.');
  }

  const outStat = await fs.stat(outputPath);
  const usedCompressed = outStat.size > 0 && outStat.size < inputStat.size;
  const finalPath = usedCompressed ? outputPath : inputPath;
  const finalBytes = usedCompressed ? outStat.size : inputStat.size;
  const savedPct =
    inputStat.size > 0
      ? Math.max(0, Math.round(((inputStat.size - finalBytes) / inputStat.size) * 100))
      : 0;

  return {
    filePath: finalPath,
    usedCompressed,
    originalBytes: inputStat.size,
    compressedBytes: finalBytes,
    savedPct,
    durationSec,
    encoding: {
      encoder: chosenEncoder,
      crf: encodeMeta.crf,
      maxVideoKbps: encodeMeta.maxVideoKbps,
      hasAudio,
    },
  };
}

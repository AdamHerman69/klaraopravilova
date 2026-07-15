import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { runPath, runRoot } from "./paths.js";
import { saveManifest, withStep } from "./run-store.js";
import type { BirdRunManifest, CycleCandidate, ProcessedClip } from "./types.js";
import { ensureDir, fileExists, listFiles, relativeTo, resolveInside, runCommand } from "./utils.js";

type AlphaFrame = {
  path: string;
  alpha: Uint8Array;
  poseScore: number;
};

export async function processVideos(manifest: BirdRunManifest, force = false): Promise<void> {
  if (manifest.videos.length === 0) {
    throw new Error("No source videos found. Generate videos or run the smoke pipeline first.");
  }

  await withStep(manifest, "processing", async () => {
    for (const video of manifest.videos) {
      const existing = manifest.processedClips.find((clip) => clip.clipId === video.id);
      if (existing && !force && existing.candidates.length > 0) continue;
      console.log(`Processing clip: ${video.id}`);
      const processed = await processClip(manifest, video.id, video.path, force);
      manifest.processedClips = manifest.processedClips.filter((clip) => clip.clipId !== video.id);
      manifest.processedClips.push(processed);
      await saveManifest(manifest);
    }
  });
}

async function processClip(
  manifest: BirdRunManifest,
  clipId: string,
  videoRelativePath: string,
  force: boolean,
): Promise<ProcessedClip> {
  const rawDirectory = runPath(manifest.runId, "raw-frames", clipId);
  const processedDirectory = runPath(manifest.runId, "processed", clipId);
  if (force) {
    await Promise.all([
      fs.rm(rawDirectory, { recursive: true, force: true }),
      fs.rm(processedDirectory, { recursive: true, force: true }),
    ]);
  }
  await Promise.all([ensureDir(rawDirectory), ensureDir(processedDirectory)]);

  let rawFrames = await listFiles(rawDirectory, [".png"]);
  if (rawFrames.length === 0) {
    const inputPath = resolveInside(runRoot(manifest.runId), videoRelativePath);
    await runCommand("ffmpeg", [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      inputPath,
      "-vf",
      `fps=${manifest.config.processing.extractionFps}`,
      path.join(rawDirectory, "frame-%04d.png"),
    ]);
    rawFrames = await listFiles(rawDirectory, [".png"]);
  }

  const framePaths: string[] = [];
  let rejectedFrameCount = 0;
  for (let index = 0; index < rawFrames.length; index += 1) {
    const outputPath = path.join(processedDirectory, `frame-${String(index + 1).padStart(4, "0")}.png`);
    if (force || !(await fileExists(outputPath))) {
      const accepted = await normalizeFrame(rawFrames[index], outputPath, manifest);
      if (!accepted) {
        rejectedFrameCount += 1;
        continue;
      }
    }
    if (await fileExists(outputPath)) {
      framePaths.push(relativeTo(runRoot(manifest.runId), outputPath));
    }
  }

  if (framePaths.length <= manifest.config.processing.maxCycleFrames) {
    throw new Error(`${clipId} produced only ${framePaths.length} usable frames.`);
  }

  const candidates = await findCycleCandidates(manifest, clipId, framePaths);
  if (candidates.length === 0) throw new Error(`No viable wingbeat cycle found for ${clipId}.`);

  return {
    clipId,
    frameCount: framePaths.length,
    rejectedFrameCount,
    framePaths,
    candidates,
  };
}

async function normalizeFrame(
  inputPath: string,
  outputPath: string,
  manifest: BirdRunManifest,
): Promise<boolean> {
  const processing = manifest.config.processing;
  const image = sharp(inputPath).flatten({ background: "#ffffff" }).removeAlpha().resize({
    width: processing.analysisWidth,
    withoutEnlargement: true,
  });
  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
  const pixels = info.width * info.height;
  const alpha = new Uint8Array(pixels);
  const range = Math.max(1, processing.matteWhitePoint - processing.matteBlackPoint);

  for (let index = 0; index < pixels; index += 1) {
    const offset = index * info.channels;
    const luminance = data[offset] * 0.2126 + data[offset + 1] * 0.7152 + data[offset + 2] * 0.0722;
    alpha[index] = Math.round(Math.max(0, Math.min(1, (processing.matteWhitePoint - luminance) / range)) * 255);
  }

  const component = largestComponent(alpha, info.width, info.height, processing.componentAlphaThreshold);
  if (!component || component.area < pixels * 0.0005) return false;

  const margin = Math.max(2, Math.round(Math.max(component.width, component.height) * 0.06));
  const left = Math.max(0, component.minX - margin);
  const top = Math.max(0, component.minY - margin);
  const right = Math.min(info.width - 1, component.maxX + margin);
  const bottom = Math.min(info.height - 1, component.maxY + margin);
  const cropWidth = right - left + 1;
  const cropHeight = bottom - top + 1;
  const rgba = Buffer.alloc(cropWidth * cropHeight * 4);

  for (let y = 0; y < cropHeight; y += 1) {
    for (let x = 0; x < cropWidth; x += 1) {
      const sourceIndex = (top + y) * info.width + left + x;
      const targetIndex = (y * cropWidth + x) * 4;
      rgba[targetIndex] = 8;
      rgba[targetIndex + 1] = 10;
      rgba[targetIndex + 2] = 12;
      rgba[targetIndex + 3] = component.labels[sourceIndex] === component.id ? alpha[sourceIndex] : 0;
    }
  }

  const maxWidth = Math.max(1, Math.round(processing.normalizedWidth * processing.subjectFill));
  const maxHeight = Math.max(1, Math.round(processing.normalizedHeight * processing.subjectFill));
  const scale = Math.min(maxWidth / cropWidth, maxHeight / cropHeight);
  const width = Math.max(1, Math.round(cropWidth * scale));
  const height = Math.max(1, Math.round(cropHeight * scale));
  const subject = await sharp(rgba, { raw: { width: cropWidth, height: cropHeight, channels: 4 } })
    .resize(width, height, { fit: "fill", kernel: sharp.kernel.lanczos3 })
    .png()
    .toBuffer();

  await ensureDir(path.dirname(outputPath));
  await sharp({
    create: {
      width: processing.normalizedWidth,
      height: processing.normalizedHeight,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  }).composite([{
    input: subject,
    left: Math.round((processing.normalizedWidth - width) / 2),
    top: Math.round((processing.normalizedHeight - height) / 2),
  }]).png().toFile(outputPath);
  return true;
}

function largestComponent(
  alpha: Uint8Array,
  width: number,
  height: number,
  threshold: number,
): {
  id: number;
  labels: Int32Array;
  area: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
} | null {
  const labels = new Int32Array(alpha.length);
  labels.fill(-1);
  const stack = new Int32Array(alpha.length);
  let componentId = 0;
  let best: { id: number; area: number; minX: number; minY: number; maxX: number; maxY: number } | null = null;

  for (let start = 0; start < alpha.length; start += 1) {
    if (alpha[start] < threshold || labels[start] !== -1) continue;
    let stackLength = 1;
    stack[0] = start;
    labels[start] = componentId;
    let area = 0;
    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;

    while (stackLength > 0) {
      const index = stack[--stackLength];
      const x = index % width;
      const y = Math.floor(index / width);
      area += 1;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);

      const neighbours = [index - 1, index + 1, index - width, index + width];
      for (const next of neighbours) {
        if (next < 0 || next >= alpha.length || labels[next] !== -1 || alpha[next] < threshold) continue;
        const nextX = next % width;
        if (Math.abs(nextX - x) > 1) continue;
        labels[next] = componentId;
        stack[stackLength++] = next;
      }
    }

    if (!best || area > best.area) best = { id: componentId, area, minX, minY, maxX, maxY };
    componentId += 1;
  }

  return best ? {
    ...best,
    labels,
    width: best.maxX - best.minX + 1,
    height: best.maxY - best.minY + 1,
  } : null;
}

async function findCycleCandidates(
  manifest: BirdRunManifest,
  clipId: string,
  framePaths: string[],
): Promise<CycleCandidate[]> {
  const frames: AlphaFrame[] = [];
  for (const framePath of framePaths) {
    const absolute = resolveInside(runRoot(manifest.runId), framePath);
    const { data, info } = await sharp(absolute).resize(48, 32, { fit: "fill" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const alpha = new Uint8Array(info.width * info.height);
    for (let index = 0; index < alpha.length; index += 1) alpha[index] = data[index * info.channels + 3];
    frames.push({
      path: framePath,
      alpha,
      poseScore: wingUpPoseScore(
        alpha,
        info.width,
        info.height,
        manifest.config.processing.componentAlphaThreshold,
      ),
    });
  }

  const scored: Array<Omit<CycleCandidate, "id" | "framePaths"> & { frameIndices: number[] }> = [];
  const processing = manifest.config.processing;
  for (let period = processing.minCycleFrames; period <= processing.maxCycleFrames; period += 1) {
    for (let start = 0; start + period < frames.length; start += 1) {
      const end = start + period;
      const loopDifference = alphaDifference(frames[start].alpha, frames[end].alpha);
      let motionEnergy = 0;
      for (let index = start; index < end; index += 1) {
        motionEnergy += alphaDifference(frames[index].alpha, frames[index + 1].alpha);
      }
      motionEnergy /= period;
      const staticPenalty = Math.max(0, 0.025 - motionEnergy) * 3;
      const score = loopDifference + staticPenalty;
      const frameIndices = Array.from({ length: processing.framesPerCycle }, (_, index) =>
        Math.min(end - 1, start + Math.floor((index * period) / processing.framesPerCycle)),
      );
      scored.push({
        clipId,
        startFrame: start,
        endFrame: end,
        loopDifference,
        motionEnergy,
        score,
        frameIndices,
      });
    }
  }
  scored.sort((a, b) => a.score - b.score);

  const selected: typeof scored = [];
  for (const candidate of scored) {
    const overlaps = selected.some((item) => Math.abs(item.startFrame - candidate.startFrame) < processing.minCycleFrames);
    if (overlaps) continue;
    selected.push(candidate);
    if (selected.length >= processing.candidatesPerClip) break;
  }

  return selected.map((candidate, index) => {
    const cycleFrames = candidate.frameIndices.map((frameIndex) => frames[frameIndex]);
    const anchorIndex = cycleFrames.reduce(
      (bestIndex, frame, frameIndex) =>
        frame.poseScore > cycleFrames[bestIndex].poseScore ? frameIndex : bestIndex,
      0,
    );
    const phaseAlignedFrames = [
      ...cycleFrames.slice(anchorIndex),
      ...cycleFrames.slice(0, anchorIndex),
    ];

    return {
      id: `${clipId}-c${String(index + 1).padStart(2, "0")}`,
      clipId,
      startFrame: candidate.startFrame,
      endFrame: candidate.endFrame,
      framePaths: phaseAlignedFrames.map((frame) => frame.path),
      loopDifference: round(candidate.loopDifference),
      motionEnergy: round(candidate.motionEnergy),
      score: round(candidate.score),
    };
  });
}

function wingUpPoseScore(
  alpha: Uint8Array,
  width: number,
  height: number,
  threshold: number,
): number {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let index = 0; index < alpha.length; index += 1) {
    if (alpha[index] < threshold) continue;
    const x = index % width;
    const y = Math.floor(index / width);
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }

  if (maxX < minX || maxY < minY) return 0;
  return (maxY - minY + 1) / Math.max(1, maxX - minX + 1);
}

function alphaDifference(left: Uint8Array, right: Uint8Array): number {
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference += Math.abs(left[index] - right[index]);
  return difference / (left.length * 255);
}

function round(value: number): number {
  return Math.round(value * 100000) / 100000;
}

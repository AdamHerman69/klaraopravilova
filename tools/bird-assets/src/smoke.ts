import path from "node:path";
import sharp from "sharp";
import { buildAtlas } from "./atlas.js";
import { runPath, runRoot } from "./paths.js";
import { processVideos } from "./processing.js";
import { approveCandidates, buildReview } from "./review.js";
import { createRun, saveManifest } from "./run-store.js";
import type { BirdPipelineConfig, ReferenceAsset, VideoAsset } from "./types.js";
import { ensureDir, relativeTo, runCommand } from "./utils.js";

export async function runSmokePipeline(config: BirdPipelineConfig): Promise<string> {
  const smokeConfig: BirdPipelineConfig = {
    ...config,
    generation: { ...config.generation, variantsPerState: 1 },
    states: config.states.slice(0, 2),
  };
  const manifest = await createRun(smokeConfig, true);
  const sourceDirectory = runPath(manifest.runId, "synthetic-source");
  await ensureDir(sourceDirectory);

  for (const state of smokeConfig.states) {
    const framesDirectory = path.join(sourceDirectory, state.id);
    await ensureDir(framesDirectory);
    const frameCount = 48;
    for (let index = 0; index < frameCount; index += 1) {
      const framePath = path.join(framesDirectory, `frame-${String(index + 1).padStart(4, "0")}.png`);
      await sharp(Buffer.from(syntheticBirdSvg(state.view, index, frameCount))).png().toFile(framePath);
    }
    const referencePath = runPath(manifest.runId, "references", `${state.id}.png`);
    await sharp(path.join(framesDirectory, "frame-0001.png")).png().toFile(referencePath);
    const videoId = `${state.id}-v01`;
    const videoPath = runPath(manifest.runId, "videos", `${videoId}.mp4`);
    await runCommand("ffmpeg", [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-framerate",
      String(smokeConfig.processing.extractionFps),
      "-i",
      path.join(framesDirectory, "frame-%04d.png"),
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      videoPath,
    ]);
    const reference: ReferenceAsset = {
      stateId: state.id,
      path: relativeTo(runRoot(manifest.runId), referencePath),
      source: "synthetic",
      prompt: state.referencePrompt,
    };
    const video: VideoAsset = {
      id: videoId,
      stateId: state.id,
      variant: 1,
      path: relativeTo(runRoot(manifest.runId), videoPath),
      source: "synthetic",
      prompt: state.videoPrompt,
    };
    manifest.references.push(reference);
    manifest.videos.push(video);
  }
  manifest.steps.synthetic = { status: "completed", updatedAt: new Date().toISOString() };
  await saveManifest(manifest);
  await processVideos(manifest, true);
  await buildReview(manifest, true);
  await approveCandidates(manifest, { allFirst: true });
  await buildAtlas(manifest);
  return manifest.runId;
}

function syntheticBirdSvg(view: string, frame: number, total: number): string {
  const phase = (frame / total) * Math.PI * 2 * 4;
  const flap = Math.sin(phase);
  const wingY = 34 * flap;
  const isSide = view === "side" || view === "bank";
  const bird = isSide
    ? `<path d="M145 88 L104 ${58 - wingY} L151 83 L125 ${118 + wingY} L162 97 Z" fill="#111419"/>
       <ellipse cx="164" cy="91" rx="43" ry="16" fill="#111419"/>
       <path d="M201 87 L224 92 L201 96 Z M126 87 L99 75 L119 96 L99 108 L132 96 Z" fill="#111419"/>`
    : `<path d="M154 89 L72 ${58 - wingY} L135 96 L72 ${122 + wingY} L158 103 Z" fill="#111419"/>
       <path d="M166 89 L248 ${58 - wingY} L185 96 L248 ${122 + wingY} L162 103 Z" fill="#111419"/>
       <ellipse cx="160" cy="96" rx="17" ry="42" fill="#111419"/>
       <path d="M150 129 L139 154 L160 140 L181 154 L170 129 Z" fill="#111419"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180"><rect width="320" height="180" fill="white"/>${bird}</svg>`;
}

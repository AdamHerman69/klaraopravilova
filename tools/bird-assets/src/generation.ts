import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { inputsRoot, runPath, runRoot } from "./paths.js";
import { generateBirdVideo, generateReferenceImage } from "./providers.js";
import { saveManifest, withStep } from "./run-store.js";
import type { BirdRunManifest, ReferenceAsset, VideoAsset } from "./types.js";
import { ensureDir, fileExists, relativeTo } from "./utils.js";

const imageExtensions = [".png", ".webp", ".jpg", ".jpeg"];

type GenerationOptions = {
  force?: boolean;
  stateIds?: string[];
  variants?: number;
};

export async function prepareReferences(manifest: BirdRunManifest, options: GenerationOptions = {}): Promise<void> {
  await withStep(manifest, "references", async () => {
    for (const state of selectedStates(manifest, options.stateIds)) {
      const existing = manifest.references.find((asset) => asset.stateId === state.id);
      if (existing && !options.force && await fileExists(path.join(runRoot(manifest.runId), existing.path))) continue;

      const manualPath = await findManualReference(state.id);
      const outputPath = runPath(manifest.runId, "references", `${state.id}.png`);
      let asset: ReferenceAsset;

      if (manualPath) {
        await ensureDir(path.dirname(outputPath));
        await fs.copyFile(manualPath, outputPath);
        asset = {
          stateId: state.id,
          path: relativeTo(runRoot(manifest.runId), outputPath),
          source: "manual",
          prompt: state.referencePrompt,
        };
      } else {
        console.log(`Generating reference: ${state.label}`);
        await generateReferenceImage({
          prompt: state.referencePrompt,
          outputPath,
          model: manifest.config.generation.imageModel,
          size: manifest.config.generation.imageSize,
          quality: manifest.config.generation.imageQuality,
        });
        asset = {
          stateId: state.id,
          path: relativeTo(runRoot(manifest.runId), outputPath),
          source: "openai",
          model: manifest.config.generation.imageModel,
          prompt: state.referencePrompt,
        };
      }

      await normalizeReferenceForVideo(outputPath);

      manifest.references = manifest.references.filter((item) => item.stateId !== state.id);
      manifest.references.push(asset);
      await saveManifest(manifest);
    }
  });
}

async function normalizeReferenceForVideo(filePath: string): Promise<void> {
  const normalized = await sharp(filePath)
    .resize(1280, 720, { fit: "contain", background: "#ffffff" })
    .flatten({ background: "#ffffff" })
    .png({ compressionLevel: 9 })
    .toBuffer();
  await fs.writeFile(filePath, normalized);
}

export async function generateVideos(manifest: BirdRunManifest, options: GenerationOptions = {}): Promise<void> {
  if (manifest.references.length === 0) {
    throw new Error("No reference images found. Run `npm run bird -- generate-references --run latest` first.");
  }

  await withStep(manifest, "videos", async () => {
    const variantCount = options.variants ?? manifest.config.generation.variantsPerState;
    if (!Number.isInteger(variantCount) || variantCount < 1 || variantCount > manifest.config.generation.variantsPerState) {
      throw new Error(`--variants must be between 1 and ${manifest.config.generation.variantsPerState}.`);
    }
    for (const state of selectedStates(manifest, options.stateIds)) {
      const reference = manifest.references.find((asset) => asset.stateId === state.id);
      if (!reference) throw new Error(`Missing reference image for state ${state.id}.`);
      const referencePath = path.join(runRoot(manifest.runId), reference.path);

      for (let variant = 1; variant <= variantCount; variant += 1) {
        const id = `${state.id}-v${String(variant).padStart(2, "0")}`;
        const existing = manifest.videos.find((asset) => asset.id === id);
        if (existing && !options.force && await fileExists(path.join(runRoot(manifest.runId), existing.path))) continue;

        const outputPath = runPath(manifest.runId, "videos", `${id}.mp4`);
        const prompt = `${state.videoPrompt} Natural variation ${variant}; preserve the specified view and stable anatomy.`;
        console.log(`Generating video: ${state.label}, variant ${variant}`);
        const result = await generateBirdVideo({
          prompt,
          inputImagePath: referencePath,
          outputPath,
          model: manifest.config.generation.videoModel,
          ratio: manifest.config.generation.videoRatio,
          durationSeconds: manifest.config.generation.videoDurationSeconds,
          timeoutMs: manifest.config.generation.requestTimeoutMs,
        });
        const asset: VideoAsset = {
          id,
          stateId: state.id,
          variant,
          path: relativeTo(runRoot(manifest.runId), outputPath),
          source: "runway",
          model: manifest.config.generation.videoModel,
          prompt,
          taskId: result.taskId,
        };
        manifest.videos = manifest.videos.filter((item) => item.id !== id);
        manifest.videos.push(asset);
        await saveManifest(manifest);
      }
    }
  });
}

function selectedStates(manifest: BirdRunManifest, requested?: string[]) {
  if (!requested || requested.length === 0) return manifest.config.states;
  const requestedSet = new Set(requested);
  const states = manifest.config.states.filter((state) => requestedSet.has(state.id));
  const missing = requested.filter((stateId) => !states.some((state) => state.id === stateId));
  if (missing.length > 0) throw new Error(`Unknown bird state: ${missing.join(", ")}`);
  return states;
}

async function findManualReference(stateId: string): Promise<string | null> {
  for (const extension of imageExtensions) {
    const candidate = path.join(inputsRoot, "references", `${stateId}${extension}`);
    if (await fileExists(candidate)) return candidate;
  }
  return null;
}

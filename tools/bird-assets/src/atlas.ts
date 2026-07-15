import fs from "node:fs/promises";
import path from "node:path";
import sharp, { type OverlayOptions } from "sharp";
import { projectRoot, runPath, runRoot } from "./paths.js";
import { loadSelection, saveManifest, withStep } from "./run-store.js";
import type { AtlasMetadata, BirdRunManifest, CycleCandidate } from "./types.js";
import { ensureDir, nextPowerOfTwo, relativeTo, resolveInside, writeJson } from "./utils.js";

export async function buildAtlas(
  manifest: BirdRunManifest,
  options: { allowUnreviewed?: boolean; publish?: boolean } = {},
): Promise<void> {
  await withStep(manifest, "atlas", async () => {
    const selection = await loadSelection(manifest.runId);
    const chosen: CycleCandidate[] = [];
    for (const item of selection.selections.filter((entry) => entry.include)) {
      if (!item.approved && !options.allowUnreviewed) {
        continue;
      }
      const candidate = manifest.processedClips.flatMap((clip) => clip.candidates)
        .find((entry) => entry.id === item.candidateId && entry.clipId === item.clipId);
      if (!candidate) throw new Error(`Selection references missing candidate: ${item.candidateId}`);
      chosen.push(candidate);
    }
    if (chosen.length === 0) throw new Error("No approved candidates selected for atlas export.");

    const config = manifest.config.atlas;
    const frameCount = chosen.reduce((total, candidate) => total + candidate.framePaths.length, 0);
    const columns = Math.min(config.columns, frameCount);
    const slotWidth = config.cellWidth + config.padding * 2;
    const slotHeight = config.cellHeight + config.padding * 2;
    const contentWidth = columns * slotWidth;
    const contentHeight = Math.ceil(frameCount / columns) * slotHeight;
    const width = config.powerOfTwo ? nextPowerOfTwo(contentWidth) : contentWidth;
    const height = config.powerOfTwo ? nextPowerOfTwo(contentHeight) : contentHeight;
    const composites: OverlayOptions[] = [];
    const variants: AtlasMetadata["variants"] = [];
    let slot = 0;

    for (const candidate of chosen) {
      const video = manifest.videos.find((asset) => asset.id === candidate.clipId);
      const state = manifest.config.states.find((item) => item.id === video?.stateId);
      if (!video || !state) throw new Error(`Cannot resolve state metadata for ${candidate.clipId}.`);
      const frames: AtlasMetadata["variants"][number]["frames"] = [];

      for (const framePath of candidate.framePaths) {
        const frameInset = 1;
        const column = slot % columns;
        const row = Math.floor(slot / columns);
        const x = column * slotWidth + config.padding;
        const y = row * slotHeight + config.padding;
        const input = await sharp(resolveInside(runRoot(manifest.runId), framePath))
          .resize(config.cellWidth - frameInset * 2, config.cellHeight - frameInset * 2, {
            fit: "contain",
            background: { r: 0, g: 0, b: 0, alpha: 0 },
          })
          .extend({
            top: frameInset,
            bottom: frameInset,
            left: frameInset,
            right: frameInset,
            background: { r: 0, g: 0, b: 0, alpha: 0 },
          })
          .png()
          .toBuffer();
        composites.push({ input, left: x, top: y });
        frames.push({
          x,
          y,
          width: config.cellWidth,
          height: config.cellHeight,
          u0: x / width,
          v0: 1 - (y + config.cellHeight) / height,
          u1: (x + config.cellWidth) / width,
          v1: 1 - y / height,
        });
        slot += 1;
      }

      variants.push({
        id: candidate.id,
        stateId: state.id,
        label: state.label,
        view: state.view,
        viewAngleDegrees: state.viewAngleDegrees,
        motion: state.motion,
        mirrorable: state.mirrorable,
        defaultFps: state.defaultFps,
        frames,
      });
    }

    const exportDirectory = runPath(manifest.runId, "exports");
    const texturePath = path.join(exportDirectory, "bird-atlas.png");
    const metadataPath = path.join(exportDirectory, "bird-atlas.json");
    const provenancePath = path.join(exportDirectory, "bird-atlas-manifest.json");
    await ensureDir(exportDirectory);
    await sharp({
      create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    }).composite(composites).png({ compressionLevel: 9 }).toFile(texturePath);

    const metadata: AtlasMetadata = {
      version: 1,
      texture: path.basename(texturePath),
      textureOrigin: "top-left",
      uvOrigin: "bottom-left",
      width,
      height,
      cellWidth: config.cellWidth,
      cellHeight: config.cellHeight,
      padding: config.padding,
      framesPerCycle: manifest.config.processing.framesPerCycle,
      variants,
    };
    await writeJson(metadataPath, metadata);
    await writeJson(provenancePath, {
      version: 1,
      runId: manifest.runId,
      createdAt: new Date().toISOString(),
      synthetic: manifest.synthetic,
      generation: manifest.config.generation,
      processing: manifest.config.processing,
      selection,
      sourceVideos: manifest.videos,
    });

    manifest.exports = manifest.exports.filter((item) => item.type !== "sprite-atlas");
    manifest.exports.push({
      type: "sprite-atlas",
      path: relativeTo(runRoot(manifest.runId), texturePath),
      createdAt: new Date().toISOString(),
    });
    await saveManifest(manifest);

    if (options.publish) {
      const publicDirectory = path.join(projectRoot, "public", "experiments", "flock", "birds");
      await ensureDir(publicDirectory);
      await Promise.all([
        fs.copyFile(texturePath, path.join(publicDirectory, path.basename(texturePath))),
        fs.copyFile(metadataPath, path.join(publicDirectory, path.basename(metadataPath))),
        fs.copyFile(provenancePath, path.join(publicDirectory, path.basename(provenancePath))),
      ]);
      console.log(`Published atlas assets: ${publicDirectory}`);
    }
    console.log(`Atlas texture: ${texturePath}`);
    console.log(`Atlas metadata: ${metadataPath}`);
  });
}

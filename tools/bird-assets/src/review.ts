import fs from "node:fs/promises";
import path from "node:path";
import sharp, { type OverlayOptions } from "sharp";
import { runPath, runRoot } from "./paths.js";
import { loadSelection, saveSelection, withStep } from "./run-store.js";
import type { BirdRunManifest, BirdSelection, CycleCandidate } from "./types.js";
import { ensureDir, relativeTo, resolveInside, runCommand } from "./utils.js";

export async function buildReview(manifest: BirdRunManifest, force = false): Promise<void> {
  const candidates = manifest.processedClips.flatMap((clip) => clip.candidates);
  if (candidates.length === 0) throw new Error("No cycle candidates found. Run processing first.");

  await withStep(manifest, "review", async () => {
    const sheetPath = runPath(manifest.runId, "contact-sheets", "cycle-candidates.png");
    const reviewPath = runPath(manifest.runId, "contact-sheets", "review.html");
    const previewDirectory = runPath(manifest.runId, "contact-sheets", "previews");
    await ensureDir(previewDirectory);

    await renderContactSheet(manifest, candidates, sheetPath);
    const previews: Array<{ candidate: CycleCandidate; path: string }> = [];
    for (const candidate of candidates) {
      const previewPath = path.join(previewDirectory, `${candidate.id}.mp4`);
      if (force || !(await exists(previewPath))) await renderPreview(manifest, candidate, previewPath);
      previews.push({ candidate, path: relativeTo(path.dirname(reviewPath), previewPath) });
    }
    await fs.writeFile(reviewPath, reviewHtml(manifest, previews));
    await seedSelection(manifest);
    console.log(`Review page: ${reviewPath}`);
    console.log(`Contact sheet: ${sheetPath}`);
  });
}

export async function approveCandidates(
  manifest: BirdRunManifest,
  options: { candidateId?: string; allFirst?: boolean },
): Promise<void> {
  const selection = await loadSelection(manifest.runId);
  if (options.allFirst) {
    for (const clip of manifest.processedClips) {
      const candidate = clip.candidates[0];
      if (candidate) setSelection(selection, candidate, true);
    }
  } else if (options.candidateId) {
    const candidate = manifest.processedClips.flatMap((clip) => clip.candidates)
      .find((item) => item.id === options.candidateId);
    if (!candidate) throw new Error(`Unknown cycle candidate: ${options.candidateId}`);
    setSelection(selection, candidate, true);
  } else {
    throw new Error("Provide `--candidate <id>` or `--all-first`.");
  }
  await saveSelection(selection);
  console.log(`Updated selection: ${runPath(manifest.runId, "selection.json")}`);
}

async function seedSelection(manifest: BirdRunManifest): Promise<void> {
  const selection = await loadSelection(manifest.runId);
  for (const clip of manifest.processedClips) {
    if (selection.selections.some((item) => item.clipId === clip.clipId)) continue;
    const candidate = clip.candidates[0];
    if (candidate) setSelection(selection, candidate, false);
  }
  await saveSelection(selection);
}

function setSelection(selection: BirdSelection, candidate: CycleCandidate, approved: boolean): void {
  const next = {
    clipId: candidate.clipId,
    candidateId: candidate.id,
    include: true,
    approved,
  };
  const index = selection.selections.findIndex((item) => item.clipId === candidate.clipId);
  if (index >= 0) selection.selections[index] = { ...selection.selections[index], ...next };
  else selection.selections.push(next);
}

async function renderContactSheet(
  manifest: BirdRunManifest,
  candidates: CycleCandidate[],
  outputPath: string,
): Promise<void> {
  const labelWidth = 250;
  const frameWidth = 128;
  const frameHeight = 86;
  const rowHeight = 118;
  const width = labelWidth + manifest.config.processing.framesPerCycle * frameWidth;
  const height = 48 + candidates.length * rowHeight;
  const composites: OverlayOptions[] = [{ input: Buffer.from(sheetHeaderSvg(width)), left: 0, top: 0 }];

  for (let row = 0; row < candidates.length; row += 1) {
    const candidate = candidates[row];
    const top = 48 + row * rowHeight;
    composites.push({ input: Buffer.from(labelSvg(labelWidth, rowHeight, candidate)), left: 0, top });
    for (let column = 0; column < candidate.framePaths.length; column += 1) {
      const framePath = resolveInside(runRoot(manifest.runId), candidate.framePaths[column]);
      const frame = await sharp(framePath)
        .resize(frameWidth - 12, frameHeight - 12, { fit: "contain", background: "#f4f5f6" })
        .flatten({ background: "#f4f5f6" })
        .png()
        .toBuffer();
      composites.push({ input: frame, left: labelWidth + column * frameWidth + 6, top: top + 6 });
    }
  }

  await sharp({ create: { width, height, channels: 3, background: "#eef0f2" } })
    .composite(composites)
    .png()
    .toFile(outputPath);
}

async function renderPreview(
  manifest: BirdRunManifest,
  candidate: CycleCandidate,
  outputPath: string,
): Promise<void> {
  const framesDirectory = path.join(path.dirname(outputPath), `${candidate.id}-frames`);
  await fs.rm(framesDirectory, { recursive: true, force: true });
  await ensureDir(framesDirectory);
  const repeatCount = 5;
  let outputIndex = 1;
  for (let repeat = 0; repeat < repeatCount; repeat += 1) {
    for (const framePath of candidate.framePaths) {
      const inputPath = resolveInside(runRoot(manifest.runId), framePath);
      const target = path.join(framesDirectory, `frame-${String(outputIndex).padStart(4, "0")}.png`);
      await sharp(inputPath).flatten({ background: "#f4f5f6" }).png().toFile(target);
      outputIndex += 1;
    }
  }
  const video = manifest.videos.find((asset) => asset.id === candidate.clipId);
  const state = manifest.config.states.find((item) => item.id === video?.stateId);
  await runCommand("ffmpeg", [
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-framerate",
    String(state?.defaultFps ?? 8),
    "-i",
    path.join(framesDirectory, "frame-%04d.png"),
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    outputPath,
  ]);
  await fs.rm(framesDirectory, { recursive: true, force: true });
}

function reviewHtml(
  manifest: BirdRunManifest,
  previews: Array<{ candidate: CycleCandidate; path: string }>,
): string {
  const cards = previews.map(({ candidate, path: previewPath }) => {
    const video = manifest.videos.find((asset) => asset.id === candidate.clipId);
    const state = manifest.config.states.find((item) => item.id === video?.stateId);
    return `<article>
      <video src="${escapeHtml(previewPath)}" autoplay muted loop playsinline></video>
      <div><strong>${escapeHtml(candidate.id)}</strong><span>${escapeHtml(state?.label ?? candidate.clipId)}</span></div>
      <small>score ${candidate.score.toFixed(4)} / loop ${candidate.loopDifference.toFixed(4)} / motion ${candidate.motionEnergy.toFixed(4)}</small>
    </article>`;
  }).join("\n");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Bird cycle review / ${escapeHtml(manifest.runId)}</title>
<style>
body{margin:0;background:#e9ecef;color:#15191c;font:14px/1.45 system-ui,sans-serif}main{max-width:1200px;margin:auto;padding:32px}h1{font-size:24px;margin:0 0 8px}p{max-width:760px;color:#4a535a}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px;margin-top:24px}article{background:#fff;border:1px solid #cfd5d9;padding:10px;border-radius:6px}video{display:block;width:100%;aspect-ratio:3/2;object-fit:contain;background:#f4f5f6}article div{display:flex;justify-content:space-between;gap:8px;margin-top:9px}span,small{color:#647078}code{background:#fff;padding:2px 5px;border:1px solid #d7dcdf;border-radius:3px}
</style></head><body><main><h1>Bird cycle review</h1>
<p>Choose anatomically stable loops with a fixed body anchor and a clean return to frame one. Approve one candidate at a time with <code>npm run bird -- approve --run ${escapeHtml(manifest.runId)} --candidate ID</code>, then build the atlas.</p>
<div class="grid">${cards}</div></main></body></html>`;
}

function sheetHeaderSvg(width: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="48"><rect width="100%" height="100%" fill="#171b1e"/><text x="16" y="30" fill="white" font-family="Arial,sans-serif" font-size="16">Bird cycle candidates</text></svg>`;
}

function labelSvg(width: number, height: number, candidate: CycleCandidate): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#dde1e4"/><text x="14" y="30" fill="#15191c" font-family="Arial,sans-serif" font-size="14" font-weight="700">${escapeHtml(candidate.id)}</text><text x="14" y="54" fill="#59636a" font-family="Arial,sans-serif" font-size="12">score ${candidate.score.toFixed(4)}</text><text x="14" y="74" fill="#59636a" font-family="Arial,sans-serif" font-size="12">frames ${candidate.startFrame}-${candidate.endFrame}</text></svg>`;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;",
  })[character] ?? character);
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

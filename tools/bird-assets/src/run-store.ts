import fs from "node:fs/promises";
import path from "node:path";
import type { BirdPipelineConfig, BirdRunManifest, BirdSelection } from "./types.js";
import { defaultConfigPath, runPath, runsRoot } from "./paths.js";
import { ensureDir, fileExists, readJson, writeJson } from "./utils.js";

export async function loadConfig(configPath = defaultConfigPath): Promise<BirdPipelineConfig> {
  const config = await readJson<BirdPipelineConfig>(configPath);
  validateConfig(config);
  return config;
}

export async function createRun(config: BirdPipelineConfig, synthetic = false): Promise<BirdRunManifest> {
  const date = new Date();
  const timestamp = date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const suffix = Math.random().toString(36).slice(2, 8);
  const runId = `${synthetic ? "smoke" : "birds"}-${timestamp}-${suffix}`;
  const manifest: BirdRunManifest = {
    version: 1,
    runId,
    createdAt: date.toISOString(),
    updatedAt: date.toISOString(),
    synthetic,
    config,
    steps: {},
    references: [],
    videos: [],
    processedClips: [],
    exports: [],
  };

  await ensureRunDirectories(runId);
  await saveManifest(manifest);
  await saveSelection({ version: 1, runId, selections: [] });
  return manifest;
}

export async function resolveRunId(requested?: string): Promise<string> {
  if (requested && requested !== "latest") {
    if (!(await fileExists(runPath(requested, "manifest.json")))) {
      throw new Error(`Unknown bird pipeline run: ${requested}`);
    }
    return requested;
  }

  await ensureDir(runsRoot);
  const manifests = await findManifests();
  if (manifests.length === 0) throw new Error("No bird pipeline run found. Start with `npm run bird -- new`.");
  const withStats = await Promise.all(manifests.map(async (filePath) => ({ filePath, stat: await fs.stat(filePath) })));
  withStats.sort((a, b) => b.stat.mtimeMs - a.stat.mtimeMs);
  return path.basename(path.dirname(withStats[0].filePath));
}

async function findManifests(): Promise<string[]> {
  const directories = await fs.readdir(runsRoot, { withFileTypes: true });
  const candidates = await Promise.all(
    directories.filter((entry) => entry.isDirectory()).map(async (entry) => {
      const manifest = path.join(runsRoot, entry.name, "manifest.json");
      return (await fileExists(manifest)) ? manifest : null;
    }),
  );
  return candidates.filter((value): value is string => Boolean(value));
}

export async function loadManifest(runId: string): Promise<BirdRunManifest> {
  return readJson<BirdRunManifest>(runPath(runId, "manifest.json"));
}

export async function saveManifest(manifest: BirdRunManifest): Promise<void> {
  manifest.updatedAt = new Date().toISOString();
  await writeJson(runPath(manifest.runId, "manifest.json"), manifest);
}

export async function loadSelection(runId: string): Promise<BirdSelection> {
  return readJson<BirdSelection>(runPath(runId, "selection.json"));
}

export async function saveSelection(selection: BirdSelection): Promise<void> {
  await writeJson(runPath(selection.runId, "selection.json"), selection);
}

export async function withStep(
  manifest: BirdRunManifest,
  step: string,
  action: () => Promise<void>,
): Promise<void> {
  manifest.steps[step] = { status: "running", updatedAt: new Date().toISOString() };
  await saveManifest(manifest);
  try {
    await action();
    manifest.steps[step] = { status: "completed", updatedAt: new Date().toISOString() };
  } catch (error) {
    manifest.steps[step] = {
      status: "failed",
      updatedAt: new Date().toISOString(),
      message: error instanceof Error ? error.message : String(error),
    };
    throw error;
  } finally {
    await saveManifest(manifest);
  }
}

async function ensureRunDirectories(runId: string): Promise<void> {
  await Promise.all([
    "references",
    "videos",
    "raw-frames",
    "processed",
    "contact-sheets",
    "exports",
  ].map((directory) => ensureDir(runPath(runId, directory))));
}

function validateConfig(config: BirdPipelineConfig): void {
  if (config.version !== 1) throw new Error(`Unsupported bird pipeline config version: ${config.version}`);
  if (config.states.length === 0) throw new Error("Bird pipeline config must contain at least one state.");
  const ids = new Set<string>();
  for (const state of config.states) {
    if (!state.id || ids.has(state.id)) throw new Error(`Duplicate or empty bird state id: ${state.id}`);
    if (
      state.viewAngleDegrees !== undefined &&
      (!Number.isFinite(state.viewAngleDegrees) ||
        state.viewAngleDegrees < 0 ||
        state.viewAngleDegrees > 180)
    ) {
      throw new Error(`Bird state ${state.id} has an invalid viewAngleDegrees value.`);
    }
    ids.add(state.id);
  }
  if (config.processing.framesPerCycle < 2) throw new Error("framesPerCycle must be at least 2.");
  if (config.processing.minCycleFrames > config.processing.maxCycleFrames) {
    throw new Error("minCycleFrames cannot be greater than maxCycleFrames.");
  }
}

import path from "node:path";
import { fileURLToPath } from "node:url";

const srcRoot = path.dirname(fileURLToPath(import.meta.url));

export const toolRoot = path.resolve(srcRoot, "..");
export const projectRoot = path.resolve(toolRoot, "../..");
export const defaultConfigPath = path.join(toolRoot, "bird-pipeline.config.json");
export const inputsRoot = path.join(toolRoot, "inputs");
export const runsRoot = path.join(toolRoot, "runs");

export function runRoot(runId: string): string {
  return path.join(runsRoot, runId);
}

export function runPath(runId: string, ...parts: string[]): string {
  return path.join(runRoot(runId), ...parts);
}

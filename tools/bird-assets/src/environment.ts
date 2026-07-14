import os from "node:os";
import path from "node:path";
import { config as loadDotenv } from "dotenv";
import { projectRoot } from "./paths.js";
import { fileExists } from "./utils.js";

export async function loadPipelineEnvironment(explicitPath?: string): Promise<string[]> {
  const loaded: string[] = [];
  const projectEnv = path.join(projectRoot, ".env.local");
  if (await fileExists(projectEnv)) {
    loadDotenv({ path: projectEnv, override: false, quiet: true });
    loaded.push(projectEnv);
  }

  const externalCandidates = [
    explicitPath,
    process.env.BIRD_PIPELINE_ENV_FILE,
    path.join(os.homedir(), "Documents/fashionpixiediplomka/second-skin-ai-campaign/.env"),
  ].filter((value): value is string => Boolean(value));

  for (const candidate of [...new Set(externalCandidates)]) {
    if (await fileExists(candidate)) {
      loadDotenv({ path: candidate, override: false, quiet: true });
      loaded.push(candidate);
    }
  }

  return loaded;
}

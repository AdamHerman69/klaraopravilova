#!/usr/bin/env node
import path from "node:path";
import { buildAtlas } from "./atlas.js";
import { loadPipelineEnvironment } from "./environment.js";
import { generateVideos, prepareReferences } from "./generation.js";
import { processVideos } from "./processing.js";
import { approveCandidates, buildReview } from "./review.js";
import { createRun, loadConfig, loadManifest, resolveRunId } from "./run-store.js";
import { runSmokePipeline } from "./smoke.js";
import { runCommand } from "./utils.js";

const args = process.argv.slice(2);
const command = args[0] ?? "help";

async function main(): Promise<void> {
  const envFiles = await loadPipelineEnvironment(option("--env-file"));
  if (flag("--verbose") && envFiles.length > 0) {
    console.log(`Loaded environment from ${envFiles.map((file) => path.basename(path.dirname(file)) + "/" + path.basename(file)).join(", ")}`);
  }

  if (command === "help" || command === "--help" || command === "-h") {
    printHelp();
    return;
  }

  if (command === "new") {
    const config = await loadConfig(option("--config"));
    const manifest = await createRun(config);
    console.log(`Created bird pipeline run: ${manifest.runId}`);
    console.log(`Manifest: tools/bird-assets/runs/${manifest.runId}/manifest.json`);
    return;
  }

  if (command === "smoke") {
    const config = await loadConfig(option("--config"));
    const runId = await runSmokePipeline(config);
    console.log(`Smoke pipeline completed: ${runId}`);
    console.log(`Review: tools/bird-assets/runs/${runId}/contact-sheets/review.html`);
    console.log(`Atlas: tools/bird-assets/runs/${runId}/exports/bird-atlas.png`);
    return;
  }

  if (command === "doctor") {
    const config = await loadConfig(option("--config"));
    await runCommand("ffmpeg", ["-version"]);
    console.log("[ok] FFmpeg is available");
    console.log(`${process.env.OPENAI_API_KEY ? "[ok]" : "[missing]"} OPENAI_API_KEY`);
    console.log(`${process.env.RUNWAYML_API_SECRET ? "[ok]" : "[missing]"} RUNWAYML_API_SECRET`);
    console.log(`[ok] Config v${config.version}: ${config.states.length} states, ${config.processing.framesPerCycle} frames per cycle`);
    if (!process.env.OPENAI_API_KEY || !process.env.RUNWAYML_API_SECRET) process.exitCode = 1;
    return;
  }

  const runId = await resolveRunId(option("--run"));
  const manifest = await loadManifest(runId);
  const force = flag("--force");
  const stateIds = option("--state")?.split(",").map((value) => value.trim()).filter(Boolean);
  const variantsOption = option("--variants");
  const variants = variantsOption ? Number(variantsOption) : undefined;

  switch (command) {
    case "generate-references":
      await prepareReferences(manifest, { force, stateIds });
      break;
    case "generate-videos":
      await generateVideos(manifest, { force, stateIds, variants });
      break;
    case "generate":
      await prepareReferences(manifest, { force, stateIds });
      await generateVideos(manifest, { force, stateIds, variants });
      break;
    case "process":
      await processVideos(manifest, force);
      break;
    case "review":
      await buildReview(manifest, force);
      break;
    case "approve":
      await approveCandidates(manifest, {
        candidateId: option("--candidate"),
        allFirst: flag("--all-first"),
      });
      break;
    case "atlas":
      await buildAtlas(manifest, {
        allowUnreviewed: flag("--allow-unreviewed"),
        publish: flag("--publish"),
      });
      break;
    case "status":
      printStatus(manifest);
      break;
    default:
      throw new Error(`Unknown bird pipeline command: ${command}`);
  }
}

function option(name: string): string | undefined {
  const index = args.indexOf(name);
  if (index < 0) return undefined;
  const value = args[index + 1];
  if (!value || value.startsWith("--")) throw new Error(`Missing value for ${name}.`);
  return value;
}

function flag(name: string): boolean {
  return args.includes(name);
}

function printStatus(manifest: Awaited<ReturnType<typeof loadManifest>>): void {
  console.log(`Run: ${manifest.runId}${manifest.synthetic ? " (synthetic)" : ""}`);
  console.log(`References: ${manifest.references.length}`);
  console.log(`Videos: ${manifest.videos.length}`);
  console.log(`Processed clips: ${manifest.processedClips.length}`);
  console.log(`Candidates: ${manifest.processedClips.reduce((total, clip) => total + clip.candidates.length, 0)}`);
  for (const [name, step] of Object.entries(manifest.steps)) {
    console.log(`${name}: ${step.status}${step.message ? ` / ${step.message}` : ""}`);
  }
}

function printHelp(): void {
  console.log(`Bird asset pipeline

Usage:
  npm run bird -- new
  npm run bird -- generate-references --run latest
  npm run bird -- generate-videos --run latest
  npm run bird -- process --run latest
  npm run bird -- review --run latest
  npm run bird -- approve --run latest --candidate side-flap-v01-c01
  npm run bird -- atlas --run latest [--publish]

Commands:
  new                  Create an isolated run with a config snapshot.
  generate-references  Use manual state images when present, otherwise OpenAI.
  generate-videos      Generate Runway variants from prepared references.
  generate             Run both paid generation steps.
  process              Extract, matte, stabilize and score loop candidates.
  review               Build contact sheet, looping previews and selection draft.
  approve              Approve one candidate, or use --all-first after review.
  atlas                Build PNG atlas and shader-ready JSON metadata.
  status               Print run progress.
  smoke                Exercise the complete pipeline without API calls.
  doctor               Check local tools, config and provider key availability.

Common options:
  --run <id|latest>     Select a run; defaults to latest.
  --config <path>       Use an alternate config when creating a run.
  --env-file <path>     Load API keys from an external env file.
  --state <id[,id]>     Limit paid generation to selected configured states.
  --variants <count>    Limit Runway attempts per selected state.
  --force               Rebuild outputs for the selected step.
  --verbose             Print which env files were loaded, never their values.
`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});

import fs from "node:fs/promises";
import path from "node:path";
import OpenAI from "openai";
import RunwayML, { TaskFailedError } from "@runwayml/sdk";
import { downloadFile, ensureDir, toDataUri } from "./utils.js";

export async function generateReferenceImage(request: {
  prompt: string;
  outputPath: string;
  model: string;
  size: string;
  quality: string;
}): Promise<void> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is required to generate bird references.");
  const client = new OpenAI({ apiKey });
  const response = await client.images.generate({
    model: request.model,
    prompt: request.prompt,
    size: request.size as never,
    quality: request.quality as never,
    n: 1,
  });
  const first = response.data?.[0];
  if (!first) throw new Error("OpenAI image response did not include data[0].");
  await ensureDir(path.dirname(request.outputPath));
  if (first.b64_json) {
    await fs.writeFile(request.outputPath, Buffer.from(first.b64_json, "base64"));
    return;
  }
  if (first.url) {
    await downloadFile(first.url, request.outputPath);
    return;
  }
  throw new Error("OpenAI image response contained neither b64_json nor url.");
}

export async function generateBirdVideo(request: {
  prompt: string;
  inputImagePath: string;
  outputPath: string;
  model: string;
  ratio: string;
  durationSeconds: number;
  timeoutMs: number;
}): Promise<{ taskId?: string }> {
  const apiKey = process.env.RUNWAYML_API_SECRET;
  if (!apiKey) throw new Error("RUNWAYML_API_SECRET is required to generate bird videos.");
  const runway = new RunwayML({ apiKey });
  const promptImage = await toDataUri(request.inputImagePath);

  try {
    const task = await runway.imageToVideo.create({
      model: request.model as never,
      promptImage,
      promptText: request.prompt,
      ratio: request.ratio as never,
      duration: request.durationSeconds as never,
    }).waitForTaskOutput({ timeout: request.timeoutMs });
    const outputUrl = extractOutputUrl(task);
    await downloadFile(outputUrl, request.outputPath);
    return { taskId: typeof task.id === "string" ? task.id : undefined };
  } catch (error) {
    if (error instanceof TaskFailedError) {
      throw new Error(`Runway task failed: ${JSON.stringify(error.taskDetails)}`);
    }
    throw error;
  }
}

function extractOutputUrl(task: unknown): string {
  const output = (task as { output?: unknown[] }).output?.[0];
  if (typeof output === "string") return output;
  if (output && typeof output === "object" && "url" in output) {
    return String((output as { url: string }).url);
  }
  throw new Error(`Runway task did not include a downloadable output URL: ${JSON.stringify(task)}`);
}

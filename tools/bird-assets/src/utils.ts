import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export async function ensureDir(directory: string): Promise<void> {
  await fs.mkdir(directory, { recursive: true });
}

export async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function readJson<T>(filePath: string): Promise<T> {
  return JSON.parse(await fs.readFile(filePath, "utf8")) as T;
}

export async function writeJson(filePath: string, value: unknown): Promise<void> {
  await ensureDir(path.dirname(filePath));
  await fs.writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

export async function listFiles(directory: string, extensions?: string[]): Promise<string[]> {
  if (!(await fileExists(directory))) return [];
  const entries = await fs.readdir(directory, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(directory, entry.name))
    .filter((filePath) => !extensions || extensions.includes(path.extname(filePath).toLowerCase()))
    .sort();
}

export async function runCommand(command: string, args: string[]): Promise<void> {
  try {
    await execFileAsync(command, args, { maxBuffer: 20 * 1024 * 1024 });
  } catch (error) {
    const detail = error as { stderr?: string; message?: string };
    throw new Error(`${command} failed: ${detail.stderr || detail.message || String(error)}`);
  }
}

export async function downloadFile(url: string, outputPath: string): Promise<void> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Download failed with ${response.status}: ${url}`);
  await ensureDir(path.dirname(outputPath));
  await fs.writeFile(outputPath, Buffer.from(await response.arrayBuffer()));
}

export async function toDataUri(filePath: string): Promise<string> {
  const extension = path.extname(filePath).toLowerCase();
  const mime = extension === ".webp" ? "image/webp" : extension === ".jpg" || extension === ".jpeg" ? "image/jpeg" : "image/png";
  return `data:${mime};base64,${(await fs.readFile(filePath)).toString("base64")}`;
}

export function relativeTo(base: string, filePath: string): string {
  return path.relative(base, filePath).split(path.sep).join("/");
}

export function resolveInside(base: string, relativePath: string): string {
  const resolved = path.resolve(base, relativePath);
  const prefix = `${path.resolve(base)}${path.sep}`;
  if (resolved !== path.resolve(base) && !resolved.startsWith(prefix)) {
    throw new Error(`Path escapes run directory: ${relativePath}`);
  }
  return resolved;
}

export function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

export function nextPowerOfTwo(value: number): number {
  return 2 ** Math.ceil(Math.log2(Math.max(1, value)));
}

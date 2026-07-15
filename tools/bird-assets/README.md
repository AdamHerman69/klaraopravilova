# Bird sprite asset pipeline

Purpose-built offline pipeline for producing small, direction-aware animated bird silhouettes for the flock experiment. It keeps AI generation outside the Next.js runtime and exports one atlas texture plus shader-ready metadata.

The default state set covers:

- side wingbeat, mirrorable for left/right flight;
- flight toward the camera;
- flight away from the camera;
- oblique 30, 60, 120 and 150 degree wingbeats for directional interpolation;
- side glide;
- banking turn, mirrorable for either direction.

## Safety and cost

Normal application builds never execute this tool. `generate-references`, `generate-videos`, and `generate` make paid API calls only when invoked explicitly. `smoke`, `process`, `review`, and `atlas` are local operations.

Secrets are not copied into this repository. The CLI loads `.env.local`, an explicit `--env-file`, `BIRD_PIPELINE_ENV_FILE`, and finally the existing local Fashion Pixies env file when present. Existing environment variables always win.

To select a different key file:

```bash
npm run bird -- new --env-file /absolute/path/to/keys.env
```

Check the local setup without making provider requests:

```bash
npm run bird -- doctor --verbose
```

## First local check

Run the complete pipeline with generated geometric birds and no provider calls:

```bash
npm run bird:smoke
```

The command prints paths to an HTML motion review and the resulting atlas. Smoke runs are written under `tools/bird-assets/runs/` and ignored by Git.

## Production workflow

### 1. Create a run

```bash
npm run bird -- new
```

Every run contains a frozen config snapshot and its own references, videos, processed frames, review files, selection, exports, and provenance manifest.

### 2. Prepare references

Optional manual reference files can be placed in:

```text
tools/bird-assets/inputs/references/
  side-flap.png
  approach-flap.png
  depart-flap.png
  side-glide.png
  side-bank.png
```

Missing state references are generated through OpenAI:

```bash
npm run bird -- generate-references --run latest
```

For the first paid validation, generate only one state:

```bash
npm run bird -- generate-references --run latest --state side-flap
```

The image endpoint uses the model, size, quality and prompts captured in `bird-pipeline.config.json`.
References are normalized to a lightweight 1280 x 720 white-background PNG before they are sent to Runway, keeping the input ratio stable and the data URI below provider upload limits.

### 3. Generate source videos

```bash
npm run bird -- generate-videos --run latest
```

Start with one Runway attempt before producing the full matrix:

```bash
npm run bird -- generate-videos --run latest --state side-flap --variants 1
```

Runway receives one reference and one motion-only prompt for each state. The default config produces one variant per state to keep paid generation deliberate. Existing completed variants are skipped unless `--force` is provided; regenerate only a visibly faulty state.

### 4. Extract and normalize

```bash
npm run bird -- process --run latest
```

This step:

1. extracts frames through FFmpeg;
2. creates an alpha matte against the requested white background;
3. keeps the largest connected subject and removes background noise;
4. normalizes body position and scale;
5. searches multiple cycle lengths;
6. scores loop closure while rejecting effectively static candidates;
7. rotates each exported cycle to a shared wings-up phase anchor.

The light-background matte is intentionally deterministic. If generated footage contains scenery, shadows attached to the subject, or a non-uniform background, regenerate it instead of trying to rescue it automatically.

### 5. Review motion

```bash
npm run bird -- review --run latest
```

Open the printed `contact-sheets/review.html` file. It contains looping MP4 previews and numerical diagnostics. Prefer candidates with:

- stable body position and scale;
- consistent anatomy;
- a believable wingbeat or glide;
- no disappearing wing or tail;
- a clean return from the last frame to the first.

Approve a chosen candidate:

```bash
npm run bird -- approve --run latest --candidate side-flap-v01-c01
```

`--all-first` exists for synthetic tests and quick drafts, but should only be used after visually reviewing every first candidate.

### 6. Export the atlas

```bash
npm run bird -- atlas --run latest
```

Output:

```text
exports/
  bird-atlas.png
  bird-atlas.json
  bird-atlas-manifest.json
```

The JSON contains state, motion, view, mirrorability, playback rate and bottom-left UV coordinates for each frame. The provenance manifest records source prompts, models, clips, processing values and the human selection.

To copy approved exports into the Next.js public directory:

```bash
npm run bird -- atlas --run latest --publish
```

Published files go to `public/experiments/flock/birds/`. Publishing does not modify the flock renderer; that integration remains a separate reviewable change.

## Runtime format

PNG is the review and compatibility master. The configured default is only 32 x 24 pixels per frame with two pixels of gutter, packed into a power-of-two atlas. After the final visual resolution test, the approved atlas can additionally be encoded as KTX2 without changing its metadata or animation model.

The intended renderer is one instanced quad geometry, one material, one atlas texture and per-instance values for state, phase, playback rate, scale and orientation. Animation frame selection belongs in the vertex/fragment shader, not in individual GIF or video decoders.

## Configuration

Edit `bird-pipeline.config.json` before creating a run. A run never reads later config changes; create a new run to preserve reproducibility. Important controls are:

- `variantsPerState`: paid Runway attempts per state; the default is one and retries should target only a faulty state;
- `extractionFps`: source sampling density;
- `framesPerCycle`: frames exported for every runtime loop;
- cycle length range: periods considered by automatic candidate search;
- matte white/black points: alpha extraction against the generated background;
- normalized frame size: working resolution before final atlas downscale;
- atlas cell size and padding: final runtime resolution.

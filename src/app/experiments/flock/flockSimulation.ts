import type { Vector3 } from "three";

export type FlockMode = "boids" | "flow" | "predator";
export type FlockUsageScenarioId =
  | "ambientCursor"
  | "logoHoldMock"
  | "maskMorphMock"
  | "scrollSectionsMock"
  | "transitionBurst"
  | "ctaHoverMock";
export type FlockShapeId =
  | "none"
  | "circle"
  | "bar"
  | "wordMock"
  | "ring"
  | "split";
export type FlockMaskId =
  | "none"
  | "circle"
  | "ring"
  | "bar"
  | "split"
  | "textA"
  | "textB";
export type FlockPresetId =
  | "calm"
  | "tight"
  | "agitated"
  | "wide";
export type InteractionMode = "follow" | "avoid" | "predator";
export type LogoLockMode = "off" | "freeze" | "zeroForce";
export type FormationMode = "fieldGuide" | "targetSpring";

export type FlockPreset = {
  label: string;
  particleCounts: Record<FlockMode, number>;
  speed: number;
  cohesion: number;
  cursorForce: number;
  depthSpread: number;
  macroMotion: number;
};

export type FlockFormationSettings = {
  formationMode: FormationMode;
  formationProgress: number;
  shapeA: FlockShapeId;
  shapeB: FlockShapeId;
  holdStrength: number;
  guideStrength: number;
  tangentFlow: number;
  settleStrength: number;
  morphDurationMs: number;
  edgeEscape: number;
  livingHold: number;
  burstProgress: number;
};

export type FlockMaskSettings = {
  maskA: FlockMaskId;
  maskB: FlockMaskId;
  textA: string;
  textB: string;
  fontWeight: number;
  maskScale: number;
  maskSoftness: number;
};

export type FlockSettings = {
  usageScenario: FlockUsageScenarioId;
  mode: FlockMode;
  preset: FlockPresetId;
  interactionMode: InteractionMode;
  logoLockMode: LogoLockMode;
  locked: boolean;
  settling: boolean;
  formation: FlockFormationSettings;
  mask: FlockMaskSettings;
  particleCount: number;
  cursorForce: number;
  cohesion: number;
  speed: number;
  macroMotion: number;
  depthSpread: number;
  spriteBirds: boolean;
  spriteBirdPercentage: number;
  spriteBirdScale: number;
  spriteWingbeat: number;
  midBirds: boolean;
  paused: boolean;
  debug: boolean;
};

export type FlockMaskTarget = {
  active: boolean;
  id: FlockMaskId;
  points: Float32Array;
  count: number;
  softness: number;
  centroidX: number;
  centroidY: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  grid: Float32Array;
  gridWidth: number;
  gridHeight: number;
};

export type FlockMaskFields = {
  a: FlockMaskTarget;
  b: FlockMaskTarget;
};

export type FlockBuffers = {
  count: number;
  mode: FlockMode;
  preset: FlockPresetId;
  depthSpread: number;
  positions: Float32Array;
  velocities: Float32Array;
  sizes: Float32Array;
  alphas: Float32Array;
  tones: Float32Array;
  wings: Float32Array;
  phases: Float32Array;
  escapes: Float32Array;
};

type Bounds = {
  x: number;
  y: number;
  z: number;
};

type NeighborCandidate = {
  index: number;
  distanceSq: number;
};

type ShapeTarget = {
  active: boolean;
  x: number;
  y: number;
  distance: number;
};

const BASE_BOUNDS: Bounds = {
  x: 30,
  y: 11,
  z: 15,
};

export const FLOCK_PRESETS: Record<FlockPresetId, FlockPreset> = {
  calm: {
    label: "Calm drift",
    particleCounts: {
      boids: 1200,
      flow: 6200,
      predator: 3200,
    },
    speed: 0.75,
    cohesion: 0.55,
    cursorForce: 0.65,
    depthSpread: 0.88,
    macroMotion: 0.55,
  },
  tight: {
    label: "Tight murmuration",
    particleCounts: {
      boids: 1600,
      flow: 12000,
      predator: 4200,
    },
    speed: 1,
    cohesion: 1.15,
    cursorForce: 0.9,
    depthSpread: 0.72,
    macroMotion: 0.95,
  },
  agitated: {
    label: "Agitated cursor",
    particleCounts: {
      boids: 1500,
      flow: 6800,
      predator: 5200,
    },
    speed: 1.22,
    cohesion: 0.85,
    cursorForce: 1.55,
    depthSpread: 0.9,
    macroMotion: 1.25,
  },
  wide: {
    label: "Wide sky",
    particleCounts: {
      boids: 1100,
      flow: 9200,
      predator: 4800,
    },
    speed: 0.88,
    cohesion: 0.45,
    cursorForce: 0.8,
    depthSpread: 1.36,
    macroMotion: 0.75,
  },
};

function seededRandom(seed: number) {
  let value = seed;

  return () => {
    value |= 0;
    value = (value + 0x6d2b79f5) | 0;
    let next = Math.imul(value ^ (value >>> 15), 1 | value);
    next = (next + Math.imul(next ^ (next >>> 7), 61 | next)) ^ next;

    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

function randomBetween(random: () => number, min: number, max: number) {
  return min + (max - min) * random();
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function normalizeLength(x: number, y: number, z: number) {
  return Math.sqrt(x * x + y * y + z * z) || 1;
}

function scaledBounds(depthSpread: number): Bounds {
  return {
    x: BASE_BOUNDS.x * (0.96 + depthSpread * 0.18),
    y: BASE_BOUNDS.y * (0.86 + depthSpread * 0.2),
    z: BASE_BOUNDS.z * depthSpread,
  };
}

export function createFlockBuffers(
  count: number,
  mode: FlockMode,
  preset: FlockPresetId,
  depthSpread: number,
  resetSeed: number,
): FlockBuffers {
  const buffers: FlockBuffers = {
    count,
    mode,
    preset,
    depthSpread,
    positions: new Float32Array(count * 3),
    velocities: new Float32Array(count * 3),
    sizes: new Float32Array(count),
    alphas: new Float32Array(count),
    tones: new Float32Array(count),
    wings: new Float32Array(count),
    phases: new Float32Array(count),
    escapes: new Float32Array(count),
  };

  resetFlock(buffers, resetSeed);

  return buffers;
}

export function resetFlock(buffers: FlockBuffers, resetSeed: number) {
  const random = seededRandom(
    buffers.count * 17 +
      buffers.mode.length * 97 +
      buffers.preset.length * 131 +
      resetSeed * 997,
  );
  const denseMode = buffers.mode !== "boids";
  const bounds = scaledBounds(buffers.depthSpread);
  const ribbonCompression = buffers.preset === "tight" ? 0.66 : 1;
  const wideBoost = buffers.preset === "wide" ? 1.2 : 1;

  for (let index = 0; index < buffers.count; index += 1) {
    const offset = index * 3;
    const band = random() > 0.48 ? 1 : -1;
    const ribbonBias = Math.pow(random(), 1.9);
    const edgeBias = random() < 0.34 ? Math.pow(random(), 0.42) : random();
    const x = randomBetween(random, -bounds.x * 0.78, bounds.x * 0.78);
    const y =
      randomBetween(random, -bounds.y * 0.42, bounds.y * 0.42) *
        ribbonCompression +
      band * ribbonBias * bounds.y * 0.19;
    const z =
      randomBetween(random, -bounds.z, bounds.z) *
      (0.3 + edgeBias * 0.7) *
      wideBoost;

    buffers.positions[offset] = x;
    buffers.positions[offset + 1] = y;
    buffers.positions[offset + 2] = z;

    const angle = randomBetween(random, -0.34, 0.34);
    const speed = randomBetween(
      random,
      denseMode ? 0.045 : 0.068,
      denseMode ? 0.13 : 0.17,
    );

    buffers.velocities[offset] = Math.cos(angle) * speed;
    buffers.velocities[offset + 1] = Math.sin(angle) * speed * 0.62;
    buffers.velocities[offset + 2] = randomBetween(random, -0.042, 0.042);

    const depth01 = clamp((z / bounds.z + 1) * 0.5, 0, 1);
    const farBird = depth01 < 0.64 || random() < 0.72;
    const nearAccent = !farBird && random() > 0.24;

    buffers.sizes[index] = nearAccent
      ? randomBetween(random, 3.1, 4.8)
      : randomBetween(random, 1.5, 3.0);
    buffers.alphas[index] = nearAccent
      ? randomBetween(random, 0.62, 0.92)
      : randomBetween(random, 0.22, 0.62);
    buffers.tones[index] = clamp(
      0.22 + depth01 * 0.62 + (nearAccent ? 0.18 : 0),
      0,
      1,
    );
    buffers.wings[index] = nearAccent || random() > 0.7 ? 1 : 0;
    buffers.phases[index] = randomBetween(random, 0, Math.PI * 2);
    buffers.escapes[index] = random();
  }
}

export function stepFlock(
  buffers: FlockBuffers,
  settings: FlockSettings,
  cursor: Vector3,
  elapsedTime: number,
  dt: number,
  maskFields?: FlockMaskFields,
) {
  if (
    settings.locked &&
    (settings.logoLockMode === "zeroForce" || settings.settling)
  ) {
    stepZeroForceHold(buffers, settings, cursor, elapsedTime, dt, maskFields);
    return;
  }

  if (settings.mode === "boids") {
    stepBoids(buffers, settings, cursor, elapsedTime, dt, maskFields);
    return;
  }

  if (settings.mode === "predator") {
    stepPredator(buffers, settings, cursor, elapsedTime, dt, maskFields);
    return;
  }

  stepFlow(buffers, settings, cursor, elapsedTime, dt, maskFields);
}

function applySoftBounds(
  positions: Float32Array,
  velocityX: number,
  velocityY: number,
  velocityZ: number,
  offset: number,
  settings: FlockSettings,
) {
  const bounds = scaledBounds(settings.depthSpread);
  const x = positions[offset];
  const y = positions[offset + 1];
  const z = positions[offset + 2];
  const normalized =
    (x / bounds.x) * (x / bounds.x) +
    (y / bounds.y) * (y / bounds.y) +
    (z / bounds.z) * (z / bounds.z);

  if (normalized <= 0.82) {
    return [velocityX, velocityY, velocityZ] as const;
  }

  const excess = Math.min(normalized - 0.82, 1.5);
  const pull = excess * 0.018;

  return [
    velocityX - (x / bounds.x) * pull,
    velocityY - (y / bounds.y) * pull * 1.35,
    velocityZ - (z / bounds.z) * pull * 0.95,
  ] as const;
}

function limitVelocity(
  x: number,
  y: number,
  z: number,
  minSpeed: number,
  maxSpeed: number,
) {
  const length = normalizeLength(x, y, z);
  const speed = clamp(length, minSpeed, maxSpeed);
  const scale = speed / length;

  return [x * scale, y * scale, z * scale] as const;
}

function insertClosestCandidate(
  candidates: NeighborCandidate[],
  candidate: NeighborCandidate,
) {
  const maxCandidates = 7;
  let insertAt = candidates.length;

  for (let index = 0; index < candidates.length; index += 1) {
    if (candidate.distanceSq < candidates[index].distanceSq) {
      insertAt = index;
      break;
    }
  }

  if (insertAt >= maxCandidates) {
    return;
  }

  candidates.splice(insertAt, 0, candidate);

  if (candidates.length > maxCandidates) {
    candidates.length = maxCandidates;
  }
}

function macroWave(
  x: number,
  y: number,
  z: number,
  elapsedTime: number,
  settings: FlockSettings,
) {
  const strength = settings.macroMotion;
  const slow = elapsedTime * 0.22;
  const wave = Math.sin(elapsedTime * 0.44 + x * 0.06 + z * 0.08);
  const rotation = 0.0065 * strength;
  const pulse = 0.004 * strength * wave;

  return [
    -y * rotation + x * pulse + Math.sin(slow + z * 0.12) * 0.009 * strength,
    x * rotation * 0.36 + y * pulse + Math.cos(slow + x * 0.05) * 0.006 * strength,
    Math.sin(slow + y * 0.2) * 0.011 * strength - z * pulse * 0.42,
  ] as const;
}

function cursorForce(
  x: number,
  y: number,
  z: number,
  cursor: Vector3,
  settings: FlockSettings,
) {
  const dxToCursor = cursor.x - x;
  const dyToCursor = cursor.y - y;
  const dzToCursor = cursor.z - z;
  const distance = normalizeLength(dxToCursor, dyToCursor, dzToCursor);
  const influence = settings.cursorForce;

  if (settings.interactionMode === "follow") {
    const pull = clamp(distance / 28, 0.03, 0.32) * influence;

    return [
      (dxToCursor / distance) * pull,
      (dyToCursor / distance) * pull,
      (dzToCursor / distance) * pull * 0.42,
    ] as const;
  }

  const dxFromCursor = -dxToCursor;
  const dyFromCursor = -dyToCursor;
  const dzFromCursor = -dzToCursor;

  if (settings.interactionMode === "avoid") {
    const avoidRadius = 10;
    const falloff = clamp(1 - distance / avoidRadius, 0, 1);
    const repel = falloff * falloff * influence * 1.8;

    return [
      (dxFromCursor / distance) * repel,
      (dyFromCursor / distance) * repel,
      (dzFromCursor / distance) * repel * 0.5,
    ] as const;
  }

  const predatorRadius = 11.5;
  const closeFalloff = clamp(1 - distance / predatorRadius, 0, 1);
  const farPull = clamp((distance - predatorRadius) / 24, 0, 0.18);
  const repel = closeFalloff * closeFalloff * influence * 2.25;
  const swirl = closeFalloff * influence * 1.5;

  return [
    (dxFromCursor / distance) * repel -
      (dyFromCursor / distance) * swirl +
      (dxToCursor / distance) * farPull,
    (dyFromCursor / distance) * repel +
      (dxFromCursor / distance) * swirl * 0.78 +
      (dyToCursor / distance) * farPull,
    (dzFromCursor / distance) * repel * 0.45 +
      (dzToCursor / distance) * farPull * 0.35,
  ] as const;
}

function nearestOnSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
) {
  const abx = bx - ax;
  const aby = by - ay;
  const lengthSq = abx * abx + aby * aby || 1;
  const t = clamp(((px - ax) * abx + (py - ay) * aby) / lengthSq, 0, 1);

  return {
    x: ax + abx * t,
    y: ay + aby * t,
  };
}

function lineShapeTarget(
  x: number,
  y: number,
  strokes: Array<[number, number, number, number]>,
): ShapeTarget {
  let bestX = x;
  let bestY = y;
  let bestDistanceSq = Number.POSITIVE_INFINITY;

  for (const [ax, ay, bx, by] of strokes) {
    const target = nearestOnSegment(x, y, ax, ay, bx, by);
    const dx = target.x - x;
    const dy = target.y - y;
    const distanceSq = dx * dx + dy * dy;

    if (distanceSq < bestDistanceSq) {
      bestDistanceSq = distanceSq;
      bestX = target.x;
      bestY = target.y;
    }
  }

  return {
    active: true,
    x: bestX,
    y: bestY,
    distance: Math.sqrt(bestDistanceSq),
  };
}

function shapeTarget(
  shape: FlockShapeId,
  x: number,
  y: number,
  index: number,
  phase: number,
): ShapeTarget {
  if (shape === "none") {
    return {
      active: false,
      x,
      y,
      distance: 0,
    };
  }

  if (shape === "circle") {
    const radius = 7.4;
    const angle = Math.atan2(y, x) + Math.sin(phase + index * 0.017) * 0.08;
    const distance = normalizeLength(x, y, 0);
    const targetRadius = distance > radius ? radius : radius * 0.64;

    return {
      active: true,
      x: Math.cos(angle) * targetRadius,
      y: Math.sin(angle) * targetRadius * 0.74,
      distance: Math.abs(distance - targetRadius),
    };
  }

  if (shape === "ring") {
    const radius = 8.8;
    const angle = Math.atan2(y / 0.72, x);

    return {
      active: true,
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius * 0.72,
      distance: Math.abs(normalizeLength(x, y / 0.72, 0) - radius),
    };
  }

  if (shape === "bar") {
    return {
      active: true,
      x: clamp(x, -13.5, 13.5),
      y: Math.sin(x * 0.22 + phase) * 0.85,
      distance: Math.abs(y),
    };
  }

  if (shape === "split") {
    const side = x < 0 ? -1 : 1;
    const centerX = side * 7.2;
    const dx = x - centerX;
    const dy = y * 1.22;
    const angle = Math.atan2(dy, dx);
    const radius = 4.8;

    return {
      active: true,
      x: centerX + Math.cos(angle) * radius,
      y: Math.sin(angle) * radius * 0.72,
      distance: Math.abs(normalizeLength(dx, dy, 0) - radius),
    };
  }

  const strokes: Array<[number, number, number, number]> = [
    [-12.8, -4.6, -12.8, 4.6],
    [-12.8, -0.4, -8.8, 4.2],
    [-12.4, -0.4, -8.6, -4.2],
    [-6.7, -4.6, -6.7, 4.8],
    [-2.0, -3.6, -2.0, 2.2],
    [-4.8, -3.0, -0.1, 3.0],
    [-4.8, 0.2, -0.2, 0.2],
    [2.4, -4.2, 2.4, 4.0],
    [2.4, 2.5, 5.9, 4.2],
    [8.5, 3.8, 12.0, 0.0],
    [12.0, 0.0, 8.5, -3.8],
    [8.5, -3.8, 5.2, 0.0],
    [5.2, 0.0, 8.5, 3.8],
  ];

  return lineShapeTarget(x, y, strokes);
}

function maskTarget(
  field: FlockMaskTarget | undefined,
  x: number,
  y: number,
  index: number,
  phase: number,
  elapsedTime: number,
  stable: boolean,
): ShapeTarget | null {
  if (!field?.active || field.count <= 0) {
    return null;
  }

  const drift = stable ? 0 : Math.floor(elapsedTime * 4 + phase * 13);
  const sampleIndex =
    Math.abs((index * 2654435761 + drift * 2246822519) | 0) % field.count;
  const sampleOffset = sampleIndex * 2;
  const targetX = field.points[sampleOffset];
  const targetY = field.points[sampleOffset + 1];
  const softness = stable
    ? clamp(field.softness * 0.42, 0.05, 0.18)
    : Math.max(0.15, field.softness);
  const jitterTime = stable ? 0 : elapsedTime;
  const jitterX =
    Math.sin(phase * 1.7 + jitterTime * 0.52 + index * 0.011) * softness;
  const jitterY =
    Math.cos(phase * 1.3 + jitterTime * 0.48 + index * 0.017) *
    softness *
    0.46;
  const dx = targetX + jitterX - x;
  const dy = targetY + jitterY - y;

  return {
    active: true,
    x: targetX + jitterX,
    y: targetY + jitterY,
    distance: Math.sqrt(dx * dx + dy * dy),
  };
}

function maskDensity(field: FlockMaskTarget | undefined, x: number, y: number) {
  if (!field?.active || field.gridWidth <= 0 || field.gridHeight <= 0) {
    return 0;
  }

  const u = (x + 13.5) / 27;
  const v = 1 - (y + 5.6) / 11.2;

  if (u < 0 || u > 1 || v < 0 || v > 1) {
    return 0;
  }

  const gx = clamp(u * (field.gridWidth - 1), 0, field.gridWidth - 1);
  const gy = clamp(v * (field.gridHeight - 1), 0, field.gridHeight - 1);
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const x1 = Math.min(field.gridWidth - 1, x0 + 1);
  const y1 = Math.min(field.gridHeight - 1, y0 + 1);
  const tx = gx - x0;
  const ty = gy - y0;
  const a = field.grid[y0 * field.gridWidth + x0];
  const b = field.grid[y0 * field.gridWidth + x1];
  const c = field.grid[y1 * field.gridWidth + x0];
  const d = field.grid[y1 * field.gridWidth + x1];

  return (
    a * (1 - tx) * (1 - ty) +
    b * tx * (1 - ty) +
    c * (1 - tx) * ty +
    d * tx * ty
  );
}

function fieldGuideForce(
  buffers: FlockBuffers,
  settings: FlockSettings,
  cursor: Vector3,
  index: number,
  x: number,
  y: number,
  z: number,
  elapsedTime: number,
  maskFields?: FlockMaskFields,
) {
  const formation = settings.formation;
  const progress = clamp(formation.formationProgress, 0, 1);
  const phaseA = buffers.phases[index] + elapsedTime * 0.04;
  const phaseB = buffers.phases[index] - elapsedTime * 0.03;
  const shapeA =
    maskTarget(maskFields?.a, x, y, index, phaseA, elapsedTime, true) ??
    shapeTarget(formation.shapeA, x, y, index, phaseA);
  const shapeB =
    maskTarget(maskFields?.b, x, y, index, phaseB, elapsedTime, true) ??
    shapeTarget(formation.shapeB, x, y, index, phaseB);
  const active = shapeA.active || shapeB.active;

  if (!active || (formation.holdStrength <= 0 && formation.guideStrength <= 0)) {
    return [0, 0, 0] as const;
  }

  const fallback = { x, y, distance: 0 };
  const fromTarget = shapeA.active ? shapeA : fallback;
  const toTarget = shapeB.active ? shapeB : fallback;
  const targetX = fromTarget.x + (toTarget.x - fromTarget.x) * progress;
  const targetY = fromTarget.y + (toTarget.y - fromTarget.y) * progress;
  const densityA = maskDensity(maskFields?.a, x, y);
  const densityB = maskDensity(maskFields?.b, x, y);
  const density = densityA + (densityB - densityA) * progress;
  const dx = targetX - x;
  const dy = targetY - y;
  const distance = normalizeLength(dx, dy, 0);
  const inside = clamp(density * 1.8, 0, 1);
  const arrivalBoost = 1 + progress * progress * 1.65;
  const guideStrength =
    formation.guideStrength *
    progress *
    arrivalBoost *
    (0.38 + (1 - inside) * 0.92);
  const holdStrength = formation.holdStrength * (0.34 + inside * 0.34);
  const tangentWave =
    Math.sin(elapsedTime * 0.9 + buffers.phases[index] + index * 0.003) > 0
      ? 1
      : -1;
  const tangentStrength =
    formation.tangentFlow * progress * (0.05 + inside * 0.82);
  const escapeBird = buffers.escapes[index] < formation.edgeEscape;
  const escapeScale = escapeBird ? 0.35 : 1;
  const living =
    formation.livingHold *
    (0.32 + Math.sin(elapsedTime * 1.1 + buffers.phases[index]) * 0.18);
  const holdWaveX =
    Math.sin(elapsedTime * 0.72 + y * 0.18 + buffers.phases[index]) * living;
  const holdWaveY =
    Math.cos(elapsedTime * 0.64 + x * 0.1 + buffers.phases[index]) * living;
  const burst = clamp(formation.burstProgress, 0, 1);
  const outwardLength = normalizeLength(x, y, z);
  const burstScale = burst * burst * 0.22;
  const cursorEscape = escapeBird
    ? cursorForce(x, y, z, cursor, {
        ...settings,
        interactionMode: "avoid",
        cursorForce: Math.max(settings.cursorForce, 0.9),
      })
    : ([0, 0, 0] as const);

  return [
    ((dx / distance) * guideStrength * 0.044 +
      dx * holdStrength * 0.0065 +
      (-dy / distance) * tangentStrength * tangentWave * 0.012 +
      holdWaveX * 0.01) *
      escapeScale +
      cursorEscape[0] * 0.03 +
      (x / outwardLength - y * 0.025) * burstScale,
    ((dy / distance) * guideStrength * 0.044 +
      dy * holdStrength * 0.0065 +
      (dx / distance) * tangentStrength * tangentWave * 0.012 +
      holdWaveY * 0.01) *
      escapeScale +
      cursorEscape[1] * 0.03 +
      (y / outwardLength + x * 0.025) * burstScale,
    (-z * progress * (0.004 + guideStrength * 0.006) +
      cursorEscape[2] * 0.018 +
      (z / outwardLength) * burstScale * 0.45),
  ] as const;
}

function targetSpringFormationForce(
  buffers: FlockBuffers,
  settings: FlockSettings,
  cursor: Vector3,
  index: number,
  x: number,
  y: number,
  z: number,
  elapsedTime: number,
  maskFields?: FlockMaskFields,
) {
  const formation = settings.formation;
  const stableTargets = settings.locked && settings.logoLockMode !== "off";
  const phaseA = stableTargets
    ? buffers.phases[index]
    : buffers.phases[index] + elapsedTime * 0.2;
  const phaseB = stableTargets
    ? buffers.phases[index]
    : buffers.phases[index] - elapsedTime * 0.16;
  const shapeA =
    maskTarget(maskFields?.a, x, y, index, phaseA, elapsedTime, stableTargets) ??
    shapeTarget(formation.shapeA, x, y, index, phaseA);
  const shapeB =
    maskTarget(maskFields?.b, x, y, index, phaseB, elapsedTime, stableTargets) ??
    shapeTarget(formation.shapeB, x, y, index, phaseB);
  const progress = clamp(formation.formationProgress, 0, 1);
  const active = shapeA.active || shapeB.active;

  if (!active || formation.holdStrength <= 0) {
    return [0, 0, 0] as const;
  }

  const fallback = { x, y, distance: 0 };
  const fromTarget = shapeA.active ? shapeA : fallback;
  const toTarget = shapeB.active ? shapeB : fallback;
  const targetX = fromTarget.x + (toTarget.x - fromTarget.x) * progress;
  const targetY = fromTarget.y + (toTarget.y - fromTarget.y) * progress;
  const dx = targetX - x;
  const dy = targetY - y;
  const targetZ = z * (0.72 - progress * 0.28);
  const dz = targetZ - z;
  const escapeBird =
    !stableTargets && buffers.escapes[index] < formation.edgeEscape;
  const escapeScale = escapeBird ? 0.18 : 1;
  const living =
    (stableTargets ? 0 : formation.livingHold) *
    (0.45 + Math.sin(elapsedTime * 1.2 + buffers.phases[index]) * 0.25);
  const holdWaveX = Math.sin(elapsedTime * 0.8 + y * 0.2 + buffers.phases[index]) * living;
  const holdWaveY = Math.cos(elapsedTime * 0.7 + x * 0.12 + buffers.phases[index]) * living;
  const strength = formation.holdStrength * 0.028 * escapeScale;
  const cursorEscape = escapeBird
    ? cursorForce(x, y, z, cursor, {
        ...settings,
        interactionMode: "avoid",
        cursorForce: Math.max(settings.cursorForce, 1.25),
      })
    : ([0, 0, 0] as const);
  const burst = clamp(formation.burstProgress, 0, 1);
  const outwardLength = normalizeLength(x, y, z);
  const burstScale = burst * burst * 0.28;

  return [
    dx * strength + holdWaveX * 0.012 + cursorEscape[0] * 0.045 + (x / outwardLength - y * 0.025) * burstScale,
    dy * strength + holdWaveY * 0.012 + cursorEscape[1] * 0.045 + (y / outwardLength + x * 0.025) * burstScale,
    dz * strength * 0.45 + cursorEscape[2] * 0.025 + (z / outwardLength) * burstScale * 0.55,
  ] as const;
}

function formationForce(
  buffers: FlockBuffers,
  settings: FlockSettings,
  cursor: Vector3,
  index: number,
  x: number,
  y: number,
  z: number,
  elapsedTime: number,
  maskFields?: FlockMaskFields,
) {
  if (
    settings.formation.formationMode === "fieldGuide" &&
    !settings.settling &&
    !(settings.locked && settings.logoLockMode !== "off")
  ) {
    return fieldGuideForce(
      buffers,
      settings,
      cursor,
      index,
      x,
      y,
      z,
      elapsedTime,
      maskFields,
    );
  }

  return targetSpringFormationForce(
    buffers,
    settings,
    cursor,
    index,
    x,
    y,
    z,
    elapsedTime,
    maskFields,
  );
}

function stepZeroForceHold(
  buffers: FlockBuffers,
  settings: FlockSettings,
  cursor: Vector3,
  elapsedTime: number,
  dt: number,
  maskFields?: FlockMaskFields,
) {
  for (let index = 0; index < buffers.count; index += 1) {
    const offset = index * 3;
    const x = buffers.positions[offset];
    const y = buffers.positions[offset + 1];
    const z = buffers.positions[offset + 2];
    let velocityX = buffers.velocities[offset] * 0.58;
    let velocityY = buffers.velocities[offset + 1] * 0.58;
    let velocityZ = buffers.velocities[offset + 2] * 0.58;
    const formation = formationForce(
      buffers,
      {
        ...settings,
        cursorForce: 0,
        macroMotion: 0,
        formation: {
          ...settings.formation,
          formationMode: "targetSpring",
          holdStrength: settings.formation.settleStrength,
          edgeEscape: 0,
          livingHold: 0,
          burstProgress: 0,
        },
      },
      cursor,
      index,
      x,
      y,
      z,
      elapsedTime,
      maskFields,
    );

    velocityX += formation[0] * dt * 60 * 3.2;
    velocityY += formation[1] * dt * 60 * 3.2;
    velocityZ += formation[2] * dt * 60 * 3.2;
    [velocityX, velocityY, velocityZ] = limitVelocity(
      velocityX,
      velocityY,
      velocityZ,
      0,
      0.2,
    );

    buffers.velocities[offset] = velocityX;
    buffers.velocities[offset + 1] = velocityY;
    buffers.velocities[offset + 2] = velocityZ;
    buffers.positions[offset] += velocityX * dt * 60;
    buffers.positions[offset + 1] += velocityY * dt * 60;
    buffers.positions[offset + 2] += velocityZ * dt * 60;
  }
}

function formationMotionScale(settings: FlockSettings) {
  if (
    settings.formation.formationMode !== "fieldGuide" ||
    settings.locked ||
    settings.settling
  ) {
    return 1;
  }

  const progress = clamp(settings.formation.formationProgress, 0, 1);
  const guide = clamp(settings.formation.guideStrength, 0, 1.5);

  return clamp(1 - progress * guide * 0.35, 0.48, 1);
}

function stepBoids(
  buffers: FlockBuffers,
  settings: FlockSettings,
  cursor: Vector3,
  elapsedTime: number,
  dt: number,
  maskFields?: FlockMaskFields,
) {
  const bounds = scaledBounds(settings.depthSpread);
  const grid = new Map<string, number[]>();
  const cellSize = 4.6;
  const neighborRadius = 6.2;
  const separationRadius = 1.65;

  for (let index = 0; index < buffers.count; index += 1) {
    const offset = index * 3;
    const key = gridKey(
      buffers.positions[offset],
      buffers.positions[offset + 1],
      buffers.positions[offset + 2],
      cellSize,
      bounds,
    );
    const cell = grid.get(key);

    if (cell) {
      cell.push(index);
    } else {
      grid.set(key, [index]);
    }
  }

  for (let index = 0; index < buffers.count; index += 1) {
    const offset = index * 3;
    const x = buffers.positions[offset];
    const y = buffers.positions[offset + 1];
    const z = buffers.positions[offset + 2];
    let velocityX = buffers.velocities[offset];
    let velocityY = buffers.velocities[offset + 1];
    let velocityZ = buffers.velocities[offset + 2];
    let separationX = 0;
    let separationY = 0;
    let separationZ = 0;
    let alignmentX = 0;
    let alignmentY = 0;
    let alignmentZ = 0;
    let cohesionX = 0;
    let cohesionY = 0;
    let cohesionZ = 0;
    const candidates: NeighborCandidate[] = [];
    const [cellX, cellY, cellZ] = gridCoords(x, y, z, cellSize, bounds);

    for (let gx = cellX - 1; gx <= cellX + 1; gx += 1) {
      for (let gy = cellY - 1; gy <= cellY + 1; gy += 1) {
        for (let gz = cellZ - 1; gz <= cellZ + 1; gz += 1) {
          const cell = grid.get(`${gx},${gy},${gz}`);

          if (!cell) {
            continue;
          }

          for (const neighborIndex of cell) {
            if (neighborIndex === index) {
              continue;
            }

            const neighborOffset = neighborIndex * 3;
            const dx = buffers.positions[neighborOffset] - x;
            const dy = buffers.positions[neighborOffset + 1] - y;
            const dz = buffers.positions[neighborOffset + 2] - z;
            const distanceSq = dx * dx + dy * dy + dz * dz;

            if (
              distanceSq > neighborRadius * neighborRadius ||
              distanceSq < 0.0001
            ) {
              continue;
            }

            insertClosestCandidate(candidates, {
              index: neighborIndex,
              distanceSq,
            });
          }
        }
      }
    }

    const topologicalCount = candidates.length;

    for (let neighbor = 0; neighbor < topologicalCount; neighbor += 1) {
      const candidate = candidates[neighbor];
      const neighborOffset = candidate.index * 3;
      const dx = buffers.positions[neighborOffset] - x;
      const dy = buffers.positions[neighborOffset + 1] - y;
      const dz = buffers.positions[neighborOffset + 2] - z;
      const distance = Math.sqrt(candidate.distanceSq);

      alignmentX += buffers.velocities[neighborOffset];
      alignmentY += buffers.velocities[neighborOffset + 1];
      alignmentZ += buffers.velocities[neighborOffset + 2];
      cohesionX += buffers.positions[neighborOffset];
      cohesionY += buffers.positions[neighborOffset + 1];
      cohesionZ += buffers.positions[neighborOffset + 2];

      if (distance < separationRadius) {
        const strength = (separationRadius - distance) / separationRadius;
        separationX -= (dx / distance) * strength;
        separationY -= (dy / distance) * strength;
        separationZ -= (dz / distance) * strength;
      }
    }

    if (topologicalCount > 0) {
      const inverseNeighbors = 1 / topologicalCount;
      alignmentX = alignmentX * inverseNeighbors - velocityX;
      alignmentY = alignmentY * inverseNeighbors - velocityY;
      alignmentZ = alignmentZ * inverseNeighbors - velocityZ;
      cohesionX = cohesionX * inverseNeighbors - x;
      cohesionY = cohesionY * inverseNeighbors - y;
      cohesionZ = cohesionZ * inverseNeighbors - z;
    }

    const motionScale = formationMotionScale(settings);
    const cursorSteer = cursorForce(x, y, z, cursor, settings);
    const macro = macroWave(x, y, z, elapsedTime, settings);

    velocityX +=
      (separationX * 0.1 +
        alignmentX * 0.043 +
        cohesionX * 0.0029 * settings.cohesion +
        cursorSteer[0] * 0.03 * motionScale +
        macro[0] * motionScale) *
      dt *
      60;
    velocityY +=
      (separationY * 0.1 +
        alignmentY * 0.043 +
        cohesionY * 0.0029 * settings.cohesion +
        cursorSteer[1] * 0.03 * motionScale +
        macro[1] * motionScale) *
      dt *
      60;
    velocityZ +=
      (separationZ * 0.1 +
        alignmentZ * 0.043 +
        cohesionZ * 0.0029 * settings.cohesion +
        cursorSteer[2] * 0.018 * motionScale +
        macro[2] * motionScale) *
      dt *
      60;

    const formation = formationForce(
      buffers,
      settings,
      cursor,
      index,
      x,
      y,
      z,
      elapsedTime,
      maskFields,
    );
    velocityX += formation[0] * dt * 60;
    velocityY += formation[1] * dt * 60;
    velocityZ += formation[2] * dt * 60;

    [velocityX, velocityY, velocityZ] = applySoftBounds(
      buffers.positions,
      velocityX,
      velocityY,
      velocityZ,
      offset,
      settings,
    );
    [velocityX, velocityY, velocityZ] = limitVelocity(
      velocityX,
      velocityY,
      velocityZ,
      0.04,
      0.25,
    );

    buffers.velocities[offset] = velocityX;
    buffers.velocities[offset + 1] = velocityY;
    buffers.velocities[offset + 2] = velocityZ;
    buffers.positions[offset] += velocityX * dt * 60;
    buffers.positions[offset + 1] += velocityY * dt * 60;
    buffers.positions[offset + 2] += velocityZ * dt * 60;
  }
}

function stepFlow(
  buffers: FlockBuffers,
  settings: FlockSettings,
  cursor: Vector3,
  elapsedTime: number,
  dt: number,
  maskFields?: FlockMaskFields,
) {
  const motionScale = formationMotionScale(settings);
  const strength = (0.014 + settings.cohesion * 0.019) * motionScale;

  for (let index = 0; index < buffers.count; index += 1) {
    const offset = index * 3;
    const x = buffers.positions[offset];
    const y = buffers.positions[offset + 1];
    const z = buffers.positions[offset + 2];
    let velocityX = buffers.velocities[offset];
    let velocityY = buffers.velocities[offset + 1];
    let velocityZ = buffers.velocities[offset + 2];
    const macro = macroWave(x, y, z, elapsedTime, settings);
    const cursorSteer = cursorForce(x, y, z, cursor, settings);
    const flowX =
      Math.sin(y * 0.42 + elapsedTime * 0.76) +
      Math.cos(z * 0.24 - elapsedTime * 0.5) * 0.8;
    const flowY =
      Math.sin(z * 0.32 + x * 0.08 + elapsedTime * 0.58) * 0.66 +
      Math.cos(x * 0.16 + elapsedTime * 0.28) * 0.36;
    const flowZ =
      Math.cos(x * 0.2 - elapsedTime * 0.7) -
      Math.sin(y * 0.23 + elapsedTime * 0.43) * 0.8;

    velocityX +=
      (flowX * strength +
        cursorSteer[0] * 0.018 * motionScale +
        macro[0] * 1.18 * motionScale) *
      dt *
      60;
    velocityY +=
      (flowY * strength +
        cursorSteer[1] * 0.018 * motionScale +
        macro[1] * 1.18 * motionScale) *
      dt *
      60;
    velocityZ +=
      (flowZ * strength * 0.58 +
        cursorSteer[2] * 0.01 * motionScale +
        macro[2] * motionScale) *
      dt *
      60;

    const formation = formationForce(
      buffers,
      settings,
      cursor,
      index,
      x,
      y,
      z,
      elapsedTime,
      maskFields,
    );
    velocityX += formation[0] * dt * 60;
    velocityY += formation[1] * dt * 60;
    velocityZ += formation[2] * dt * 60;

    [velocityX, velocityY, velocityZ] = applySoftBounds(
      buffers.positions,
      velocityX * 0.992,
      velocityY * 0.992,
      velocityZ * 0.992,
      offset,
      settings,
    );
    [velocityX, velocityY, velocityZ] = limitVelocity(
      velocityX,
      velocityY,
      velocityZ,
      0.026,
      0.24,
    );

    buffers.velocities[offset] = velocityX;
    buffers.velocities[offset + 1] = velocityY;
    buffers.velocities[offset + 2] = velocityZ;
    buffers.positions[offset] += velocityX * dt * 60;
    buffers.positions[offset + 1] += velocityY * dt * 60;
    buffers.positions[offset + 2] += velocityZ * dt * 60;
  }
}

function stepPredator(
  buffers: FlockBuffers,
  settings: FlockSettings,
  cursor: Vector3,
  elapsedTime: number,
  dt: number,
  maskFields?: FlockMaskFields,
) {
  for (let index = 0; index < buffers.count; index += 1) {
    const offset = index * 3;
    const x = buffers.positions[offset];
    const y = buffers.positions[offset + 1];
    const z = buffers.positions[offset + 2];
    let velocityX = buffers.velocities[offset];
    let velocityY = buffers.velocities[offset + 1];
    let velocityZ = buffers.velocities[offset + 2];
    const motionScale = formationMotionScale(settings);
    const macro = macroWave(x, y, z, elapsedTime, settings);
    const cursorSteer = cursorForce(x, y, z, cursor, settings);
    const flowX = Math.sin(y * 0.33 + elapsedTime * 0.78) * 0.019;
    const flowY = Math.cos(x * 0.18 + elapsedTime * 0.44) * 0.013;
    const flowZ = Math.sin((x + y) * 0.11 - elapsedTime * 0.62) * 0.013;

    velocityX +=
      (flowX * settings.cohesion * motionScale +
        cursorSteer[0] * 0.07 * motionScale +
        macro[0] * motionScale) *
      dt *
      60;
    velocityY +=
      (flowY * settings.cohesion * motionScale +
        cursorSteer[1] * 0.07 * motionScale +
        macro[1] * motionScale) *
      dt *
      60;
    velocityZ +=
      (flowZ * settings.cohesion * motionScale +
        cursorSteer[2] * 0.042 * motionScale +
        macro[2] * motionScale) *
      dt *
      60;

    const formation = formationForce(
      buffers,
      settings,
      cursor,
      index,
      x,
      y,
      z,
      elapsedTime,
      maskFields,
    );
    velocityX += formation[0] * dt * 60;
    velocityY += formation[1] * dt * 60;
    velocityZ += formation[2] * dt * 60;

    [velocityX, velocityY, velocityZ] = applySoftBounds(
      buffers.positions,
      velocityX * 0.988,
      velocityY * 0.988,
      velocityZ * 0.988,
      offset,
      settings,
    );
    [velocityX, velocityY, velocityZ] = limitVelocity(
      velocityX,
      velocityY,
      velocityZ,
      0.032,
      0.31,
    );

    buffers.velocities[offset] = velocityX;
    buffers.velocities[offset + 1] = velocityY;
    buffers.velocities[offset + 2] = velocityZ;
    buffers.positions[offset] += velocityX * dt * 60;
    buffers.positions[offset + 1] += velocityY * dt * 60;
    buffers.positions[offset + 2] += velocityZ * dt * 60;
  }
}

function gridCoords(
  x: number,
  y: number,
  z: number,
  cellSize: number,
  bounds: Bounds,
) {
  return [
    Math.floor((x + bounds.x) / cellSize),
    Math.floor((y + bounds.y) / cellSize),
    Math.floor((z + bounds.z) / cellSize),
  ] as const;
}

function gridKey(
  x: number,
  y: number,
  z: number,
  cellSize: number,
  bounds: Bounds,
) {
  const [cellX, cellY, cellZ] = gridCoords(x, y, z, cellSize, bounds);

  return `${cellX},${cellY},${cellZ}`;
}

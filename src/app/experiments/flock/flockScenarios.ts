import type {
  FlockFormationSettings,
  FlockMaskId,
  FlockMaskSettings,
  FlockMode,
  FlockPresetId,
  FlockShapeId,
  FlockUsageScenarioId,
  InteractionMode,
} from "./flockSimulation";

export type FlockScenarioConfig = {
  label: string;
  description: string;
  mode: FlockMode;
  preset: FlockPresetId;
  interactionMode: InteractionMode;
  cursorForce: number;
  cohesion: number;
  speed: number;
  macroMotion: number;
  depthSpread: number;
  formation: FlockFormationSettings;
  mask: FlockMaskSettings;
  midBirds: boolean;
  overlay: "none" | "mask" | "morph" | "scroll" | "burst" | "cta";
};

export const SHAPE_LABELS: Record<FlockShapeId, string> = {
  none: "None",
  circle: "Circle",
  bar: "Bar",
  wordMock: "Word mock",
  ring: "Ring",
  split: "Split",
};

export const MASK_LABELS: Record<FlockMaskId, string> = {
  none: "None",
  circle: "Circle",
  ring: "Ring",
  bar: "Bar",
  split: "Split",
  textA: "Text A",
  textB: "Text B",
};

const DEFAULT_MASK: FlockMaskSettings = {
  maskA: "none",
  maskB: "none",
  textA: "klaro",
  textB: "motion",
  fontWeight: 700,
  maskScale: 1,
  maskSoftness: 0.55,
};

export const FLOCK_SCENARIOS: Record<
  FlockUsageScenarioId,
  FlockScenarioConfig
> = {
  ambientCursor: {
    label: "Ambient cursor",
    description: "Subtle background drift with soft cursor attention.",
    mode: "flow",
    preset: "calm",
    interactionMode: "follow",
    cursorForce: 0.38,
    cohesion: 0.48,
    speed: 0.62,
    macroMotion: 0.42,
    depthSpread: 1.28,
    midBirds: true,
    overlay: "none",
    mask: {
      ...DEFAULT_MASK,
    },
    formation: {
      formationProgress: 0,
      shapeA: "none",
      shapeB: "none",
      shapeStrength: 0,
      edgeEscape: 0,
      livingHold: 0.45,
      burstProgress: 0,
    },
  },
  logoHoldMock: {
    label: "Logo hold mock",
    description: "Readable placeholder word shape with living edge escape.",
    mode: "flow",
    preset: "tight",
    interactionMode: "predator",
    cursorForce: 1.15,
    cohesion: 1.08,
    speed: 0.82,
    macroMotion: 0.68,
    depthSpread: 0.62,
    midBirds: true,
    overlay: "mask",
    mask: {
      ...DEFAULT_MASK,
      maskA: "none",
      maskB: "textA",
      maskSoftness: 0.38,
      maskScale: 1.04,
    },
    formation: {
      formationProgress: 1,
      shapeA: "none",
      shapeB: "wordMock",
      shapeStrength: 1.25,
      edgeEscape: 0.16,
      livingHold: 0.72,
      burstProgress: 0,
    },
  },
  maskMorphMock: {
    label: "Mask morph",
    description: "Density-field morph between two procedural masks.",
    mode: "flow",
    preset: "tight",
    interactionMode: "follow",
    cursorForce: 0.72,
    cohesion: 0.9,
    speed: 0.8,
    macroMotion: 0.7,
    depthSpread: 0.75,
    midBirds: true,
    overlay: "morph",
    mask: {
      ...DEFAULT_MASK,
      maskA: "textA",
      maskB: "textB",
      maskSoftness: 0.44,
      maskScale: 1,
    },
    formation: {
      formationProgress: 0.5,
      shapeA: "circle",
      shapeB: "wordMock",
      shapeStrength: 1.08,
      edgeEscape: 0.08,
      livingHold: 0.62,
      burstProgress: 0,
    },
  },
  scrollSectionsMock: {
    label: "Scroll sections",
    description: "Virtual section progress sculpts mass and energy.",
    mode: "flow",
    preset: "wide",
    interactionMode: "follow",
    cursorForce: 0.58,
    cohesion: 0.58,
    speed: 0.78,
    macroMotion: 0.8,
    depthSpread: 1.14,
    midBirds: false,
    overlay: "scroll",
    mask: {
      ...DEFAULT_MASK,
      maskA: "bar",
      maskB: "split",
      maskSoftness: 0.68,
      maskScale: 1,
    },
    formation: {
      formationProgress: 0.35,
      shapeA: "bar",
      shapeB: "split",
      shapeStrength: 0.82,
      edgeEscape: 0.05,
      livingHold: 0.5,
      burstProgress: 0,
    },
  },
  transitionBurst: {
    label: "Transition burst",
    description: "Short outward flight for route/page transitions.",
    mode: "predator",
    preset: "agitated",
    interactionMode: "avoid",
    cursorForce: 1.35,
    cohesion: 0.75,
    speed: 1.18,
    macroMotion: 1.1,
    depthSpread: 1.05,
    midBirds: true,
    overlay: "burst",
    mask: {
      ...DEFAULT_MASK,
      maskA: "circle",
      maskB: "none",
      maskSoftness: 0.75,
    },
    formation: {
      formationProgress: 0.15,
      shapeA: "circle",
      shapeB: "none",
      shapeStrength: 0.42,
      edgeEscape: 0.22,
      livingHold: 0.38,
      burstProgress: 0.8,
    },
  },
  ctaHoverMock: {
    label: "CTA hover mock",
    description: "Local flock attention around a fake CTA zone.",
    mode: "flow",
    preset: "calm",
    interactionMode: "follow",
    cursorForce: 0.95,
    cohesion: 0.7,
    speed: 0.7,
    macroMotion: 0.56,
    depthSpread: 0.95,
    midBirds: true,
    overlay: "cta",
    mask: {
      ...DEFAULT_MASK,
      maskA: "none",
      maskB: "bar",
      maskSoftness: 0.62,
    },
    formation: {
      formationProgress: 0.72,
      shapeA: "none",
      shapeB: "bar",
      shapeStrength: 0.72,
      edgeEscape: 0.12,
      livingHold: 0.58,
      burstProgress: 0,
    },
  },
};

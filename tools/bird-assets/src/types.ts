export type BirdView = "side" | "toward" | "away" | "bank";
export type BirdMotion = "flap" | "glide" | "bank";

export type BirdStateConfig = {
  id: string;
  label: string;
  view: BirdView;
  viewAngleDegrees?: number;
  motion: BirdMotion;
  mirrorable: boolean;
  referencePrompt: string;
  videoPrompt: string;
  defaultFps: number;
};

export type BirdPipelineConfig = {
  version: number;
  generation: {
    imageModel: string;
    imageSize: string;
    imageQuality: string;
    videoModel: string;
    videoRatio: string;
    videoDurationSeconds: number;
    variantsPerState: number;
    requestTimeoutMs: number;
  };
  processing: {
    extractionFps: number;
    analysisWidth: number;
    normalizedWidth: number;
    normalizedHeight: number;
    subjectFill: number;
    matteWhitePoint: number;
    matteBlackPoint: number;
    componentAlphaThreshold: number;
    framesPerCycle: number;
    minCycleFrames: number;
    maxCycleFrames: number;
    candidatesPerClip: number;
  };
  atlas: {
    cellWidth: number;
    cellHeight: number;
    padding: number;
    columns: number;
    powerOfTwo: boolean;
  };
  states: BirdStateConfig[];
};

export type ReferenceAsset = {
  stateId: string;
  path: string;
  source: "manual" | "openai" | "synthetic";
  model?: string;
  prompt: string;
};

export type VideoAsset = {
  id: string;
  stateId: string;
  variant: number;
  path: string;
  source: "runway" | "synthetic";
  model?: string;
  prompt: string;
  taskId?: string;
};

export type CycleCandidate = {
  id: string;
  clipId: string;
  startFrame: number;
  endFrame: number;
  framePaths: string[];
  loopDifference: number;
  motionEnergy: number;
  score: number;
};

export type ProcessedClip = {
  clipId: string;
  frameCount: number;
  rejectedFrameCount: number;
  framePaths: string[];
  candidates: CycleCandidate[];
};

export type RunStep = {
  status: "pending" | "running" | "completed" | "failed";
  updatedAt: string;
  message?: string;
};

export type BirdRunManifest = {
  version: 1;
  runId: string;
  createdAt: string;
  updatedAt: string;
  synthetic: boolean;
  config: BirdPipelineConfig;
  steps: Record<string, RunStep>;
  references: ReferenceAsset[];
  videos: VideoAsset[];
  processedClips: ProcessedClip[];
  exports: Array<{ type: string; path: string; createdAt: string }>;
};

export type BirdSelection = {
  version: 1;
  runId: string;
  selections: Array<{
    clipId: string;
    candidateId: string;
    include: boolean;
    approved: boolean;
    label?: string;
  }>;
};

export type AtlasMetadata = {
  version: 1;
  texture: string;
  textureOrigin: "top-left";
  uvOrigin: "bottom-left";
  width: number;
  height: number;
  cellWidth: number;
  cellHeight: number;
  padding: number;
  framesPerCycle: number;
  variants: Array<{
    id: string;
    stateId: string;
    label: string;
    view: BirdView;
    viewAngleDegrees?: number;
    motion: BirdMotion;
    mirrorable: boolean;
    defaultFps: number;
    frames: Array<{
      x: number;
      y: number;
      width: number;
      height: number;
      u0: number;
      v0: number;
      u1: number;
      v1: number;
    }>;
  }>;
};

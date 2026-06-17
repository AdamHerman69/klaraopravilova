import type {
  FlockMaskFields,
  FlockMaskId,
  FlockMaskSettings,
  FlockMaskTarget,
} from "./flockSimulation";

export type FlockMaskPreview = {
  from: string;
  to: string;
};

export type BuiltFlockMasks = FlockMaskFields & {
  preview: FlockMaskPreview;
};

const CANVAS_WIDTH = 384;
const CANVAS_HEIGHT = 160;
const MAX_SAMPLES = 3600;

const EMPTY_TARGET: FlockMaskTarget = {
  active: false,
  id: "none",
  points: new Float32Array(0),
  count: 0,
  softness: 1,
};

export function emptyFlockMasks(): BuiltFlockMasks {
  return {
    a: EMPTY_TARGET,
    b: EMPTY_TARGET,
    preview: {
      from: "",
      to: "",
    },
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function drawProceduralMask(
  context: CanvasRenderingContext2D,
  id: FlockMaskId,
  scale: number,
) {
  const centerX = CANVAS_WIDTH / 2;
  const centerY = CANVAS_HEIGHT / 2;
  const width = CANVAS_WIDTH * clamp(scale, 0.45, 1.35);
  const height = CANVAS_HEIGHT * clamp(scale, 0.45, 1.35);

  context.fillStyle = "#fff";

  if (id === "circle") {
    context.beginPath();
    context.ellipse(centerX, centerY, width * 0.24, height * 0.36, 0, 0, Math.PI * 2);
    context.fill();
    return;
  }

  if (id === "ring") {
    context.beginPath();
    context.ellipse(centerX, centerY, width * 0.3, height * 0.4, 0, 0, Math.PI * 2);
    context.ellipse(centerX, centerY, width * 0.19, height * 0.25, 0, 0, Math.PI * 2);
    context.fill("evenodd");
    return;
  }

  if (id === "bar") {
    const barWidth = width * 0.66;
    const barHeight = Math.max(18, height * 0.17);

    context.beginPath();
    context.roundRect(
      centerX - barWidth / 2,
      centerY - barHeight / 2,
      barWidth,
      barHeight,
      barHeight / 2,
    );
    context.fill();
    return;
  }

  if (id === "split") {
    const radiusX = width * 0.18;
    const radiusY = height * 0.28;

    context.beginPath();
    context.ellipse(centerX - width * 0.2, centerY, radiusX, radiusY, 0, 0, Math.PI * 2);
    context.ellipse(centerX + width * 0.2, centerY, radiusX, radiusY, 0, 0, Math.PI * 2);
    context.fill();
  }
}

function drawTextMask(
  context: CanvasRenderingContext2D,
  text: string,
  fontWeight: number,
  scale: number,
) {
  const safeText = text.trim() || "klaro";
  const weight = Math.round(clamp(fontWeight, 300, 900));
  const baseSize = 86 * clamp(scale, 0.55, 1.35);

  context.fillStyle = "#fff";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = `${weight} ${baseSize}px Arial, Helvetica, sans-serif`;

  const metrics = context.measureText(safeText);
  const maxWidth = CANVAS_WIDTH * 0.82;
  const fontScale = metrics.width > maxWidth ? maxWidth / metrics.width : 1;

  context.font = `${weight} ${Math.max(32, baseSize * fontScale)}px Arial, Helvetica, sans-serif`;
  context.fillText(safeText, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 3);
}

function drawMaskCanvas(id: FlockMaskId, settings: FlockMaskSettings) {
  const canvas = document.createElement("canvas");
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;
  const context = canvas.getContext("2d");

  if (!context) {
    return null;
  }

  context.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  if (id === "textA") {
    drawTextMask(context, settings.textA, settings.fontWeight, settings.maskScale);
  } else if (id === "textB") {
    drawTextMask(context, settings.textB, settings.fontWeight, settings.maskScale);
  } else if (id !== "none") {
    drawProceduralMask(context, id, settings.maskScale);
  }

  return {
    canvas,
    context,
  };
}

function sampleCanvasMask(
  canvas: HTMLCanvasElement,
  context: CanvasRenderingContext2D,
  id: FlockMaskId,
  softness: number,
): FlockMaskTarget {
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  const candidates: number[] = [];
  const step = 2;

  for (let y = 0; y < canvas.height; y += step) {
    for (let x = 0; x < canvas.width; x += step) {
      const alpha = image.data[(y * canvas.width + x) * 4 + 3];

      if (alpha > 28) {
        candidates.push(x, y, alpha);
      }
    }
  }

  if (candidates.length === 0) {
    return {
      ...EMPTY_TARGET,
      id,
    };
  }

  const candidateCount = candidates.length / 3;
  const sampleCount = Math.min(candidateCount, MAX_SAMPLES);
  const points = new Float32Array(sampleCount * 2);
  const worldWidth = 27;
  const worldHeight = 11.2;
  const stride = Math.max(1, Math.floor(candidateCount / sampleCount));

  for (let index = 0; index < sampleCount; index += 1) {
    const candidateIndex = ((index * stride * 7919) % candidateCount) * 3;
    const x = candidates[candidateIndex];
    const y = candidates[candidateIndex + 1];

    points[index * 2] = (x / canvas.width - 0.5) * worldWidth;
    points[index * 2 + 1] = -(y / canvas.height - 0.5) * worldHeight;
  }

  return {
    active: true,
    id,
    points,
    count: sampleCount,
    softness,
  };
}

function buildTarget(id: FlockMaskId, settings: FlockMaskSettings) {
  if (id === "none") {
    return {
      target: {
        ...EMPTY_TARGET,
        id,
      },
      preview: "",
    };
  }

  const maskCanvas = drawMaskCanvas(id, settings);

  if (!maskCanvas) {
    return {
      target: {
        ...EMPTY_TARGET,
        id,
      },
      preview: "",
    };
  }

  return {
    target: sampleCanvasMask(
      maskCanvas.canvas,
      maskCanvas.context,
      id,
      settings.maskSoftness,
    ),
    preview: maskCanvas.canvas.toDataURL("image/png"),
  };
}

export function buildFlockMasks(settings: FlockMaskSettings): BuiltFlockMasks {
  if (typeof document === "undefined") {
    return emptyFlockMasks();
  }

  const from = buildTarget(settings.maskA, settings);
  const to = buildTarget(settings.maskB, settings);

  return {
    a: from.target,
    b: to.target,
    preview: {
      from: from.preview,
      to: to.preview,
    },
  };
}

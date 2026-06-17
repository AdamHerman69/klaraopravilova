"use client";

import { Canvas } from "@react-three/fiber";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from "react";
import {
  FLOCK_SCENARIOS,
  MASK_LABELS,
  SHAPE_LABELS,
  type FlockScenarioConfig,
} from "./flockScenarios";
import {
  buildFlockMasks,
  emptyFlockMasks,
  type BuiltFlockMasks,
} from "./flockMasks";
import FlockScene from "./FlockScene";
import styles from "./flock.module.css";
import {
  FLOCK_PRESETS,
  type FlockMaskId,
  type FlockMode,
  type FlockPresetId,
  type FlockSettings,
  type FlockShapeId,
  type FlockUsageScenarioId,
  type InteractionMode,
} from "./flockSimulation";

type DeviceTier = "mobile" | "tablet" | "desktop";

type RuntimeStats = {
  fps: number;
  particleCount: number;
};

const MODE_LABELS: Record<FlockMode, string> = {
  boids: "Boids",
  flow: "Flow field",
  predator: "Predator wave",
};

const INTERACTION_LABELS: Record<InteractionMode, string> = {
  follow: "Follow",
  avoid: "Avoid",
  predator: "Predator",
};

const TIER_SCALE: Record<DeviceTier, number> = {
  mobile: 0.38,
  tablet: 0.66,
  desktop: 1,
};

const MODE_MAX: Record<DeviceTier, Record<FlockMode, number>> = {
  mobile: {
    boids: 1200,
    flow: 5000,
    predator: 3200,
  },
  tablet: {
    boids: 2300,
    flow: 8500,
    predator: 5600,
  },
  desktop: {
    boids: 3600,
    flow: 14500,
    predator: 9200,
  },
};

const OVERLAY_CLASSES: Record<FlockScenarioConfig["overlay"], string> = {
  none: "",
  mask: styles.maskOverlay,
  morph: styles.morphOverlay,
  scroll: styles.scrollOverlay,
  burst: styles.burstOverlay,
  cta: styles.ctaOverlay,
};

function getDeviceTier() {
  if (typeof window === "undefined") {
    return "desktop";
  }

  const width = window.innerWidth;
  const denseScreen = window.devicePixelRatio > 2.2;

  if (width < 760 || denseScreen) {
    return "mobile";
  }

  if (width < 1160) {
    return "tablet";
  }

  return "desktop";
}

function scaledPresetCount(
  preset: FlockPresetId,
  mode: FlockMode,
  tier: DeviceTier,
) {
  const baseCount = FLOCK_PRESETS[preset].particleCounts[mode];
  const step = mode === "boids" ? 100 : 500;
  const scaled = Math.round((baseCount * TIER_SCALE[tier]) / step) * step;

  return Math.max(step, Math.min(scaled, MODE_MAX[tier][mode]));
}

function settingsFromScenario(
  scenarioId: FlockUsageScenarioId,
  tier: DeviceTier,
  current?: FlockSettings,
): FlockSettings {
  const scenario = FLOCK_SCENARIOS[scenarioId];

  return {
    usageScenario: scenarioId,
    mode: scenario.mode,
    preset: scenario.preset,
    interactionMode: scenario.interactionMode,
    formation: { ...scenario.formation },
    mask: { ...scenario.mask },
    particleCount: scaledPresetCount(scenario.preset, scenario.mode, tier),
    cursorForce: scenario.cursorForce,
    cohesion: scenario.cohesion,
    speed: scenario.speed,
    macroMotion: scenario.macroMotion,
    depthSpread: scenario.depthSpread,
    midBirds: scenario.midBirds,
    paused: current?.paused ?? false,
    debug: current?.debug ?? false,
  };
}

function settingsForPreset(
  presetId: FlockPresetId,
  mode: FlockMode,
  tier: DeviceTier,
  current: FlockSettings,
): FlockSettings {
  const preset = FLOCK_PRESETS[presetId];

  return {
    ...current,
    mode,
    preset: presetId,
    particleCount: scaledPresetCount(presetId, mode, tier),
    cursorForce: preset.cursorForce,
    cohesion: preset.cohesion,
    speed: preset.speed,
    macroMotion: preset.macroMotion,
    depthSpread: preset.depthSpread,
  };
}

function scenarioOverlayClass(config: FlockScenarioConfig) {
  if (config.overlay === "none") {
    return "";
  }

  return `${styles.scenarioOverlay} ${OVERLAY_CLASSES[config.overlay]}`;
}

export default function FlockExperiment() {
  const animationRef = useRef<number | null>(null);
  const ctaRef = useRef<HTMLButtonElement | null>(null);
  const ctaActiveRef = useRef(false);
  const [deviceTier, setDeviceTier] = useState<DeviceTier>("desktop");
  const [resetSeed, setResetSeed] = useState(0);
  const [maskBuildSeed, setMaskBuildSeed] = useState(0);
  const [builtMasks, setBuiltMasks] = useState<BuiltFlockMasks>(() =>
    emptyFlockMasks(),
  );
  const [copied, setCopied] = useState(false);
  const [stats, setStats] = useState<RuntimeStats>({
    fps: 0,
    particleCount: scaledPresetCount("calm", "flow", "desktop"),
  });
  const [settings, setSettings] = useState<FlockSettings>(() =>
    settingsFromScenario("ambientCursor", "desktop"),
  );

  useEffect(() => {
    const updateTier = () => {
      const nextTier = getDeviceTier();
      setDeviceTier(nextTier);
      setSettings((current) => ({
        ...current,
        particleCount: Math.min(
          current.particleCount,
          scaledPresetCount(current.preset, current.mode, nextTier),
        ),
      }));
    };

    updateTier();
    window.addEventListener("resize", updateTier);

    return () => window.removeEventListener("resize", updateTier);
  }, []);

  useEffect(() => {
    return () => {
      if (animationRef.current !== null) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setBuiltMasks(buildFlockMasks(settings.mask));
    });

    return () => cancelAnimationFrame(frame);
  }, [maskBuildSeed, settings.mask]);

  const currentScenario = FLOCK_SCENARIOS[settings.usageScenario];
  const overlayClassName = scenarioOverlayClass(currentScenario);

  const particleBounds = useMemo(() => {
    return {
      min: settings.mode === "boids" ? 400 : 1000,
      max: MODE_MAX[deviceTier][settings.mode],
      step: settings.mode === "boids" ? 100 : 500,
    };
  }, [deviceTier, settings.mode]);

  const selectScenario = (scenarioId: FlockUsageScenarioId) => {
    if (animationRef.current !== null) {
      cancelAnimationFrame(animationRef.current);
    }

    ctaActiveRef.current = false;
    setSettings((current) =>
      settingsFromScenario(scenarioId, deviceTier, current),
    );
    setCopied(false);
    setMaskBuildSeed((current) => current + 1);
    setResetSeed((current) => current + 1);
  };

  const selectMode = (mode: FlockMode) => {
    setSettings((current) => ({
      ...current,
      mode,
      particleCount: scaledPresetCount(current.preset, mode, deviceTier),
    }));
  };

  const selectPreset = (preset: FlockPresetId) => {
    setSettings((current) =>
      settingsForPreset(preset, current.mode, deviceTier, current),
    );
    setResetSeed((current) => current + 1);
  };

  const animateFormation = (
    duration: number,
    update: (progress: number) => Partial<FlockSettings["formation"]>,
  ) => {
    if (animationRef.current !== null) {
      cancelAnimationFrame(animationRef.current);
    }

    const start = performance.now();

    const tick = (now: number) => {
      const rawProgress = Math.min((now - start) / duration, 1);
      const easedProgress =
        rawProgress < 0.5
          ? 2 * rawProgress * rawProgress
          : 1 - Math.pow(-2 * rawProgress + 2, 2) / 2;

      setSettings((current) => ({
        ...current,
        formation: {
          ...current.formation,
          ...update(easedProgress),
        },
      }));

      if (rawProgress < 1) {
        animationRef.current = requestAnimationFrame(tick);
      }
    };

    animationRef.current = requestAnimationFrame(tick);
  };

  const playScenario = () => {
    if (settings.usageScenario === "logoHoldMock") {
      setSettings((current) => ({
        ...current,
        formation: { ...current.formation, formationProgress: 0 },
      }));
      animateFormation(2600, (progress) => ({
        formationProgress: progress,
        burstProgress: 0,
      }));
      return;
    }

    if (settings.usageScenario === "maskMorphMock") {
      setSettings((current) => ({
        ...current,
        formation: { ...current.formation, formationProgress: 0 },
      }));
      animateFormation(3600, (progress) => ({
        formationProgress: progress,
      }));
      return;
    }

    if (settings.usageScenario === "scrollSectionsMock") {
      animateFormation(4200, (progress) => ({
        formationProgress: progress,
        shapeStrength: 0.55 + progress * 0.55,
      }));
      return;
    }

    if (settings.usageScenario === "transitionBurst") {
      animateFormation(1800, (progress) => ({
        burstProgress: Math.sin(progress * Math.PI),
        formationProgress: 0.25 + progress * 0.15,
      }));
      return;
    }

    if (settings.usageScenario === "ctaHoverMock") {
      animateFormation(1400, (progress) => ({
        formationProgress: 0.72 + Math.sin(progress * Math.PI) * 0.2,
        burstProgress: Math.sin(progress * Math.PI) * 0.24,
      }));
      return;
    }

    animateFormation(1800, (progress) => ({
      burstProgress: Math.sin(progress * Math.PI) * 0.08,
    }));
  };

  const playMorph = () => {
    setSettings((current) => ({
      ...current,
      formation: { ...current.formation, formationProgress: 0 },
    }));
    animateFormation(3600, (progress) => ({
      formationProgress: progress,
      burstProgress: Math.sin(progress * Math.PI) * 0.05,
    }));
  };

  const buildMasks = () => {
    setMaskBuildSeed((current) => current + 1);
    setResetSeed((current) => current + 1);
  };

  const swapMasks = () => {
    setSettings((current) => ({
      ...current,
      mask: {
        ...current.mask,
        maskA: current.mask.maskB,
        maskB: current.mask.maskA,
      },
      formation: {
        ...current.formation,
        formationProgress: 0,
      },
    }));
    setMaskBuildSeed((current) => current + 1);
  };

  const copySettings = async () => {
    const settingsJson = JSON.stringify(settings, null, 2);
    let copiedToClipboard = false;

    if (navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(settingsJson);
        copiedToClipboard = true;
      } catch {
        copiedToClipboard = false;
      }
    }

    if (!copiedToClipboard) {
      const textarea = document.createElement("textarea");
      textarea.value = settingsJson;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      textarea.remove();
    }

    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  const handleCtaHover = (active: boolean) => {
    if (settings.usageScenario !== "ctaHoverMock") {
      ctaActiveRef.current = false;
      return;
    }

    if (ctaActiveRef.current === active) {
      return;
    }

    ctaActiveRef.current = active;
    setSettings((current) => ({
      ...current,
      cursorForce: active ? 1.25 : currentScenario.cursorForce,
      formation: {
        ...current.formation,
        formationProgress: active ? 0.94 : currentScenario.formation.formationProgress,
        shapeStrength: active ? 1.05 : currentScenario.formation.shapeStrength,
        burstProgress: active ? 0.18 : 0,
      },
    }));
  };

  const handleScenarioPointerMove = (
    event: MouseEvent<HTMLElement> | PointerEvent<HTMLElement>,
  ) => {
    if (settings.usageScenario !== "ctaHoverMock") {
      return;
    }

    const rect = ctaRef.current?.getBoundingClientRect();

    if (!rect) {
      return;
    }

    handleCtaHover(
      event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom,
    );
  };

  return (
    <main
      className={styles.page}
      onMouseMove={handleScenarioPointerMove}
      onPointerMove={handleScenarioPointerMove}
    >
      <div className={styles.skyGlow} />
      <div className={styles.cloudNoise} />
      {overlayClassName ? (
        <div aria-hidden="true" className={overlayClassName}>
          <span />
          <span />
          <span />
        </div>
      ) : null}
      {builtMasks.preview.from || builtMasks.preview.to ? (
        <div aria-hidden="true" className={styles.maskPreview}>
          {builtMasks.preview.from ? (
            <span
              className={styles.maskPreviewImage}
              style={{ backgroundImage: `url(${builtMasks.preview.from})` }}
            />
          ) : null}
          {builtMasks.preview.to ? (
            <span
              className={styles.maskPreviewImage}
              style={{ backgroundImage: `url(${builtMasks.preview.to})` }}
            />
          ) : null}
        </div>
      ) : null}
      {settings.usageScenario === "ctaHoverMock" ? (
        <button
          className={styles.fakeCta}
          onBlur={() => handleCtaHover(false)}
          onFocus={() => handleCtaHover(true)}
          onMouseEnter={() => handleCtaHover(true)}
          onMouseLeave={() => handleCtaHover(false)}
          onMouseMove={() => handleCtaHover(true)}
          onPointerDown={() => handleCtaHover(true)}
          onPointerEnter={() => handleCtaHover(true)}
          onPointerLeave={() => handleCtaHover(false)}
          onPointerMove={() => handleCtaHover(true)}
          ref={ctaRef}
          type="button"
        >
          Explore idea
        </button>
      ) : null}
      <Canvas
        className={styles.canvas}
        camera={{ position: [0, 0, 34], fov: 45, near: 0.1, far: 180 }}
        dpr={[1, 1.75]}
        gl={{
          alpha: true,
          antialias: true,
          powerPreference: "high-performance",
        }}
        fallback={
          <div className={styles.fallback}>
            WebGL is not available in this browser.
          </div>
        }
      >
        <FlockScene
          maskFields={builtMasks}
          onStats={setStats}
          resetSeed={resetSeed}
          settings={settings}
        />
      </Canvas>

      <section className={styles.panel} aria-label="Flock controls">
        <div className={styles.groupLabel}>Usage</div>
        <div className={styles.usageTabs}>
          {(Object.keys(FLOCK_SCENARIOS) as FlockUsageScenarioId[]).map(
            (scenarioId) => (
              <button
                className={
                  settings.usageScenario === scenarioId
                    ? styles.activeTab
                    : ""
                }
                key={scenarioId}
                onClick={() => selectScenario(scenarioId)}
                type="button"
              >
                {FLOCK_SCENARIOS[scenarioId].label}
              </button>
            ),
          )}
        </div>
        <p className={styles.scenarioNote}>{currentScenario.description}</p>

        <div className={styles.groupLabel}>Mode</div>
        <div className={styles.modeTabs}>
          {(Object.keys(MODE_LABELS) as FlockMode[]).map((mode) => (
            <button
              className={settings.mode === mode ? styles.activeTab : ""}
              key={mode}
              onClick={() => selectMode(mode)}
              type="button"
            >
              {MODE_LABELS[mode]}
            </button>
          ))}
        </div>

        <div className={styles.groupLabel}>Preset</div>
        <div className={styles.presetTabs}>
          {(Object.keys(FLOCK_PRESETS) as FlockPresetId[]).map((preset) => (
            <button
              className={settings.preset === preset ? styles.activeTab : ""}
              key={preset}
              onClick={() => selectPreset(preset)}
              type="button"
            >
              {FLOCK_PRESETS[preset].label}
            </button>
          ))}
        </div>

        <div className={styles.groupLabel}>Interaction</div>
        <div className={styles.interactionTabs}>
          {(Object.keys(INTERACTION_LABELS) as InteractionMode[]).map(
            (interactionMode) => (
              <button
                className={
                  settings.interactionMode === interactionMode
                    ? styles.activeTab
                    : ""
                }
                key={interactionMode}
                onClick={() =>
                  setSettings((current) => ({
                    ...current,
                    interactionMode,
                  }))
                }
                type="button"
              >
                {INTERACTION_LABELS[interactionMode]}
              </button>
            ),
          )}
        </div>

        <div className={styles.groupLabel}>Masks</div>
        <div className={styles.shapeRow}>
          <label>
            <span>From mask</span>
            <select
              onChange={(event) =>
                setSettings((current) => ({
                  ...current,
                  mask: {
                    ...current.mask,
                    maskA: event.target.value as FlockMaskId,
                  },
                }))
              }
              value={settings.mask.maskA}
            >
              {(Object.keys(MASK_LABELS) as FlockMaskId[]).map((mask) => (
                <option key={mask} value={mask}>
                  {MASK_LABELS[mask]}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>To mask</span>
            <select
              onChange={(event) =>
                setSettings((current) => ({
                  ...current,
                  mask: {
                    ...current.mask,
                    maskB: event.target.value as FlockMaskId,
                  },
                }))
              }
              value={settings.mask.maskB}
            >
              {(Object.keys(MASK_LABELS) as FlockMaskId[]).map((mask) => (
                <option key={mask} value={mask}>
                  {MASK_LABELS[mask]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className={styles.textRow}>
          <label>
            <span>Text A</span>
            <input
              onChange={(event) =>
                setSettings((current) => ({
                  ...current,
                  mask: {
                    ...current.mask,
                    textA: event.target.value,
                  },
                }))
              }
              spellCheck={false}
              type="text"
              value={settings.mask.textA}
            />
          </label>
          <label>
            <span>Text B</span>
            <input
              onChange={(event) =>
                setSettings((current) => ({
                  ...current,
                  mask: {
                    ...current.mask,
                    textB: event.target.value,
                  },
                }))
              }
              spellCheck={false}
              type="text"
              value={settings.mask.textB}
            />
          </label>
        </div>

        <div className={styles.actionRow}>
          <button onClick={buildMasks} type="button">
            Build masks
          </button>
          <button onClick={swapMasks} type="button">
            Swap masks
          </button>
          <button onClick={playMorph} type="button">
            Play morph
          </button>
        </div>

        <div className={styles.shapeRow}>
          <label>
            <span>Shape A</span>
            <select
              onChange={(event) =>
                setSettings((current) => ({
                  ...current,
                  formation: {
                    ...current.formation,
                    shapeA: event.target.value as FlockShapeId,
                  },
                }))
              }
              value={settings.formation.shapeA}
            >
              {(Object.keys(SHAPE_LABELS) as FlockShapeId[]).map((shape) => (
                <option key={shape} value={shape}>
                  {SHAPE_LABELS[shape]}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Shape B</span>
            <select
              onChange={(event) =>
                setSettings((current) => ({
                  ...current,
                  formation: {
                    ...current.formation,
                    shapeB: event.target.value as FlockShapeId,
                  },
                }))
              }
              value={settings.formation.shapeB}
            >
              {(Object.keys(SHAPE_LABELS) as FlockShapeId[]).map((shape) => (
                <option key={shape} value={shape}>
                  {SHAPE_LABELS[shape]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className={styles.control}>
          <span>Formation</span>
          <output>{settings.formation.formationProgress.toFixed(2)}</output>
          <input
            max="1"
            min="0"
            onChange={(event) =>
              setSettings((current) => ({
                ...current,
                formation: {
                  ...current.formation,
                  formationProgress: Number(event.target.value),
                },
              }))
            }
            step="0.01"
            type="range"
            value={settings.formation.formationProgress}
          />
        </label>

        <label className={styles.control}>
          <span>Hold</span>
          <output>{settings.formation.shapeStrength.toFixed(1)}</output>
          <input
            max="1.8"
            min="0"
            onChange={(event) =>
              setSettings((current) => ({
                ...current,
                formation: {
                  ...current.formation,
                  shapeStrength: Number(event.target.value),
                },
              }))
            }
            step="0.1"
            type="range"
            value={settings.formation.shapeStrength}
          />
        </label>

        <label className={styles.control}>
          <span>Escape</span>
          <output>{settings.formation.edgeEscape.toFixed(2)}</output>
          <input
            max="0.5"
            min="0"
            onChange={(event) =>
              setSettings((current) => ({
                ...current,
                formation: {
                  ...current.formation,
                  edgeEscape: Number(event.target.value),
                },
              }))
            }
            step="0.01"
            type="range"
            value={settings.formation.edgeEscape}
          />
        </label>

        <label className={styles.control}>
          <span>Burst</span>
          <output>{settings.formation.burstProgress.toFixed(2)}</output>
          <input
            max="1"
            min="0"
            onChange={(event) =>
              setSettings((current) => ({
                ...current,
                formation: {
                  ...current.formation,
                  burstProgress: Number(event.target.value),
                },
              }))
            }
            step="0.01"
            type="range"
            value={settings.formation.burstProgress}
          />
        </label>

        <label className={styles.control}>
          <span>Living hold</span>
          <output>{settings.formation.livingHold.toFixed(2)}</output>
          <input
            max="1.4"
            min="0"
            onChange={(event) =>
              setSettings((current) => ({
                ...current,
                formation: {
                  ...current.formation,
                  livingHold: Number(event.target.value),
                },
              }))
            }
            step="0.05"
            type="range"
            value={settings.formation.livingHold}
          />
        </label>

        <label className={styles.control}>
          <span>Mask scale</span>
          <output>{settings.mask.maskScale.toFixed(2)}</output>
          <input
            max="1.35"
            min="0.55"
            onChange={(event) =>
              setSettings((current) => ({
                ...current,
                mask: {
                  ...current.mask,
                  maskScale: Number(event.target.value),
                },
              }))
            }
            step="0.05"
            type="range"
            value={settings.mask.maskScale}
          />
        </label>

        <label className={styles.control}>
          <span>Mask softness</span>
          <output>{settings.mask.maskSoftness.toFixed(2)}</output>
          <input
            max="1.4"
            min="0.15"
            onChange={(event) =>
              setSettings((current) => ({
                ...current,
                mask: {
                  ...current.mask,
                  maskSoftness: Number(event.target.value),
                },
              }))
            }
            step="0.05"
            type="range"
            value={settings.mask.maskSoftness}
          />
        </label>

        <label className={styles.control}>
          <span>Font weight</span>
          <output>{settings.mask.fontWeight}</output>
          <input
            max="900"
            min="300"
            onChange={(event) =>
              setSettings((current) => ({
                ...current,
                mask: {
                  ...current.mask,
                  fontWeight: Number(event.target.value),
                },
              }))
            }
            step="50"
            type="range"
            value={settings.mask.fontWeight}
          />
        </label>

        <label className={styles.control}>
          <span>Particles</span>
          <output>{settings.particleCount.toLocaleString("cs-CZ")}</output>
          <input
            max={particleBounds.max}
            min={particleBounds.min}
            onChange={(event) =>
              setSettings((current) => ({
                ...current,
                particleCount: Number(event.target.value),
              }))
            }
            step={particleBounds.step}
            type="range"
            value={settings.particleCount}
          />
        </label>

        <label className={styles.control}>
          <span>Cursor force</span>
          <output>{settings.cursorForce.toFixed(1)}</output>
          <input
            max="2.5"
            min="0"
            onChange={(event) =>
              setSettings((current) => ({
                ...current,
                cursorForce: Number(event.target.value),
              }))
            }
            step="0.1"
            type="range"
            value={settings.cursorForce}
          />
        </label>

        <label className={styles.control}>
          <span>{settings.mode === "boids" ? "Cohesion" : "Flow strength"}</span>
          <output>{settings.cohesion.toFixed(1)}</output>
          <input
            max="1.6"
            min="0"
            onChange={(event) =>
              setSettings((current) => ({
                ...current,
                cohesion: Number(event.target.value),
              }))
            }
            step="0.1"
            type="range"
            value={settings.cohesion}
          />
        </label>

        <label className={styles.control}>
          <span>Macro motion</span>
          <output>{settings.macroMotion.toFixed(1)}</output>
          <input
            max="1.8"
            min="0"
            onChange={(event) =>
              setSettings((current) => ({
                ...current,
                macroMotion: Number(event.target.value),
              }))
            }
            step="0.1"
            type="range"
            value={settings.macroMotion}
          />
        </label>

        <label className={styles.control}>
          <span>Depth spread</span>
          <output>{settings.depthSpread.toFixed(1)}</output>
          <input
            max="1.8"
            min="0.45"
            onChange={(event) =>
              setSettings((current) => ({
                ...current,
                depthSpread: Number(event.target.value),
              }))
            }
            step="0.05"
            type="range"
            value={settings.depthSpread}
          />
        </label>

        <label className={styles.control}>
          <span>Speed</span>
          <output>{settings.speed.toFixed(1)}</output>
          <input
            max="1.8"
            min="0.2"
            onChange={(event) =>
              setSettings((current) => ({
                ...current,
                speed: Number(event.target.value),
              }))
            }
            step="0.1"
            type="range"
            value={settings.speed}
          />
        </label>

        <div className={styles.actionRow}>
          <button onClick={playScenario} type="button">
            Play scenario
          </button>
          <button
            onClick={() => setResetSeed((current) => current + 1)}
            type="button"
          >
            Reset flock
          </button>
          <button onClick={copySettings} type="button">
            {copied ? "Copied" : "Copy JSON"}
          </button>
          <label>
            <input
              checked={settings.midBirds}
              onChange={(event) =>
                setSettings((current) => ({
                  ...current,
                  midBirds: event.target.checked,
                }))
              }
              type="checkbox"
            />
            Mid birds
          </label>
          <label>
            <input
              checked={settings.paused}
              onChange={(event) =>
                setSettings((current) => ({
                  ...current,
                  paused: event.target.checked,
                }))
              }
              type="checkbox"
            />
            Pause
          </label>
          <label>
            <input
              checked={settings.debug}
              onChange={(event) =>
                setSettings((current) => ({
                  ...current,
                  debug: event.target.checked,
                }))
              }
              type="checkbox"
            />
            Debug
          </label>
        </div>

        <div className={styles.stats} aria-live="polite">
          <span>{stats.fps} fps</span>
          <span>{stats.particleCount.toLocaleString("cs-CZ")} birds</span>
          <span>{settings.usageScenario}</span>
          <span>{settings.mode}</span>
          <span>{FLOCK_PRESETS[settings.preset].label}</span>
          <span>
            {settings.mask.maskA} to {settings.mask.maskB}
          </span>
          <span>{settings.formation.formationProgress.toFixed(2)}</span>
          <span>{deviceTier}</span>
        </div>
      </section>
    </main>
  );
}

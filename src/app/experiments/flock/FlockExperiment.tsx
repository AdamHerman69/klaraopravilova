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
  type FormationMode,
  type FlockMaskId,
  type FlockMode,
  type FlockPresetId,
  type FlockSettings,
  type FlockShapeId,
  type FlockUsageScenarioId,
  type InteractionMode,
  type LogoLockMode,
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

const LOGO_LOCK_LABELS: Record<LogoLockMode, string> = {
  off: "Off",
  freeze: "Freeze",
  zeroForce: "Zero-force",
};

const FORMATION_MODE_LABELS: Record<FormationMode, string> = {
  fieldGuide: "Field guide",
  targetSpring: "Target spring",
};

const TOOLTIP = {
  usage: "Scenario loads a useful starting composition for a concrete website use case.",
  masks:
    "Masks define the source and destination density fields. Use Text A/B for temporary logo-like tests.",
  logoLock:
    "Logo lock is for readability tests: Freeze stops simulation, Zero-force keeps only mask attraction.",
  motion:
    "Core motion controls. Formation decides morph progress; Particles changes flock density.",
  advanced:
    "Advanced exposes the experimental physics and rendering knobs behind the simple workflow.",
  playMorph:
    "Animate with low Hold and soft Guide, so the flock moves toward the mask without snapping to it.",
  playLock:
    "Run a natural field-guide morph, then settle into the To mask and apply the selected Logo lock mode.",
  applyLogo:
    "Set values for a low-hold text-logo test: natural guide morph first, final lock only at the end.",
  unlock: "Release Logo lock and resume the normal flock simulation.",
  buildMasks: "Rebuild canvas masks after changing text, weight, scale, or softness.",
  swapMasks: "Swap From and To masks and restart morph progress at 0.",
  resetFlock: "Regenerate particle positions with the current settings.",
  copyJson: "Copy the full current lab configuration as JSON.",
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
    logoLockMode: current?.logoLockMode ?? "off",
    locked: false,
    settling: false,
    formation: { ...scenario.formation },
    mask: { ...scenario.mask },
    particleCount: scaledPresetCount(scenario.preset, scenario.mode, tier),
    cursorForce: scenario.cursorForce,
    cohesion: scenario.cohesion,
    speed: scenario.speed,
    macroMotion: scenario.macroMotion,
    depthSpread: scenario.depthSpread,
    spriteBirds: current?.spriteBirds ?? true,
    spriteBirdPercentage: current?.spriteBirdPercentage ?? 0.5,
    spriteBirdScale: current?.spriteBirdScale ?? 0.3,
    spriteWingbeat: current?.spriteWingbeat ?? 2.5,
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
  const settleTimeoutRef = useRef<number | null>(null);
  const ctaRef = useRef<HTMLButtonElement | null>(null);
  const ctaActiveRef = useRef(false);
  const [deviceTier, setDeviceTier] = useState<DeviceTier>("desktop");
  const [resetSeed, setResetSeed] = useState(0);
  const [maskBuildSeed, setMaskBuildSeed] = useState(0);
  const [builtMasks, setBuiltMasks] = useState<BuiltFlockMasks>(() =>
    emptyFlockMasks(),
  );
  const [copied, setCopied] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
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

      if (settleTimeoutRef.current !== null) {
        window.clearTimeout(settleTimeoutRef.current);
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

    if (settleTimeoutRef.current !== null) {
      window.clearTimeout(settleTimeoutRef.current);
      settleTimeoutRef.current = null;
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
    onComplete?: () => void,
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
      } else {
        animationRef.current = null;
        onComplete?.();
      }
    };

    animationRef.current = requestAnimationFrame(tick);
  };

  const playScenario = () => {
    if (settleTimeoutRef.current !== null) {
      window.clearTimeout(settleTimeoutRef.current);
      settleTimeoutRef.current = null;
    }

    setSettings((current) => ({
      ...current,
      locked: false,
      settling: false,
    }));

    if (settings.usageScenario === "logoHoldMock") {
      setSettings((current) => ({
        ...current,
        locked: false,
        formation: { ...current.formation, formationProgress: 0 },
      }));
      animateFormation(settings.formation.morphDurationMs, (progress) => ({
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
      animateFormation(settings.formation.morphDurationMs, (progress) => ({
        formationProgress: progress,
      }));
      return;
    }

    if (settings.usageScenario === "scrollSectionsMock") {
      animateFormation(4200, (progress) => ({
        formationProgress: progress,
        guideStrength: 0.28 + progress * 0.28,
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
    if (settleTimeoutRef.current !== null) {
      window.clearTimeout(settleTimeoutRef.current);
      settleTimeoutRef.current = null;
    }

    setSettings((current) => ({
      ...current,
      locked: false,
      settling: false,
      formation: {
        ...current.formation,
        formationMode: "fieldGuide",
        formationProgress: 0,
      },
    }));
    animateFormation(
      settings.formation.morphDurationMs,
      (progress) => ({
        formationProgress: progress,
        burstProgress: Math.sin(progress * Math.PI) * 0.035,
      }),
    );
  };

  const playMorphAndLock = () => {
    if (settleTimeoutRef.current !== null) {
      window.clearTimeout(settleTimeoutRef.current);
      settleTimeoutRef.current = null;
    }

    setSettings((current) => ({
      ...current,
      locked: false,
      settling: false,
      formation: {
        ...current.formation,
        formationMode: "fieldGuide",
        formationProgress: 0,
      },
    }));
    animateFormation(
      settings.formation.morphDurationMs,
      (progress) => ({
        formationProgress: progress,
        burstProgress: Math.sin(progress * Math.PI) * 0.035,
      }),
      () => {
        setSettings((current) => ({
          ...current,
          locked: current.logoLockMode !== "off",
          settling:
            current.logoLockMode === "freeze" ||
            current.logoLockMode === "zeroForce",
          formation: {
            ...current.formation,
            formationProgress: 1,
            burstProgress: 0,
          },
        }));

        settleTimeoutRef.current = window.setTimeout(() => {
          setSettings((current) => ({
            ...current,
            settling: false,
          }));
          settleTimeoutRef.current = null;
        }, 2800);
      },
    );
  };

  const applyLogoTestDefaults = () => {
    if (animationRef.current !== null) {
      cancelAnimationFrame(animationRef.current);
    }

    if (settleTimeoutRef.current !== null) {
      window.clearTimeout(settleTimeoutRef.current);
      settleTimeoutRef.current = null;
    }

    setSettings((current) => ({
      ...current,
      usageScenario: "logoHoldMock",
      mode: "flow",
      preset: "tight",
      interactionMode: "follow",
      logoLockMode:
        current.logoLockMode === "off" ? "freeze" : current.logoLockMode,
      locked: false,
      settling: false,
      cursorForce: 0,
      cohesion: 0.72,
      speed: 0.76,
      macroMotion: 0.32,
      depthSpread: 0.62,
      spriteBirds: false,
      midBirds: false,
      mask: {
        ...current.mask,
        maskA: "none",
        maskB: "textA",
        textA: current.mask.textA || "klaro",
        textB: current.mask.textB || "motion",
        maskSoftness: 0.22,
        maskScale: 1.08,
      },
      formation: {
        ...current.formation,
        formationMode: "fieldGuide",
        formationProgress: 0,
        shapeA: "none",
        shapeB: "wordMock",
        holdStrength: 0.12,
        guideStrength: 0.5,
        tangentFlow: 0.58,
        settleStrength: 1.55,
        morphDurationMs: 10000,
        edgeEscape: 0,
        livingHold: 0.2,
        burstProgress: 0,
      },
    }));
    setMaskBuildSeed((current) => current + 1);
  };

  const unlockLogo = () => {
    if (settleTimeoutRef.current !== null) {
      window.clearTimeout(settleTimeoutRef.current);
      settleTimeoutRef.current = null;
    }

    setSettings((current) => ({
      ...current,
      locked: false,
      settling: false,
      logoLockMode: "off",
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
        holdStrength: active ? 1.05 : currentScenario.formation.holdStrength,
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
      {overlayClassName && !settings.locked ? (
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
        <div className={styles.sectionHeader}>
          <span className={styles.groupLabel} title={TOOLTIP.usage}>
            Usage
          </span>
          <span className={styles.lockState}>
            {settings.settling ? "settling" : settings.locked ? "locked" : "live"}
          </span>
        </div>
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
                title={`${FLOCK_SCENARIOS[scenarioId].label}: ${FLOCK_SCENARIOS[scenarioId].description}`}
                type="button"
              >
                {FLOCK_SCENARIOS[scenarioId].label}
              </button>
            ),
          )}
        </div>
        <p className={styles.scenarioNote}>{currentScenario.description}</p>

        <span className={styles.groupLabel} title={TOOLTIP.masks}>
          Masks
        </span>
        <div className={styles.shapeRow}>
          <label title="Source mask for morph progress 0. Use None for a flock-to-logo reveal.">
            <span>From mask</span>
            <select
              aria-label="From mask"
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
          <label title="Destination mask for morph progress 1. Pick Text A/B for logo readability tests.">
            <span>To mask</span>
            <select
              aria-label="To mask"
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
          <label title="Runtime canvas text used when a mask is set to Text A.">
            <span>Text A</span>
            <input
              aria-label="Text A"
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
          <label title="Runtime canvas text used when a mask is set to Text B.">
            <span>Text B</span>
            <input
              aria-label="Text B"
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
          <button onClick={buildMasks} title={TOOLTIP.buildMasks} type="button">
            Build masks
          </button>
          <button onClick={swapMasks} title={TOOLTIP.swapMasks} type="button">
            Swap masks
          </button>
          <button onClick={playMorph} title={TOOLTIP.playMorph} type="button">
            Play morph
          </button>
        </div>

        <span className={styles.groupLabel} title={TOOLTIP.logoLock}>
          Logo lock
        </span>
        <div className={styles.lockTabs}>
          {(Object.keys(LOGO_LOCK_LABELS) as LogoLockMode[]).map(
            (logoLockMode) => (
              <button
                className={
                  settings.logoLockMode === logoLockMode
                    ? styles.activeTab
                    : ""
                }
                key={logoLockMode}
                onClick={() =>
                  setSettings((current) => ({
                    ...current,
                    logoLockMode,
                    locked: logoLockMode === "off" ? false : current.locked,
                    settling:
                      logoLockMode === "off" ? false : current.settling,
                  }))
                }
                title={
                  logoLockMode === "freeze"
                    ? "After Play + lock, stop the simulation completely for a perfectly static logo."
                    : logoLockMode === "zeroForce"
                      ? "After Play + lock, keep only stable mask attraction and remove normal flock motion."
                      : "No special logo readability lock is applied."
                }
                type="button"
              >
                {LOGO_LOCK_LABELS[logoLockMode]}
              </button>
            ),
          )}
        </div>

        <label
          className={styles.control}
          title="Morph amount: 0 is From mask, 1 is To mask."
        >
          <span>Formation</span>
          <output>{settings.formation.formationProgress.toFixed(2)}</output>
          <input
            aria-label="Formation progress"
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

        <label
          className={styles.control}
          title="Low shape bias. Keep this around 0.08-0.18 for natural flock motion; it is not the main logo force."
        >
          <span>Hold</span>
          <output>{settings.formation.holdStrength.toFixed(2)}</output>
          <input
            aria-label="Hold strength"
            max="1.8"
            min="0"
            onChange={(event) =>
              setSettings((current) => ({
                ...current,
                formation: {
                  ...current.formation,
                  holdStrength: Number(event.target.value),
                },
              }))
            }
            step="0.01"
            type="range"
            value={settings.formation.holdStrength}
          />
        </label>

        <label
          className={styles.control}
          title="Soft mask guidance that slowly steers the flock toward the target without requiring a high Hold value."
        >
          <span>Guide</span>
          <output>{settings.formation.guideStrength.toFixed(2)}</output>
          <input
            aria-label="Guide strength"
            max="1.2"
            min="0"
            onChange={(event) =>
              setSettings((current) => ({
                ...current,
                formation: {
                  ...current.formation,
                  guideStrength: Number(event.target.value),
                },
              }))
            }
            step="0.01"
            type="range"
            value={settings.formation.guideStrength}
          />
        </label>

        <label
          className={styles.control}
          title="Number of rendered particles. Higher is denser but more expensive."
        >
          <span>Particles</span>
          <output>{settings.particleCount.toLocaleString("cs-CZ")}</output>
          <input
            aria-label="Particle count"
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

        <div className={styles.actionRow}>
          <button onClick={playMorphAndLock} title={TOOLTIP.playLock} type="button">
            Play + lock
          </button>
          <button
            onClick={() => setResetSeed((current) => current + 1)}
            title={TOOLTIP.resetFlock}
            type="button"
          >
            Reset flock
          </button>
          <button onClick={applyLogoTestDefaults} title={TOOLTIP.applyLogo} type="button">
            Logo defaults
          </button>
          <button onClick={unlockLogo} title={TOOLTIP.unlock} type="button">
            Unlock
          </button>
        </div>

        <button
          className={styles.advancedToggle}
          onClick={() => setAdvancedOpen((current) => !current)}
          title={TOOLTIP.advanced}
          type="button"
        >
          {advancedOpen ? "Hide advanced" : "Show advanced"}
        </button>

        {advancedOpen ? (
          <div className={styles.advancedPanel}>
            <span className={styles.groupLabel} title="Simulation algorithm used before optional formation forces.">
              Mode
            </span>
            <div className={styles.modeTabs}>
              {(Object.keys(MODE_LABELS) as FlockMode[]).map((mode) => (
                <button
                  className={settings.mode === mode ? styles.activeTab : ""}
                  key={mode}
                  onClick={() => selectMode(mode)}
                  title={
                    mode === "boids"
                      ? "Classic local flocking with separation, alignment, and cohesion."
                      : mode === "flow"
                        ? "Dense particles moved by a procedural vector field."
                        : "Cursor behaves like a disturbance that the flock avoids and swirls around."
                  }
                  type="button"
                >
                  {MODE_LABELS[mode]}
                </button>
              ))}
            </div>

            <span className={styles.groupLabel} title="Preset rewrites several motion values at once.">
              Preset
            </span>
            <div className={styles.presetTabs}>
              {(Object.keys(FLOCK_PRESETS) as FlockPresetId[]).map((preset) => (
                <button
                  className={settings.preset === preset ? styles.activeTab : ""}
                  key={preset}
                  onClick={() => selectPreset(preset)}
                  title={`${FLOCK_PRESETS[preset].label}: count, speed, cohesion, cursor force, macro motion, and depth defaults.`}
                  type="button"
                >
                  {FLOCK_PRESETS[preset].label}
                </button>
              ))}
            </div>

            <span className={styles.groupLabel} title="Cursor behavior applied to the flock unless a logo lock removes it.">
              Interaction
            </span>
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
                    title={
                      interactionMode === "follow"
                        ? "Cursor softly attracts the flock."
                        : interactionMode === "avoid"
                          ? "Cursor repels nearby particles."
                          : "Cursor creates repel plus swirl, like a local predator disturbance."
                    }
                    type="button"
                  >
                    {INTERACTION_LABELS[interactionMode]}
                  </button>
                ),
              )}
            </div>

            <div className={styles.shapeRow}>
              <label title="Fallback procedural source shape used when From mask is None or unavailable.">
                <span>Shape A</span>
                <select
                  aria-label="Shape A"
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
              <label title="Fallback procedural destination shape used when To mask is None or unavailable.">
                <span>Shape B</span>
                <select
                  aria-label="Shape B"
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

            <span className={styles.groupLabel} title="Formation algorithm. Field guide keeps Hold low and softly steers the flock; Target spring directly pulls particles to targets.">
              Formation mode
            </span>
            <div className={styles.modeTabs}>
              {(Object.keys(FORMATION_MODE_LABELS) as FormationMode[]).map(
                (formationMode) => (
                  <button
                    className={
                      settings.formation.formationMode === formationMode
                        ? styles.activeTab
                        : ""
                    }
                    key={formationMode}
                    onClick={() =>
                      setSettings((current) => ({
                        ...current,
                        formation: {
                          ...current.formation,
                          formationMode,
                        },
                      }))
                    }
                    title={
                      formationMode === "fieldGuide"
                        ? "Soft density/flow guidance for natural low-hold morphs."
                        : "Direct target attraction for debug and final logo settling."
                    }
                    type="button"
                  >
                    {FORMATION_MODE_LABELS[formationMode]}
                  </button>
                ),
              )}
            </div>

            <label className={styles.control} title="How much the flock slides along mask strokes instead of flying straight into them.">
              <span>Tangent flow</span>
              <output>{settings.formation.tangentFlow.toFixed(2)}</output>
              <input
                aria-label="Tangent flow"
                max="1.4"
                min="0"
                onChange={(event) =>
                  setSettings((current) => ({
                    ...current,
                    formation: {
                      ...current.formation,
                      tangentFlow: Number(event.target.value),
                    },
                  }))
                }
                step="0.01"
                type="range"
                value={settings.formation.tangentFlow}
              />
            </label>

            <label className={styles.control} title="Final target-spring strength used only while settling before Freeze or Zero-force lock.">
              <span>Settle strength</span>
              <output>{settings.formation.settleStrength.toFixed(2)}</output>
              <input
                aria-label="Settle strength"
                max="2.4"
                min="0"
                onChange={(event) =>
                  setSettings((current) => ({
                    ...current,
                    formation: {
                      ...current.formation,
                      settleStrength: Number(event.target.value),
                    },
                  }))
                }
                step="0.05"
                type="range"
                value={settings.formation.settleStrength}
              />
            </label>

            <label className={styles.control} title="Duration of Play morph and the natural phase of Play + lock. Longer values preserve flock feel.">
              <span>Morph duration</span>
              <output>{(settings.formation.morphDurationMs / 1000).toFixed(1)}s</output>
              <input
                aria-label="Morph duration"
                max="14000"
                min="2500"
                onChange={(event) =>
                  setSettings((current) => ({
                    ...current,
                    formation: {
                      ...current.formation,
                      morphDurationMs: Number(event.target.value),
                    },
                  }))
                }
                step="500"
                type="range"
                value={settings.formation.morphDurationMs}
              />
            </label>

            <label className={styles.control} title="Fraction of birds allowed to escape mask edges and react more freely. Set 0 for clean logo tests.">
              <span>Escape</span>
              <output>{settings.formation.edgeEscape.toFixed(2)}</output>
              <input
                aria-label="Edge escape"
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

            <label className={styles.control} title="Outward impulse used for transitions and bursty reveals.">
              <span>Burst</span>
              <output>{settings.formation.burstProgress.toFixed(2)}</output>
              <input
                aria-label="Burst"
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

            <label className={styles.control} title="Micro motion while particles are held in a mask. Set 0 for static logo tests.">
              <span>Living hold</span>
              <output>{settings.formation.livingHold.toFixed(2)}</output>
              <input
                aria-label="Living hold"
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

            <label className={styles.control} title="Visual size of the generated canvas mask in the flock space.">
              <span>Mask scale</span>
              <output>{settings.mask.maskScale.toFixed(2)}</output>
              <input
                aria-label="Mask scale"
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

            <label className={styles.control} title="Random softness around sampled mask pixels. Lower is sharper and better for static logo checks.">
              <span>Mask softness</span>
              <output>{settings.mask.maskSoftness.toFixed(2)}</output>
              <input
                aria-label="Mask softness"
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

            <label className={styles.control} title="Font weight used when building Text A/B canvas masks.">
              <span>Font weight</span>
              <output>{settings.mask.fontWeight}</output>
              <input
                aria-label="Font weight"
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

            <label className={styles.control} title="Strength of cursor attraction, avoidance, or predator behavior.">
              <span>Cursor force</span>
              <output>{settings.cursorForce.toFixed(1)}</output>
              <input
                aria-label="Cursor force"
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

            <label className={styles.control} title="Boids cohesion or procedural flow strength, depending on the selected mode.">
              <span>{settings.mode === "boids" ? "Cohesion" : "Flow strength"}</span>
              <output>{settings.cohesion.toFixed(1)}</output>
              <input
                aria-label={settings.mode === "boids" ? "Cohesion" : "Flow strength"}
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

            <label className={styles.control} title="Shared slow wave/rotation across the flock. Set 0 for static logo tests.">
              <span>Macro motion</span>
              <output>{settings.macroMotion.toFixed(1)}</output>
              <input
                aria-label="Macro motion"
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

            <label className={styles.control} title="How much z-depth the flock occupies. Lower values make masks easier to read.">
              <span>Depth spread</span>
              <output>{settings.depthSpread.toFixed(1)}</output>
              <input
                aria-label="Depth spread"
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

            <label className={styles.control} title="Global simulation speed multiplier.">
              <span>Speed</span>
              <output>{settings.speed.toFixed(1)}</output>
              <input
                aria-label="Speed"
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

            <label className={styles.control} title="Percentage of simulated particles that also render as animated atlas silhouettes. The point flock remains the dense background mass.">
              <span>Animated birds</span>
              <output>
                {settings.spriteBirdPercentage.toFixed(1)}% ·{" "}
                {Math.round(
                  settings.particleCount *
                    (settings.spriteBirdPercentage / 100),
                ).toLocaleString("cs-CZ")}
              </output>
              <input
                aria-label="Animated bird percentage"
                disabled={!settings.spriteBirds}
                max="4"
                min="0.1"
                onChange={(event) =>
                  setSettings((current) => ({
                    ...current,
                    spriteBirdPercentage: Number(event.target.value),
                  }))
                }
                step="0.1"
                type="range"
                value={settings.spriteBirdPercentage}
              />
            </label>

            <label className={styles.control} title="World-space size of the animated silhouettes. Keep this low so they read as occasional nearby birds, not a second flock layer.">
              <span>Animated bird size</span>
              <output>{settings.spriteBirdScale.toFixed(2)}</output>
              <input
                aria-label="Animated bird size"
                disabled={!settings.spriteBirds}
                max="0.8"
                min="0.08"
                onChange={(event) =>
                  setSettings((current) => ({
                    ...current,
                    spriteBirdScale: Number(event.target.value),
                  }))
                }
                step="0.02"
                type="range"
                value={settings.spriteBirdScale}
              />
            </label>

            <label className={styles.control} title="Visual playback speed for each six-frame wingbeat loop. Individual birds vary slightly around this value to avoid synchronized motion.">
              <span>Wingbeat</span>
              <output>{settings.spriteWingbeat.toFixed(1)} Hz</output>
              <input
                aria-label="Wingbeat frequency"
                disabled={!settings.spriteBirds}
                max="6"
                min="0.5"
                onChange={(event) =>
                  setSettings((current) => ({
                    ...current,
                    spriteWingbeat: Number(event.target.value),
                  }))
                }
                step="0.5"
                type="range"
                value={settings.spriteWingbeat}
              />
            </label>

            <div className={styles.actionRow}>
              <button onClick={playScenario} title="Play the currently selected usage scenario animation." type="button">
                Play scenario
              </button>
              <button onClick={copySettings} title={TOOLTIP.copyJson} type="button">
                {copied ? "Copied" : "Copy JSON"}
              </button>
              <label title="Render a small foreground billboard layer. Currently experimental and default-off.">
                <input
                  aria-label="Mid birds"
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
              <label title="Render a small percentage of the flock as real animated bird silhouettes from the generated texture atlas. Uses one instanced draw call.">
                <input
                  aria-label="Animated birds"
                  checked={settings.spriteBirds}
                  onChange={(event) =>
                    setSettings((current) => ({
                      ...current,
                      spriteBirds: event.target.checked,
                    }))
                  }
                  type="checkbox"
                />
                Animated birds
              </label>
              <label title="Pause the whole simulation without changing current settings.">
                <input
                  aria-label="Pause"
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
              <label title="Show the projected cursor position and extra debug stats.">
                <input
                  aria-label="Debug"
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
          </div>
        ) : null}

        <div className={styles.stats} aria-live="polite">
          <span>{stats.fps} fps</span>
          <span>{stats.particleCount.toLocaleString("cs-CZ")} birds</span>
          <span>{settings.usageScenario}</span>
          <span>{settings.mode}</span>
          <span>{FLOCK_PRESETS[settings.preset].label}</span>
          <span>{settings.formation.formationMode}</span>
          <span>hold {settings.formation.holdStrength.toFixed(2)}</span>
          <span>guide {settings.formation.guideStrength.toFixed(2)}</span>
          <span>{settings.logoLockMode}</span>
          {settings.settling ? <span>settling</span> : null}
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

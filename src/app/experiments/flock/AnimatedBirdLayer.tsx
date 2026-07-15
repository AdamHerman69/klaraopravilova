import { useFrame, useLoader } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { FlockBuffers } from "./flockSimulation";

type AnimatedBirdLayerProps = {
  buffers: FlockBuffers;
  enabled: boolean;
  frozen: boolean;
  paused: boolean;
  percentage: number;
  resetSeed: number;
  scale: number;
  wingbeat: number;
};

const ATLAS_URL = "/experiments/flock/birds/bird-atlas.png";
const ATLAS_COLUMNS = 12;
const ATLAS_HEIGHT = 256;
const ATLAS_WIDTH = 512;
const DIRECTION_CONFIRM_FRAMES = 4;
const DIRECTION_CROSSFADE_SECONDS = 0.14;
const DIRECTION_HYSTERESIS_DEGREES = 5;
const DIRECTION_STEP_DEGREES = 30;
const FRAMES_PER_CYCLE = 12;
const MAX_SPRITE_BIRDS = 600;

const vertexShader = `
  attribute float spriteOpacity;
  attribute float spritePhase;
  attribute float spriteRate;
  attribute float spriteBlend;
  attribute float spriteMirror;
  attribute float spriteVariantFrom;
  attribute float spriteVariantTo;
  uniform float uTime;
  uniform float uWingbeat;
  varying float vOpacity;
  varying float vSpriteBlend;
  varying vec2 vSpriteUvFrom;
  varying vec2 vSpriteUvTo;

  vec2 atlasUv(float variant, float frame, vec2 frameUv) {
    float slot = variant * ${FRAMES_PER_CYCLE.toFixed(1)} + frame;
    float column = mod(slot, ${ATLAS_COLUMNS.toFixed(1)});
    float row = floor(slot / ${ATLAS_COLUMNS.toFixed(1)});
    vec2 origin = vec2(column * 36.0 + 2.0, row * 28.0 + 2.0);

    return vec2(
      (origin.x + frameUv.x * 32.0) / ${ATLAS_WIDTH.toFixed(1)},
      1.0 - (origin.y + (1.0 - frameUv.y) * 24.0) / ${ATLAS_HEIGHT.toFixed(1)}
    );
  }

  void main() {
    float wingPhase = fract(uTime * uWingbeat * spriteRate + spritePhase);
    float frame = floor(wingPhase * ${FRAMES_PER_CYCLE.toFixed(1)});
    vec2 frameUv = vec2(mix(uv.x, 1.0 - uv.x, spriteMirror), uv.y);
    vSpriteUvFrom = atlasUv(spriteVariantFrom, frame, frameUv);
    vSpriteUvTo = atlasUv(spriteVariantTo, frame, frameUv);
    vSpriteBlend = spriteBlend;

    vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    float depthFade = smoothstep(112.0, 11.0, -mvPosition.z);
    vOpacity = spriteOpacity * depthFade;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const fragmentShader = `
  uniform sampler2D uAtlas;
  varying float vOpacity;
  varying float vSpriteBlend;
  varying vec2 vSpriteUvFrom;
  varying vec2 vSpriteUvTo;

  void main() {
    vec4 birdFrom = texture2D(uAtlas, vSpriteUvFrom);
    vec4 birdTo = texture2D(uAtlas, vSpriteUvTo);
    vec4 bird = mix(birdFrom, birdTo, vSpriteBlend);

    if (bird.a < 0.055) {
      discard;
    }

    vec3 silhouette = mix(vec3(0.018, 0.022, 0.026), bird.rgb, 0.18);
    gl_FragColor = vec4(silhouette, bird.a * vOpacity);
  }
`;

function seededUnit(index: number, seed: number) {
  const value = Math.sin(index * 91.733 + seed * 17.171) * 43758.5453;
  return value - Math.floor(value);
}

function createDirectionState(count: number) {
  return {
    candidate: new Int8Array(count).fill(-1),
    confidence: new Uint8Array(count),
    current: new Int8Array(count).fill(-1),
    mirror: new Uint8Array(count),
    rotation: new Float32Array(count),
    target: new Int8Array(count).fill(-1),
    transition: new Float32Array(count).fill(1),
  };
}

function shortestAngle(from: number, to: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

export default function AnimatedBirdLayer({
  buffers,
  enabled,
  frozen,
  paused,
  percentage,
  resetSeed,
  scale,
  wingbeat,
}: AnimatedBirdLayerProps) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const animationTime = useRef(0);
  const directionState = useRef(createDirectionState(0));
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const texture = useLoader(THREE.TextureLoader, ATLAS_URL);
  const atlasTexture = useMemo(() => {
    const nextTexture = texture.clone();
    nextTexture.colorSpace = THREE.NoColorSpace;
    nextTexture.generateMipmaps = false;
    nextTexture.magFilter = THREE.LinearFilter;
    nextTexture.minFilter = THREE.LinearFilter;
    nextTexture.needsUpdate = true;
    return nextTexture;
  }, [texture]);
  const count = useMemo(
    () =>
      enabled
        ? Math.min(
            MAX_SPRITE_BIRDS,
            Math.max(1, Math.round(buffers.count * (percentage / 100))),
          )
        : 0,
    [buffers.count, enabled, percentage],
  );

  const spriteData = useMemo(() => {
    const blend = new Float32Array(count).fill(1);
    const mirror = new Float32Array(count);
    const phase = new Float32Array(count);
    const rate = new Float32Array(count);
    const opacity = new Float32Array(count);
    const variantFrom = new Float32Array(count);
    const variantTo = new Float32Array(count);

    for (let index = 0; index < count; index += 1) {
      phase[index] = seededUnit(index + 11, resetSeed);
      rate[index] = 0.88 + seededUnit(index + 41, resetSeed) * 0.24;
      opacity[index] = 0.5 + seededUnit(index + 79, resetSeed) * 0.34;
    }

    return {
      blend,
      mirror,
      opacity,
      phase,
      rate,
      variantFrom,
      variantTo,
    };
  }, [count, resetSeed]);

  const geometry = useMemo(() => {
    const nextGeometry = new THREE.PlaneGeometry(4 / 3, 1);
    nextGeometry.setAttribute(
      "spriteOpacity",
      new THREE.InstancedBufferAttribute(spriteData.opacity, 1),
    );
    nextGeometry.setAttribute(
      "spritePhase",
      new THREE.InstancedBufferAttribute(spriteData.phase, 1),
    );
    nextGeometry.setAttribute(
      "spriteRate",
      new THREE.InstancedBufferAttribute(spriteData.rate, 1),
    );
    nextGeometry.setAttribute(
      "spriteBlend",
      new THREE.InstancedBufferAttribute(spriteData.blend, 1),
    );
    nextGeometry.setAttribute(
      "spriteMirror",
      new THREE.InstancedBufferAttribute(spriteData.mirror, 1),
    );
    nextGeometry.setAttribute(
      "spriteVariantFrom",
      new THREE.InstancedBufferAttribute(spriteData.variantFrom, 1),
    );
    nextGeometry.setAttribute(
      "spriteVariantTo",
      new THREE.InstancedBufferAttribute(spriteData.variantTo, 1),
    );
    return nextGeometry;
  }, [spriteData]);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        blending: THREE.NormalBlending,
        depthWrite: false,
        fragmentShader,
        side: THREE.DoubleSide,
        transparent: true,
        uniforms: {
          uAtlas: { value: atlasTexture },
          uTime: { value: 0 },
          uWingbeat: { value: 0 },
        },
        vertexShader,
      }),
    [atlasTexture],
  );

  useEffect(() => {
    directionState.current = createDirectionState(count);
  }, [count]);

  useEffect(() => {
    materialRef.current = material;

    return () => {
      materialRef.current = null;
    };
  }, [material]);

  useEffect(
    () => () => {
      atlasTexture.dispose();
      geometry.dispose();
      material.dispose();
    },
    [atlasTexture, geometry, material],
  );

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    const liveMaterial = materialRef.current;
    if (!mesh || !liveMaterial || !enabled || count === 0) {
      return;
    }

    liveMaterial.uniforms.uWingbeat.value = wingbeat;

    if (!paused && !frozen) {
      animationTime.current += delta;
    }
    liveMaterial.uniforms.uTime.value = animationTime.current;

    const stride = Math.max(1, Math.floor(buffers.count / count));
    const activeDelta = paused || frozen ? 0 : Math.min(delta, 0.05);
    const blendAttribute = mesh.geometry.getAttribute(
      "spriteBlend",
    ) as THREE.InstancedBufferAttribute | undefined;
    const mirrorAttribute = mesh.geometry.getAttribute(
      "spriteMirror",
    ) as THREE.InstancedBufferAttribute | undefined;
    const variantFromAttribute = mesh.geometry.getAttribute(
      "spriteVariantFrom",
    ) as THREE.InstancedBufferAttribute | undefined;
    const variantToAttribute = mesh.geometry.getAttribute(
      "spriteVariantTo",
    ) as THREE.InstancedBufferAttribute | undefined;
    const liveDirectionState = directionState.current;

    if (
      !blendAttribute ||
      !mirrorAttribute ||
      !variantFromAttribute ||
      !variantToAttribute
    ) {
      return;
    }

    if (
      liveDirectionState.candidate?.length !== count ||
      liveDirectionState.confidence?.length !== count ||
      liveDirectionState.current?.length !== count ||
      liveDirectionState.mirror?.length !== count ||
      liveDirectionState.rotation?.length !== count ||
      liveDirectionState.target?.length !== count ||
      liveDirectionState.transition?.length !== count
    ) {
      directionState.current = createDirectionState(count);
      return;
    }

    for (let index = 0; index < count; index += 1) {
      const particleIndex = (index * stride) % buffers.count;
      const offset = particleIndex * 3;
      const velocityX = buffers.velocities[offset];
      const velocityY = buffers.velocities[offset + 1];
      const velocityZ = buffers.velocities[offset + 2];
      const velocityLength =
        Math.sqrt(
          velocityX * velocityX +
            velocityY * velocityY +
            velocityZ * velocityZ,
        ) || 1;
      const viewAngle =
        Math.acos(THREE.MathUtils.clamp(velocityZ / velocityLength, -1, 1)) *
        THREE.MathUtils.RAD2DEG;
      const desiredVariant = THREE.MathUtils.clamp(
        Math.round(viewAngle / DIRECTION_STEP_DEGREES),
        0,
        6,
      );
      const initializing = liveDirectionState.current[index] < 0;

      if (initializing) {
        liveDirectionState.current[index] = desiredVariant;
        liveDirectionState.target[index] = desiredVariant;
        liveDirectionState.candidate[index] = desiredVariant;
        liveDirectionState.transition[index] = 1;
        liveDirectionState.mirror[index] = velocityX >= 0 ? 1 : 0;
      } else if (liveDirectionState.transition[index] < 1) {
        liveDirectionState.transition[index] = Math.min(
          1,
          liveDirectionState.transition[index] +
            activeDelta / DIRECTION_CROSSFADE_SECONDS,
        );

        if (liveDirectionState.transition[index] >= 1) {
          liveDirectionState.current[index] = liveDirectionState.target[index];
        }
      } else {
        const currentVariant = liveDirectionState.current[index];
        const lowerBoundary =
          (currentVariant - 0.5) * DIRECTION_STEP_DEGREES -
          DIRECTION_HYSTERESIS_DEGREES;
        const upperBoundary =
          (currentVariant + 0.5) * DIRECTION_STEP_DEGREES +
          DIRECTION_HYSTERESIS_DEGREES;
        const crossedBoundary =
          (desiredVariant < currentVariant && viewAngle < lowerBoundary) ||
          (desiredVariant > currentVariant && viewAngle > upperBoundary);

        if (crossedBoundary) {
          if (liveDirectionState.candidate[index] === desiredVariant) {
            liveDirectionState.confidence[index] = Math.min(
              DIRECTION_CONFIRM_FRAMES,
              liveDirectionState.confidence[index] + 1,
            );
          } else {
            liveDirectionState.candidate[index] = desiredVariant;
            liveDirectionState.confidence[index] = 1;
          }

          if (
            liveDirectionState.confidence[index] >=
            DIRECTION_CONFIRM_FRAMES
          ) {
            liveDirectionState.target[index] = desiredVariant;
            liveDirectionState.transition[index] = 0;
            liveDirectionState.confidence[index] = 0;
          }
        } else {
          liveDirectionState.candidate[index] = currentVariant;
          liveDirectionState.confidence[index] = 0;
        }
      }

      const currentVariant = liveDirectionState.current[index];
      const targetVariant = liveDirectionState.target[index];
      const endpointView =
        currentVariant === 0 ||
        currentVariant === 6 ||
        targetVariant === 0 ||
        targetVariant === 6;

      if (endpointView && Math.abs(velocityX) > velocityLength * 0.08) {
        liveDirectionState.mirror[index] = velocityX >= 0 ? 1 : 0;
      }

      variantFromAttribute.setX(index, currentVariant);
      variantToAttribute.setX(index, targetVariant);
      blendAttribute.setX(index, liveDirectionState.transition[index]);
      mirrorAttribute.setX(index, liveDirectionState.mirror[index]);

      const z = buffers.positions[offset + 2];
      const depthScale = THREE.MathUtils.clamp((z + 18) / 36, 0.62, 1.12);
      const birdScale = scale * depthScale;
      const projectedVelocity = Math.hypot(velocityX, velocityY);

      if (projectedVelocity > velocityLength * 0.04) {
        const screenAngle = Math.atan2(velocityY, velocityX);
        const baseAngle = liveDirectionState.mirror[index] ? 0 : Math.PI;
        const desiredRotation = screenAngle - baseAngle;
        const rotationBlend = initializing
          ? 1
          : Math.min(1, activeDelta * 12);
        liveDirectionState.rotation[index] +=
          shortestAngle(
            liveDirectionState.rotation[index],
            desiredRotation,
          ) * rotationBlend;
      }

      dummy.position.set(
        buffers.positions[offset],
        buffers.positions[offset + 1],
        z + 0.08,
      );
      dummy.rotation.set(0, 0, liveDirectionState.rotation[index]);
      dummy.scale.setScalar(birdScale);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    }

    mesh.instanceMatrix.needsUpdate = true;
    blendAttribute.needsUpdate = true;
    mirrorAttribute.needsUpdate = true;
    variantFromAttribute.needsUpdate = true;
    variantToAttribute.needsUpdate = true;
  });

  if (!enabled || count === 0) {
    return null;
  }

  return (
    <instancedMesh
      args={[geometry, material, count]}
      frustumCulled={false}
      ref={meshRef}
      renderOrder={1}
    />
  );
}

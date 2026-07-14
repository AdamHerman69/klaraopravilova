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
};

const ATLAS_URL = "/experiments/flock/birds/bird-atlas.png";
const FRAMES_PER_VARIANT = 6;
const MAX_SPRITE_BIRDS = 600;

const vertexShader = `
  attribute float spriteOpacity;
  attribute float spritePhase;
  attribute float spriteRate;
  attribute float spriteVariant;
  uniform float uTime;
  varying float vOpacity;
  varying vec2 vSpriteUv;

  void main() {
    float frame = floor(mod(uTime * spriteRate + spritePhase, 6.0));
    float slot = spriteVariant * 6.0 + frame;
    float column = mod(slot, 12.0);
    float row = floor(slot / 12.0);
    vec2 origin = vec2(column * 36.0 + 2.0, row * 28.0 + 2.0);

    vSpriteUv.x = (origin.x + uv.x * 32.0) / 512.0;
    vSpriteUv.y = 1.0 - (origin.y + (1.0 - uv.y) * 24.0) / 64.0;

    vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    float depthFade = smoothstep(112.0, 11.0, -mvPosition.z);
    vOpacity = spriteOpacity * depthFade;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const fragmentShader = `
  uniform sampler2D uAtlas;
  varying float vOpacity;
  varying vec2 vSpriteUv;

  void main() {
    vec4 bird = texture2D(uAtlas, vSpriteUv);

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

export default function AnimatedBirdLayer({
  buffers,
  enabled,
  frozen,
  paused,
  percentage,
  resetSeed,
  scale,
}: AnimatedBirdLayerProps) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const animationTime = useRef(0);
  const directionState = useRef({
    candidate: new Int8Array(0),
    confidence: new Uint8Array(0),
  });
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
    const phase = new Float32Array(count);
    const rate = new Float32Array(count);
    const opacity = new Float32Array(count);

    for (let index = 0; index < count; index += 1) {
      phase[index] = Math.floor(
        seededUnit(index + 11, resetSeed) * FRAMES_PER_VARIANT,
      );
      rate[index] = 7.5 + seededUnit(index + 41, resetSeed) * 3.5;
      opacity[index] = 0.5 + seededUnit(index + 79, resetSeed) * 0.34;
    }

    return {
      opacity,
      phase,
      rate,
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
      "spriteVariant",
      new THREE.InstancedBufferAttribute(new Float32Array(count), 1),
    );
    return nextGeometry;
  }, [count, spriteData]);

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
        },
        vertexShader,
      }),
    [atlasTexture],
  );

  useEffect(() => {
    directionState.current = {
      candidate: new Int8Array(count).fill(-1),
      confidence: new Uint8Array(count),
    };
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

    if (!paused && !frozen) {
      animationTime.current += delta;
    }
    liveMaterial.uniforms.uTime.value = animationTime.current;

    const stride = Math.max(1, Math.floor(buffers.count / count));
    let variantsChanged = false;
    const variantAttribute = mesh.geometry.getAttribute(
      "spriteVariant",
    ) as THREE.InstancedBufferAttribute;
    const liveDirectionState = directionState.current;

    if (liveDirectionState.candidate.length !== count) {
      directionState.current = {
        candidate: new Int8Array(count).fill(-1),
        confidence: new Uint8Array(count),
      };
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
      const cameraVelocity = velocityZ / velocityLength;
      const desiredVariant =
        cameraVelocity > 0.42 ? 1 : cameraVelocity < -0.42 ? 2 : 0;

      if (liveDirectionState.candidate[index] === desiredVariant) {
        liveDirectionState.confidence[index] = Math.min(
          12,
          liveDirectionState.confidence[index] + 1,
        );
      } else {
        liveDirectionState.candidate[index] = desiredVariant;
        liveDirectionState.confidence[index] = 0;
      }

      if (
        liveDirectionState.confidence[index] >= 8 &&
        variantAttribute.getX(index) !== desiredVariant
      ) {
        variantAttribute.setX(index, desiredVariant);
        variantsChanged = true;
      }

      const z = buffers.positions[offset + 2];
      const depthScale = THREE.MathUtils.clamp((z + 18) / 36, 0.62, 1.12);
      const birdScale = scale * depthScale;

      dummy.position.set(
        buffers.positions[offset],
        buffers.positions[offset + 1],
        z + 0.08,
      );
      dummy.rotation.set(0, 0, Math.atan2(velocityY, velocityX));
      dummy.scale.setScalar(birdScale);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (variantsChanged) {
      variantAttribute.needsUpdate = true;
    }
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

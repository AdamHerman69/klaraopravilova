import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import {
  createFlockBuffers,
  stepFlock,
  type FlockMaskFields,
  type FlockSettings,
} from "./flockSimulation";
import AnimatedBirdLayer from "./AnimatedBirdLayer";

type RuntimeStats = {
  fps: number;
  particleCount: number;
};

type FlockSceneProps = {
  settings: FlockSettings;
  maskFields: FlockMaskFields;
  resetSeed: number;
  onStats: (stats: RuntimeStats) => void;
};

const vertexShader = `
  attribute float size;
  attribute float alpha;
  attribute float tone;
  attribute float wing;
  varying float vAlpha;
  varying float vTone;
  varying float vWing;
  uniform float uPixelRatio;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    float perspective = clamp(34.0 / max(1.0, -mvPosition.z), 0.42, 2.35);
    gl_PointSize = min(size * perspective * uPixelRatio, 5.6);
    gl_Position = projectionMatrix * mvPosition;

    float depthFade = smoothstep(112.0, 12.0, -mvPosition.z);
    float horizonFade = smoothstep(56.0, 6.0, abs(position.y));
    vAlpha = alpha * depthFade * horizonFade;
    vTone = tone;
    vWing = wing;
  }
`;

const fragmentShader = `
  varying float vAlpha;
  varying float vTone;
  varying float vWing;

  void main() {
    vec2 centered = gl_PointCoord - vec2(0.5);
    float distanceFromCenter = length(centered);
    float body = 1.0 - smoothstep(0.07, 0.38, distanceFromCenter);
    float wingSpread = abs(centered.y) * 1.7 + abs(centered.x) * 0.32;
    float wingShape = 1.0 - smoothstep(0.18, 0.48, wingSpread);
    float centerCut = smoothstep(0.035, 0.18, abs(centered.x));
    float shape = mix(body, max(body * 0.66, wingShape * centerCut), vWing);
    if (shape < 0.035) {
      discard;
    }
    vec3 farColor = vec3(0.09, 0.11, 0.13);
    vec3 nearColor = vec3(0.015, 0.018, 0.022);
    vec3 color = mix(farColor, nearColor, vTone);

    gl_FragColor = vec4(color, vAlpha * shape);
  }
`;

const midBirdVertexShader = `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const midBirdFragmentShader = `
  varying vec2 vUv;

  void main() {
    vec2 centered = vUv - vec2(0.5);
    float body = 1.0 - smoothstep(0.03, 0.18, length(centered * vec2(1.3, 2.7)));
    float wings = 1.0 - smoothstep(0.08, 0.44, abs(centered.y) * 2.3 + abs(centered.x) * 0.48);
    float notch = smoothstep(0.01, 0.14, abs(centered.x));
    float tail = 1.0 - smoothstep(0.02, 0.16, length((centered - vec2(0.0, -0.18)) * vec2(2.4, 5.0)));
    float alpha = max(body, max(wings * notch, tail * 0.58));

    if (alpha < 0.05) {
      discard;
    }

    gl_FragColor = vec4(vec3(0.018, 0.021, 0.025), alpha * 0.58);
  }
`;

export default function FlockScene({
  settings,
  maskFields,
  resetSeed,
  onStats,
}: FlockSceneProps) {
  const cursor = useRef(new THREE.Vector3(0, 0, 0));
  const pointsRef = useRef<THREE.Points>(null);
  const midBirdsRef = useRef<THREE.InstancedMesh>(null);
  const debugCursorRef = useRef<THREE.Mesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const plane = useMemo(
    () => new THREE.Plane(new THREE.Vector3(0, 0, 1), 0),
    [],
  );
  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const frameStats = useRef({ elapsed: 0, frames: 0 });

  const buffers = useMemo(
    () =>
      createFlockBuffers(
        settings.particleCount,
        settings.mode,
        settings.preset,
        settings.depthSpread,
        resetSeed,
      ),
    [
      resetSeed,
      settings.depthSpread,
      settings.mode,
      settings.particleCount,
      settings.preset,
    ],
  );

  const geometry = useMemo(() => {
    const nextGeometry = new THREE.BufferGeometry();
    nextGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(buffers.positions, 3),
    );
    nextGeometry.setAttribute(
      "size",
      new THREE.BufferAttribute(buffers.sizes, 1),
    );
    nextGeometry.setAttribute(
      "alpha",
      new THREE.BufferAttribute(buffers.alphas, 1),
    );
    nextGeometry.setAttribute(
      "tone",
      new THREE.BufferAttribute(buffers.tones, 1),
    );
    nextGeometry.setAttribute(
      "wing",
      new THREE.BufferAttribute(buffers.wings, 1),
    );
    nextGeometry.computeBoundingSphere();

    return nextGeometry;
  }, [buffers]);

  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uPixelRatio: {
          value:
            typeof window === "undefined"
              ? 1
              : Math.min(window.devicePixelRatio, 1.75),
        },
      },
      vertexShader,
      fragmentShader,
    });
  }, []);

  const midBirdCount = useMemo(() => {
    return Math.min(180, Math.max(48, Math.floor(settings.particleCount / 34)));
  }, [settings.particleCount]);

  const midBirdGeometry = useMemo(() => {
    return new THREE.PlaneGeometry(1, 0.34);
  }, []);

  const midBirdMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
      vertexShader: midBirdVertexShader,
      fragmentShader: midBirdFragmentShader,
    });
  }, []);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  useEffect(() => {
    return () => {
      material.dispose();
      midBirdGeometry.dispose();
      midBirdMaterial.dispose();
    };
  }, [material, midBirdGeometry, midBirdMaterial]);

  useFrame((state, delta) => {
    raycaster.setFromCamera(state.pointer, state.camera);
    raycaster.ray.intersectPlane(plane, cursor.current);

    const dt = Math.min(delta, 0.034) * settings.speed;

    const frozenLogo =
      settings.locked &&
      settings.logoLockMode === "freeze" &&
      !settings.settling;

    if (!settings.paused && !frozenLogo) {
      stepFlock(
        buffers,
        settings,
        cursor.current,
        state.clock.elapsedTime,
        dt,
        maskFields,
      );
      const points = pointsRef.current;

      if (points) {
        points.geometry.attributes.position.needsUpdate = true;
      }
    }

    const midBirds = midBirdsRef.current;

    if (midBirds && settings.midBirds) {
      const stride = Math.max(1, Math.floor(buffers.count / midBirdCount));

      for (let index = 0; index < midBirdCount; index += 1) {
        const particleIndex = (index * stride) % buffers.count;
        const offset = particleIndex * 3;
        const velocityX = buffers.velocities[offset];
        const velocityY = buffers.velocities[offset + 1];
        const z = buffers.positions[offset + 2];
        const depthScale = THREE.MathUtils.clamp((z + 18) / 36, 0.35, 1.15);
        const scale = 0.34 + depthScale * 0.55;

        dummy.position.set(
          buffers.positions[offset],
          buffers.positions[offset + 1],
          z + 0.12,
        );
        dummy.rotation.set(0, 0, Math.atan2(velocityY, velocityX));
        dummy.scale.set(scale, scale, scale);
        dummy.updateMatrix();
        midBirds.setMatrixAt(index, dummy.matrix);
      }

      midBirds.instanceMatrix.needsUpdate = true;
    }

    if (debugCursorRef.current) {
      debugCursorRef.current.position.copy(cursor.current);
    }

    frameStats.current.elapsed += delta;
    frameStats.current.frames += 1;

    if (frameStats.current.elapsed >= 0.5) {
      onStats({
        fps: Math.round(
          frameStats.current.frames / frameStats.current.elapsed,
        ),
        particleCount: settings.particleCount,
      });
      frameStats.current.elapsed = 0;
      frameStats.current.frames = 0;
    }
  });

  return (
    <>
      <fog attach="fog" args={["#9aa9ba", 18, 128]} />
      <ambientLight intensity={0.8} />
      <points
        frustumCulled={false}
        geometry={geometry}
        material={material}
        ref={pointsRef}
      />
      <AnimatedBirdLayer
        buffers={buffers}
        enabled={settings.spriteBirds}
        frozen={
          settings.locked &&
          settings.logoLockMode === "freeze" &&
          !settings.settling
        }
        paused={settings.paused}
        percentage={settings.spriteBirdPercentage}
        resetSeed={resetSeed}
        scale={settings.spriteBirdScale}
        wingbeat={settings.spriteWingbeat}
      />
      {settings.midBirds ? (
        <instancedMesh
          args={[midBirdGeometry, midBirdMaterial, midBirdCount]}
          frustumCulled={false}
          ref={midBirdsRef}
        />
      ) : null}
      <mesh ref={debugCursorRef} visible={settings.debug}>
        <sphereGeometry args={[0.22, 16, 16]} />
        <meshBasicMaterial color="#d94d3f" transparent opacity={0.55} />
      </mesh>
    </>
  );
}

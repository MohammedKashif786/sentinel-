import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { endpointSlots, type Slot } from "./layout";
import { MetalMaterial } from "./materials";
import { getLabelTexture } from "./textures";
import { getTopologySnapshot } from "./store";
import {
  ACCENT_AMBER,
  ACCENT_CRIMSON,
  ACCENT_EMERALD,
  ACCENT_ICE,
  ACCENT_ORANGE,
  containmentFragment,
  containmentVertex,
  fresnelFragment,
  fresnelVertex,
  ringGaugeFragment,
  ringGaugeVertex,
  riskCoreFragment,
  riskCoreVertex,
  timeUniform,
} from "./shaders";

const CORE_BASE_Y = 0.18;
const WHITE = new THREE.Color("#f4f9ff");
const damp = THREE.MathUtils.damp;

interface EndpointPodProps {
  index: number;
  name: string;
  slot: Slot;
}

export function EndpointPod({ index, name, slot }: EndpointPodProps) {
  const labelTexture = useMemo(() => getLabelTexture(name, "pod"), [name]);
  const hoveredRef = useRef(false);

  const rootRef = useRef<THREE.Group>(null);
  const coreRef = useRef<THREE.Mesh>(null);
  const coreTipRef = useRef<THREE.Mesh>(null);
  const coreTipMaterial = useRef<THREE.MeshStandardMaterial>(null);
  const gaugeMaterial = useRef<THREE.ShaderMaterial>(null);
  const shellMaterial = useRef<THREE.ShaderMaterial>(null);
  const haloMaterial = useRef<THREE.MeshBasicMaterial>(null);
  const cageRef = useRef<THREE.Group>(null);
  const cageMaterial = useRef<THREE.ShaderMaterial>(null);
  const cageTopMaterial = useRef<THREE.MeshBasicMaterial>(null);
  const cageBottomMaterial = useRef<THREE.MeshBasicMaterial>(null);

  const currentCoreColor = useRef(new THREE.Color("#7dd3fc"));
  const currentRingColor = useRef(new THREE.Color("#34d399"));
  const targetCoreColor = useMemo(() => new THREE.Color(), []);
  const targetRingColor = useMemo(() => new THREE.Color(), []);
  const hotColor = useMemo(() => new THREE.Color(), []);

  const coreHeight = useRef(0.12);
  const riskSmooth = useRef(0.03);
  const pulseFreq = useRef(0.6);
  const selectedSmooth = useRef(0);
  const shellIntensity = useRef(0);
  const haloOpacity = useRef(0);
  const cageProgress = useRef(0);

  const coreUniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color("#7dd3fc") },
      uHotColor: { value: new THREE.Color("#f4f9ff") },
      uRisk: { value: 0.03 },
      uTime: timeUniform,
      uOpacity: { value: 0.84 },
      uPulseFreq: { value: 0.6 },
      uSelected: { value: 0 },
    }),
    [],
  );

  const gaugeUniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color("#34d399") },
      uSelectColor: { value: ACCENT_ICE.clone() },
      uRisk: { value: 0.03 },
      uSelected: { value: 0 },
      uTime: timeUniform,
      uOpacity: { value: 1 },
    }),
    [],
  );

  const shellUniforms = useMemo(
    () => ({
      uColor: { value: ACCENT_ICE.clone() },
      uIntensity: { value: 0 },
      uPower: { value: 1.7 },
    }),
    [],
  );

  const cageUniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color("#ff4d2e") },
      uTime: timeUniform,
      uOpacity: { value: 0 },
    }),
    [],
  );

  useEffect(() => {
    return () => {
      document.body.style.cursor = "";
    };
  }, []);

  useFrame((_, delta) => {
    const snapshot = getTopologySnapshot();
    const node = snapshot.nodes[index];
    const coreMesh = coreRef.current;
    if (!node || !coreMesh) return;

    const lv = Math.max(0, Math.min(3, Math.round(node.lv)));
    const risk = Math.max(0, Math.min(100, node.risk)) / 100;
    const selected = snapshot.selected === index;
    const hovered = hoveredRef.current;
    const active = node.active || node.att > 0;

    if (lv === 0) {
      targetCoreColor.copy(ACCENT_ICE);
      targetRingColor.copy(ACCENT_EMERALD).lerp(ACCENT_ICE, Math.min(1, risk / 0.45));
    } else if (lv === 1) {
      targetCoreColor.copy(ACCENT_AMBER);
      targetRingColor.copy(ACCENT_AMBER);
    } else if (lv === 2) {
      targetCoreColor.copy(ACCENT_ORANGE);
      targetRingColor.copy(ACCENT_ORANGE);
    } else {
      targetCoreColor.copy(ACCENT_CRIMSON);
      targetRingColor.copy(ACCENT_CRIMSON);
    }
    if (lv < 2 && active && lv === 0) {
      targetRingColor.copy(ACCENT_AMBER).lerp(ACCENT_ICE, 0.35);
    }

    const colorBlend = 1 - Math.exp(-delta * 4.2);
    currentCoreColor.current.lerp(targetCoreColor, colorBlend);
    currentRingColor.current.lerp(targetRingColor, colorBlend);
    riskSmooth.current = damp(riskSmooth.current, risk, 5, delta);

    const targetHeight = 0.08 + risk * 1.16;
    coreHeight.current = damp(coreHeight.current, targetHeight, 5.5, delta);
    const height = coreHeight.current;
    coreMesh.scale.y = height;
    coreMesh.position.y = CORE_BASE_Y + height / 2;

    const targetPulse = 0.55 + risk * 0.95 + (active ? 1.65 : 0) + (lv === 3 ? 1.25 : 0);
    pulseFreq.current = damp(pulseFreq.current, targetPulse, 3.5, delta);
    selectedSmooth.current = damp(selectedSmooth.current, selected ? 1 : hovered ? 0.42 : 0, 7, delta);

    hotColor.copy(currentCoreColor.current).lerp(WHITE, 0.2);
    coreUniforms.uColor.value.copy(currentCoreColor.current);
    coreUniforms.uHotColor.value.copy(hotColor);
    coreUniforms.uRisk.value = riskSmooth.current;
    coreUniforms.uPulseFreq.value = pulseFreq.current;
    coreUniforms.uSelected.value = selectedSmooth.current;

    if (coreTipRef.current) {
      coreTipRef.current.position.y = CORE_BASE_Y + height + 0.006;
    }
    if (coreTipMaterial.current) {
      coreTipMaterial.current.color.copy(currentCoreColor.current);
      coreTipMaterial.current.emissive.copy(currentCoreColor.current);
      coreTipMaterial.current.emissiveIntensity = 1.5 + risk * 1.4 + (active ? 0.9 : 0);
    }

    if (gaugeMaterial.current) {
      const uniforms = gaugeMaterial.current.uniforms;
      uniforms.uColor.value.copy(currentRingColor.current);
      uniforms.uRisk.value = riskSmooth.current;
      uniforms.uSelected.value = selectedSmooth.current;
    }

    const targetShell = selected ? 0.9 : hovered ? 0.28 : 0;
    shellIntensity.current = damp(shellIntensity.current, targetShell, 6, delta);
    if (shellMaterial.current) {
      shellMaterial.current.uniforms.uIntensity.value = shellIntensity.current;
      shellMaterial.current.uniforms.uColor.value.copy(currentCoreColor.current).lerp(ACCENT_ICE, 0.35);
    }

    const targetHalo = selected ? 0.72 : hovered ? 0.28 : 0;
    haloOpacity.current = damp(haloOpacity.current, targetHalo, 6, delta);
    if (haloMaterial.current) {
      haloMaterial.current.opacity = haloOpacity.current;
      haloMaterial.current.color.copy(ACCENT_ICE).lerp(currentCoreColor.current, 0.35);
    }

    const cageTarget = lv === 3 ? 1 : 0;
    cageProgress.current = damp(cageProgress.current, cageTarget, 4.2, delta);
    const cage = cageRef.current;
    if (cage) {
      cage.visible = cageProgress.current > 0.008;
      cage.position.y = (1 - cageProgress.current) * 1.18;
    }
    if (cageMaterial.current) {
      cageMaterial.current.uniforms.uOpacity.value = cageProgress.current;
    }
    if (cageTopMaterial.current) cageTopMaterial.current.opacity = cageProgress.current * 0.86;
    if (cageBottomMaterial.current) cageBottomMaterial.current.opacity = cageProgress.current * 0.78;
  });

  const handleOver = (event: { stopPropagation: () => void }) => {
    event.stopPropagation();
    hoveredRef.current = true;
    document.body.style.cursor = "pointer";
  };

  const handleOut = (event: { stopPropagation: () => void }) => {
    event.stopPropagation();
    hoveredRef.current = false;
    document.body.style.cursor = "";
  };

  const handleClick = (event: { stopPropagation: () => void }) => {
    event.stopPropagation();
    window.SentinelTopologyBridge?.selectEndpoint(index);
  };

  return (
    <group
      ref={rootRef}
      position={[slot.x, slot.y, slot.z]}
      rotation={[0, slot.rotY, 0]}
      onPointerOver={handleOver}
      onPointerOut={handleOut}
      onClick={handleClick}
    >
      <mesh position={[0, 0.42, 0]}>
        <cylinderGeometry args={[0.43, 0.46, 0.84, 16]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>

      <mesh position={[0, -0.0025, 0]} receiveShadow>
        <cylinderGeometry args={[0.5, 0.52, 0.075, 44]} />
        <MetalMaterial variant="dock" />
      </mesh>
      <mesh position={[0, 0.035, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <torusGeometry args={[0.465, 0.036, 10, 56]} />
        <MetalMaterial variant="chassis" />
      </mesh>
      <mesh position={[0, 0.019, 0]} receiveShadow>
        <cylinderGeometry args={[0.385, 0.385, 0.016, 40]} />
        <MetalMaterial variant="dark" brushed={false} />
      </mesh>

      <mesh position={[0, 0.09, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.34, 0.372, 0.132, 40]} />
        <MetalMaterial variant="chassis" />
      </mesh>
      <mesh position={[0, 0.151, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.345, 0.023, 8, 48]} />
        <MetalMaterial variant="dock" />
      </mesh>
      <mesh position={[0, 0.161, 0]} receiveShadow>
        <cylinderGeometry args={[0.275, 0.275, 0.025, 36]} />
        <MetalMaterial variant="anodized" />
      </mesh>

      <mesh position={[0, 0.183, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
        <circleGeometry args={[0.438, 48]} />
        <shaderMaterial
          ref={gaugeMaterial}
          uniforms={gaugeUniforms}
          vertexShader={ringGaugeVertex}
          fragmentShader={ringGaugeFragment}
          transparent
          depthWrite={false}
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      <mesh ref={coreRef} position={[0, CORE_BASE_Y + 0.06, 0]} scale={[1, 0.12, 1]} frustumCulled={false}>
        <cylinderGeometry args={[0.082, 0.128, 1, 24, 1, false]} />
        <shaderMaterial
          uniforms={coreUniforms}
          vertexShader={riskCoreVertex}
          fragmentShader={riskCoreFragment}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      <mesh ref={coreTipRef} position={[0, CORE_BASE_Y + 0.12, 0]} rotation={[Math.PI / 2, 0, 0]} renderOrder={3}>
        <torusGeometry args={[0.074, 0.012, 8, 24]} />
        <meshStandardMaterial
          ref={coreTipMaterial}
          color="#7dd3fc"
          emissive="#7dd3fc"
          emissiveIntensity={1.6}
          roughness={0.25}
          metalness={0.1}
          toneMapped={false}
        />
      </mesh>

      <mesh position={[0, 0.245, 0]} renderOrder={2}>
        <cylinderGeometry args={[0.168, 0.205, 0.085, 28, 1, true]} />
        <shaderMaterial
          ref={shellMaterial}
          uniforms={shellUniforms}
          vertexShader={fresnelVertex}
          fragmentShader={fresnelFragment}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
          side={THREE.FrontSide}
        />
      </mesh>

      <mesh position={[0, -0.032, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <ringGeometry args={[0.535, 0.585, 64]} />
        <meshBasicMaterial
          ref={haloMaterial}
          color="#7dd3fc"
          transparent
          opacity={0}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      <group position={[0, 0.038, 0.515]}>
        <mesh castShadow>
          <boxGeometry args={[0.31, 0.135, 0.032]} />
          <MetalMaterial variant="anodized" />
        </mesh>
        <mesh position={[0, 0.002, 0.019]}>
          <planeGeometry args={[0.275, 0.1375]} />
          <meshBasicMaterial
            map={labelTexture}
            transparent
            opacity={0.96}
            depthWrite={false}
            toneMapped={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>

      <group ref={cageRef} visible={false} position={[0, 1.18, 0]}>
        <mesh position={[0, 0.52, 0]}>
          <cylinderGeometry args={[0.385, 0.42, 0.88, 36, 1, true]} />
          <shaderMaterial
            ref={cageMaterial}
            uniforms={cageUniforms}
            vertexShader={containmentVertex}
            fragmentShader={containmentFragment}
            transparent
            depthWrite={false}
            toneMapped={false}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh position={[0, 0.962, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.402, 0.018, 8, 40]} />
          <meshBasicMaterial
            ref={cageTopMaterial}
            color="#ff4d2e"
            transparent
            opacity={0}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[0, 0.078, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.424, 0.016, 8, 40]} />
          <meshBasicMaterial
            ref={cageBottomMaterial}
            color="#ff4d2e"
            transparent
            opacity={0}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      </group>
    </group>
  );
}

export function EndpointTier({ count }: { count: number }) {
  const pods = useMemo(
    () =>
      endpointSlots(count).map((slot, index) => ({
        index,
        name: `h${index + 1}`,
        slot: slot satisfies Slot,
      })),
    [count],
  );

  return (
    <group>
      {pods.map((pod) => (
        <EndpointPod key={pod.index} index={pod.index} name={pod.name} slot={pod.slot} />
      ))}
    </group>
  );
}

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import * as THREE from "three";
import { endpointSlots } from "./layout";
import {
  backdropFragment,
  backdropVertex,
  CHAMBER_FOG,
  CHAMBER_FOG_TENSE,
  timeUniform,
} from "./shaders";
import { getTopologySnapshot } from "./store";

const damp = THREE.MathUtils.damp;
const THREAT_AMBER = new THREE.Color("#fb923c");
const THREAT_CRIMSON = new THREE.Color("#ff4d2e");

export function TimeSync() {
  useFrame((_, delta) => {
    timeUniform.value += Math.min(delta, 0.05);
  });
  return null;
}

export function ReadySignal() {
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("sentinel:topology-ready"));
  }, []);
  return null;
}

export function ContextLossListener({ onLost }: { onLost: () => void }) {
  const gl = useThree((state) => state.gl);
  useEffect(() => {
    const canvas = gl.domElement;
    const handleLost = (event: Event) => {
      event.preventDefault();
      onLost();
    };
    canvas.addEventListener("webglcontextlost", handleLost, false);
    return () => canvas.removeEventListener("webglcontextlost", handleLost, false);
  }, [gl, onLost]);
  return null;
}

export function ChamberBackdrop() {
  const scene = useThree((state) => state.scene);
  const tension = useRef(0);
  const uniforms = useMemo(
    () => ({
      uTop: { value: new THREE.Color("#070b12") },
      uHorizon: { value: new THREE.Color("#0b1320") },
      uWarm: { value: new THREE.Color("#3b140c") },
      uTension: { value: 0 },
      uTime: timeUniform,
    }),
    [],
  );

  useFrame((_, delta) => {
    const snapshot = getTopologySnapshot();
    let maxLv = 0;
    let attacking = false;
    snapshot.nodes.forEach((node) => {
      if (node.lv > maxLv) maxLv = node.lv;
      if (node.active) attacking = true;
    });
    const target = maxLv >= 3 ? 1 : maxLv === 2 ? 0.62 : attacking ? 0.34 : 0;
    tension.current = damp(tension.current, target, 1.9, delta);
    uniforms.uTension.value = tension.current;
    const fog = scene.fog as THREE.FogExp2 | null;
    if (fog) {
      fog.color.copy(CHAMBER_FOG).lerp(CHAMBER_FOG_TENSE, tension.current * 0.5);
    }
  });

  return (
    <mesh frustumCulled={false} renderOrder={-100} scale={1}>
      <sphereGeometry args={[45, 40, 24]} />
      <shaderMaterial
        uniforms={uniforms}
        vertexShader={backdropVertex}
        fragmentShader={backdropFragment}
        side={THREE.BackSide}
        depthWrite={false}
        depthTest={false}
        toneMapped={false}
      />
    </mesh>
  );
}

export function ThreatLight() {
  const lightRef = useRef<THREE.PointLight>(null);
  const position = useRef(new THREE.Vector3(0, 1.1, 2));
  const color = useRef(new THREE.Color("#fb923c"));
  const targetColor = useMemo(() => new THREE.Color(), []);
  const targetPosition = useMemo(() => new THREE.Vector3(), []);
  const intensity = useRef(0);

  useFrame((_, delta) => {
    const snapshot = getTopologySnapshot();
    let bestScore = -1;
    let bestIndex = -1;
    let targetLevel = 0;
    snapshot.nodes.forEach((node) => {
      if (node.lv < 2) return;
      const score = node.lv * 100 + node.risk + (node.active ? 26 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestIndex = node.id;
        targetLevel = node.lv;
      }
    });

    const hasThreat = bestIndex >= 0;
    if (hasThreat) {
      const slots = endpointSlots(snapshot.count);
      const slot = slots[Math.max(0, Math.min(bestIndex, slots.length - 1))];
      if (slot) targetPosition.set(slot.x, 0.98, slot.z);
      targetColor.copy(targetLevel >= 3 ? THREAT_CRIMSON : THREAT_AMBER);
    }

    const blend = 1 - Math.exp(-delta * 4);
    if (hasThreat) position.current.lerp(targetPosition, blend);
    color.current.lerp(targetColor, blend);
    intensity.current = damp(intensity.current, hasThreat ? (targetLevel >= 3 ? 26 : 17) : 0, 3.2, delta);

    const light = lightRef.current;
    if (!light) return;
    light.position.copy(position.current);
    light.color.copy(color.current);
    light.intensity = intensity.current;
  });

  return <pointLight ref={lightRef} position={[0, 1.1, 2]} color="#fb923c" intensity={0} distance={8} decay={2} />;
}

export function Atmosphere({ count }: { count: number }) {
  return (
    <>
      <color attach="background" args={["#070b12"]} />
      <fogExp2 attach="fog" args={["#0b1320", 0.03]} />

      <ChamberBackdrop />
      <TimeSync />

      <Environment resolution={256} frames={1}>
        <color attach="background" args={["#04080f"]} />
        <Lightformer
          form="rect"
          intensity={7.5}
          color="#e6eef8"
          scale={[12, 5, 1]}
          position={[0, 9.5, -2]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={19}
          color="#f8fbff"
          scale={[1.9, 7.5, 1]}
          position={[8, 5.5, 5.2]}
          target={[0, 0.6, 0.5]}
        />
        <Lightformer
          form="rect"
          intensity={12}
          color="#e9f0f8"
          scale={[4.2, 2.4, 1]}
          position={[6, 4, 11]}
          target={[0, 0.8, 0.8]}
        />
        <Lightformer
          form="rect"
          intensity={6.5}
          color="#2f7fae"
          scale={[2.6, 8.5, 1]}
          position={[-8.5, 3.8, -2.5]}
          target={[0, 0.6, 0]}
        />
        <Lightformer
          form="rect"
          intensity={3.2}
          color="#24527f"
          scale={[10, 4, 1]}
          position={[0, 4.5, -11]}
          target={[0, 0.5, 0]}
        />
        <Lightformer
          form="circle"
          intensity={2.6}
          color="#1d7d94"
          scale={4.5}
          position={[3, 10, -8]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={10}
          color="#eef5ff"
          scale={[9, 1.0, 1]}
          position={[0, 8.8, 1.5]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={12}
          color="#f4f8ff"
          scale={[0.9, 4.6, 1]}
          position={[6.5, 3.4, 9.5]}
          target={[0, 0.8, 1]}
        />
        <Lightformer
          form="rect"
          intensity={9.5}
          color="#9bd8ff"
          scale={[1.1, 5.2, 1]}
          position={[-7, 4.2, -6.5]}
          target={[0, 0.6, 0]}
        />
        <Lightformer
          form="rect"
          intensity={8.5}
          color="#d7e9ff"
          scale={[5.5, 2.8, 1]}
          position={[-1.5, 5.2, -10.5]}
          target={[0, 1, 1]}
        />
        <Lightformer
          form="rect"
          intensity={6.5}
          color="#e4eef9"
          scale={[2.0, 5, 1]}
          position={[-8, 4, 4]}
          target={[0, 0.8, 0]}
        />
      </Environment>

      <hemisphereLight args={["#b5cadf", "#070d16", 0.56]} />

      <directionalLight
        position={[7, 12, 9]}
        intensity={3.4}
        color="#edf4fc"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.00035}
        shadow-normalBias={0.025}
      >
        <orthographicCamera attach="shadow-camera" args={[-8, 8, 8, -8, 0.5, 34]} />
      </directionalLight>

      <directionalLight position={[-6, 6, 8]} intensity={0.72} color="#c6d9ec" />
      <directionalLight position={[-6, 4.5, -5]} intensity={0.66} color="#2f8fb8" />

      <ThreatLight />

      <ContactShadows
        key={`contact-shadows-${count}`}
        position={[0, 0.011, 0]}
        opacity={0.62}
        scale={12.6}
        blur={2.15}
        far={4.4}
        resolution={512}
        frames={1}
        color="#020611"
      />
    </>
  );
}

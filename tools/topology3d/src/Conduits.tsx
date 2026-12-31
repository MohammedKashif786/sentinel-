import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  CORE_POSITION,
  POD_BASE_Y,
  TERRACE_TOP,
  archPoints,
  endpointSlots,
  hostGroup,
  routerSlots,
  switchSlots,
} from "./layout";
import {
  ACCENT_AMBER,
  ACCENT_CRIMSON,
  ACCENT_ICE,
  ACCENT_ORANGE,
  conduitFragment,
  conduitVertex,
  timeUniform,
} from "./shaders";
import {
  getTopologySnapshot,
  subscribeTopology,
  type TopologySnapshot,
} from "./store";

type ConduitVariant = "backbone" | "uplink" | "lateral";

interface ConduitSpec {
  id: string;
  variant: ConduitVariant;
  points: THREE.Vector3[];
  hostIndex?: number;
  otherIndex?: number;
  phase: number;
}

interface LateralPair {
  from: number;
  to: number;
}

const damp = THREE.MathUtils.damp;
const routerMother = [0, 1, 2, 2, 2];
const SEVERED_COLOR = new THREE.Color("#8a2b1f");

function nodeActiveSpeed(activeBoost: number, warm: number) {
  return 0.18 + activeBoost * 1.05 + (warm > 0.5 ? 0.3 : 0);
}

function hashPhase(value: string) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 1000) / 1000;
}

function extractLateralPairs(snapshot: TopologySnapshot): LateralPair[] {
  const byName = new Map<string, number>();
  snapshot.nodes.forEach((node) => byName.set(node.name, node.id));
  const pairs = new Map<string, LateralPair & { flows: number }>();

  snapshot.edges.forEach((edge) => {
    if (edge.dst === "server") return;
    const src = byName.get(edge.src);
    const dst = byName.get(edge.dst);
    if (src === undefined || dst === undefined || src === dst) return;
    if (src >= snapshot.count || dst >= snapshot.count) return;

    const srcNode = snapshot.nodes[src];
    const dstNode = snapshot.nodes[dst];
    let from = src;
    let to = dst;
    if (dstNode.active && !srcNode.active) {
      from = dst;
      to = src;
    }

    const key = `${Math.min(src, dst)}-${Math.max(src, dst)}`;
    const existing = pairs.get(key);
    if (!existing) {
      pairs.set(key, { from, to, flows: edge.flows });
      return;
    }
    existing.flows += edge.flows;
    if (srcNode.active && !snapshot.nodes[existing.from].active) {
      existing.from = from;
      existing.to = to;
    }
  });

  return [...pairs.entries()]
    .map(([key, pair]) => ({ key, from: pair.from, to: pair.to }))
    .sort((a, b) => a.key.localeCompare(b.key))
    .map(({ from, to }) => ({ from, to }));
}

function useLateralPairs(): LateralPair[] {
  const [pairs, setPairs] = useState<LateralPair[]>(() => extractLateralPairs(getTopologySnapshot()));
  const keyRef = useRef(pairs.map((p) => `${p.from}>${p.to}`).join("|"));

  useEffect(() => {
    const update = () => {
      const next = extractLateralPairs(getTopologySnapshot());
      const key = next.map((p) => `${p.from}>${p.to}`).join("|");
      if (key !== keyRef.current) {
        keyRef.current = key;
        setPairs(next);
      }
    };
    update();
    return subscribeTopology(update);
  }, []);

  return pairs;
}

function buildStructuralSpecs(count: number): ConduitSpec[] {
  const specs: ConduitSpec[] = [];
  const routers = routerSlots();
  const switches = switchSlots();
  const pods = endpointSlots(count);

  routers.forEach((router, index) => {
    const start = new THREE.Vector3(
      router.x * 0.24,
      TERRACE_TOP + 0.2,
      CORE_POSITION.z,
    );
    const end = new THREE.Vector3(router.x, TERRACE_TOP + 0.44, router.z - 0.05);
    specs.push({
      id: `core-r${index}`,
      variant: "backbone",
      points: archPoints(start, end, { arch: 0.54, bendX: router.x * 0.06 }),
      phase: hashPhase(`core-r${index}`),
    });
  });

  switches.forEach((switchSlot, index) => {
    const router = routers[routerMother[index] ?? 1];
    const start = new THREE.Vector3(router.x, TERRACE_TOP + 0.25, router.z);
    const end = new THREE.Vector3(switchSlot.x, 0.2, switchSlot.z);
    specs.push({
      id: `router-s${index}`,
      variant: "backbone",
      points: archPoints(start, end, { arch: 0.46 + Math.abs(switchSlot.x) * 0.035 }),
      phase: hashPhase(`router-s${index}`),
    });
  });

  pods.forEach((pod, index) => {
    const switchSlot = switches[hostGroup(index) % switches.length];
    const start = new THREE.Vector3(pod.x, POD_BASE_Y + 0.13, pod.z);
    const end = new THREE.Vector3(switchSlot.x, 0.16, switchSlot.z);
    specs.push({
      id: `uplink-${index}`,
      variant: "uplink",
      hostIndex: index,
      points: archPoints(start, end, {
        arch: 0.3 + start.distanceTo(end) * 0.06,
        bendX: (pod.x - switchSlot.x) * 0.1,
      }),
      phase: hashPhase(`uplink-${index}`),
    });
  });

  return specs;
}

function buildLateralSpecs(pairs: LateralPair[], count: number): ConduitSpec[] {
  const pods = endpointSlots(count);
  return pairs.flatMap((pair) => {
    const from = pods[pair.from];
    const to = pods[pair.to];
    if (!from || !to) return [];
    const start = new THREE.Vector3(from.x, POD_BASE_Y + 0.3, from.z);
    const end = new THREE.Vector3(to.x, POD_BASE_Y + 0.28, to.z);
    const distance = start.distanceTo(end);
    return [
      {
        id: `lateral-${pair.from}-${pair.to}`,
        variant: "lateral" as const,
        hostIndex: pair.from,
        otherIndex: pair.to,
        points: archPoints(start, end, {
          arch: 0.98 + distance * 0.055,
          bendZ: (from.z + to.z) * 0.018,
        }),
        phase: hashPhase(`lateral-${pair.from}-${pair.to}`),
      },
    ];
  });
}

function Conduit({ spec }: { spec: ConduitSpec }) {
  const outerMaterial = useRef<THREE.MeshStandardMaterial>(null);
  const outerOpacity = useRef(spec.variant === "backbone" ? 0.72 : 0.64);
  const warmRef = useRef(0);
  const severedRef = useRef(0);
  const intensityRef = useRef(0.86);
  const speedRef = useRef(0.2);
  const densityRef = useRef(1.0);
  const sharpRef = useRef(0);
  const colorRef = useRef(ACCENT_ICE.clone());

  const curve = useMemo(
    () => new THREE.CatmullRomCurve3(spec.points, false, "centripetal", 0.5),
    [spec.points],
  );
  const outerGeometry = useMemo(
    () => new THREE.TubeGeometry(curve, 44, spec.variant === "lateral" ? 0.039 : 0.038, 6, false),
    [curve, spec.variant],
  );
  const innerGeometry = useMemo(
    () => new THREE.TubeGeometry(curve, 64, spec.variant === "lateral" ? 0.018 : 0.017, 5, false),
    [curve, spec.variant],
  );

  const uniforms = useMemo(
    () => ({
      uIdle: { value: ACCENT_ICE.clone() },
      uWarmColor: { value: ACCENT_AMBER.clone() },
      uSeveredColor: { value: SEVERED_COLOR.clone() },
      uTime: timeUniform,
      uSpeed: { value: 0.2 },
      uDensity: { value: 1.0 },
      uWarm: { value: 0 },
      uSevered: { value: 0 },
      uIntensity: { value: 0.86 },
      uSharp: { value: 0 },
      uPhase: { value: spec.phase },
    }),
    [spec.phase],
  );

  useFrame((_, delta) => {
    const snapshot = getTopologySnapshot();
    let targetWarm = 0.02;
    let targetSevered = 0;
    let targetIntensity = 0.68;
    let targetSpeed = spec.variant === "backbone" ? 0.15 : 0.19;
    let targetDensity = spec.variant === "backbone" ? 1.0 : 1.05;
    let targetSharp = spec.variant === "backbone" ? 0.06 : 0.1;
    const targetColor = colorRef.current;

    if (spec.variant === "uplink" && spec.hostIndex !== undefined) {
      const node = snapshot.nodes[spec.hostIndex];
      if (!node) return;
      let flows = 0;
      snapshot.edges.forEach((edge) => {
        if (edge.dst === "server" && edge.src === node.name) flows += edge.flows;
      });
      const lv = node.lv;
      targetSevered = lv === 3 ? 1 : 0;
      targetWarm = lv >= 3 ? 1 : lv === 2 ? 0.92 : node.active ? 0.78 : lv === 1 ? 0.5 : 0.04;
      if (lv >= 3) targetColor.copy(ACCENT_CRIMSON);
      else if (lv === 2) targetColor.copy(ACCENT_ORANGE);
      else if (lv === 1 || node.active) targetColor.copy(ACCENT_AMBER);
      else targetColor.copy(ACCENT_ICE);
      targetIntensity = 0.88 + Math.min(0.75, flows / 20) + (node.active ? 0.55 : 0);
      targetSpeed = node.active ? 1.06 : lv >= 2 ? 0.44 : 0.2 + Math.min(0.12, flows / 120);
      targetDensity = 1.0 + Math.min(0.55, flows / 30) + (node.active ? 0.18 : 0);
      targetSharp = Math.min(1, targetWarm * 0.95 + (node.active ? 0.35 : 0));
    } else if (spec.variant === "lateral" && spec.hostIndex !== undefined && spec.otherIndex !== undefined) {
      const a = snapshot.nodes[spec.hostIndex];
      const b = snapshot.nodes[spec.otherIndex];
      if (!a || !b) return;
      let flows = 0;
      snapshot.edges.forEach((edge) => {
        if (edge.dst === "server") return;
        if ((edge.src === a.name && edge.dst === b.name) || (edge.src === b.name && edge.dst === a.name)) {
          flows += edge.flows;
        }
      });
      const activeBoost = (a.active ? 1 : 0) + (b.active ? 1 : 0);
      const lv = Math.max(a.lv, b.lv);
      targetSevered = a.lv === 3 || b.lv === 3 ? 1 : 0;
      targetWarm = activeBoost > 0 ? 1 : lv >= 2 ? 0.9 : Math.max((a.p - 0.1) / 0.4, (b.p - 0.1) / 0.4, 0.05);
      targetWarm = Math.min(1, Math.max(0, targetWarm));
      if (lv >= 3) targetColor.copy(ACCENT_CRIMSON);
      else if (lv === 2) targetColor.copy(ACCENT_ORANGE);
      else if (activeBoost > 0 || targetWarm > 0.45) targetColor.copy(ACCENT_AMBER);
      else targetColor.copy(ACCENT_ICE);
      targetIntensity = 0.8 + Math.min(1.0, flows / 11) + activeBoost * 0.42;
      targetSpeed = nodeActiveSpeed(activeBoost, targetWarm);
      targetDensity = 1.0 + Math.min(0.65, flows / 18) + activeBoost * 0.1;
      targetSharp = Math.min(1, activeBoost > 0 ? 1 : 0.25 + targetWarm * 0.7);
    } else {
      const anyThreat = snapshot.nodes.some((node) => node.lv >= 2 || node.active);
      targetWarm = anyThreat ? 0.16 : 0.02;
      targetColor.copy(ACCENT_ICE);
      targetIntensity = anyThreat ? 1.12 : 0.86;
      targetSpeed = anyThreat ? 0.24 : 0.16;
      targetDensity = 1.0;
      targetSharp = 0.05;
    }

    warmRef.current = damp(warmRef.current, targetWarm, 4.5, delta);
    severedRef.current = damp(severedRef.current, targetSevered, 5, delta);
    intensityRef.current = damp(intensityRef.current, targetIntensity, 4, delta);
    speedRef.current = damp(speedRef.current, targetSpeed, 3.5, delta);
    densityRef.current = damp(densityRef.current, targetDensity, 3.5, delta);
    sharpRef.current = damp(sharpRef.current, targetSharp, 4.5, delta);

    uniforms.uWarm.value = warmRef.current;
    uniforms.uSevered.value = severedRef.current;
    uniforms.uIntensity.value = intensityRef.current;
    uniforms.uSpeed.value = speedRef.current;
    uniforms.uDensity.value = densityRef.current;
    uniforms.uSharp.value = sharpRef.current;
    uniforms.uWarmColor.value.copy(targetColor);

    const targetOuter = spec.variant === "backbone" ? 0.72 : targetSevered > 0.5 ? 0.34 : 0.64;
    outerOpacity.current = damp(outerOpacity.current, targetOuter, 4, delta);
    if (outerMaterial.current) outerMaterial.current.opacity = outerOpacity.current;
  });

  return (
    <group>
      <mesh geometry={outerGeometry} renderOrder={1} frustumCulled={false}>
        <meshStandardMaterial
          ref={outerMaterial}
          color="#1c2c3d"
          metalness={0.8}
          roughness={0.3}
          transparent
          opacity={spec.variant === "backbone" ? 0.68 : 0.6}
          depthWrite={false}
          envMapIntensity={1.55}
        />
      </mesh>
      <mesh geometry={innerGeometry} renderOrder={2} frustumCulled={false}>
        <shaderMaterial
          uniforms={uniforms}
          vertexShader={conduitVertex}
          fragmentShader={conduitFragment}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

export function Conduits({ count }: { count: number }) {
  const lateralPairs = useLateralPairs();
  const structural = useMemo(() => buildStructuralSpecs(count), [count]);
  const lateral = useMemo(
    () => buildLateralSpecs(lateralPairs, count),
    [lateralPairs, count],
  );

  return (
    <group>
      {structural.map((spec) => (
        <Conduit key={spec.id} spec={spec} />
      ))}
      {lateral.map((spec) => (
        <Conduit key={spec.id} spec={spec} />
      ))}
    </group>
  );
}

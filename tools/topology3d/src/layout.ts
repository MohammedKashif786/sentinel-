import * as THREE from "three";

export const PLINTH_RADIUS = 5.9;
export const TERRACE_TOP = 0.22;
export const POD_BASE_Y = 0.04;
export const TERRACE_CENTER_Z = -1.15;
export const TERRACE_RADIUS = 4.15;
export const TERRACE_FRONT_Z = -0.15;

export const HOST_GROUPS = [0, 1, 2, 3, 4, 4];
export const hostGroup = (index: number) => HOST_GROUPS[index % HOST_GROUPS.length];

export interface Slot {
  x: number;
  y: number;
  z: number;
  rotY: number;
}

export const CORE_POSITION = new THREE.Vector3(0, TERRACE_TOP, -2.25);

export function routerSlots(): Slot[] {
  return [-1, 0, 1].map((t) => ({
    x: t * 2.48,
    y: TERRACE_TOP,
    z: -1.06 + t * t * 0.5,
    rotY: t * 0.34,
  }));
}

export function switchSlots(): Slot[] {
  return [-1, -0.5, 0, 0.5, 1].map((t) => ({
    x: t * 4.06,
    y: 0,
    z: 0.66 + t * t * 0.58,
    rotY: t * 0.3,
  }));
}

export function endpointSlots(count: number): Slot[] {
  const n = Math.max(1, count);
  return Array.from({ length: n }, (_, i) => {
    const t = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
    const angle = (t * 58 * Math.PI) / 180;
    return {
      x: Math.sin(angle) * 4.62,
      y: POD_BASE_Y,
      z: 0.3 + Math.cos(angle) * 4.62,
      rotY: angle * 0.82,
    };
  });
}

export function archPoints(
  start: THREE.Vector3,
  end: THREE.Vector3,
  options: { arch?: number; bendX?: number; bendZ?: number } = {},
): THREE.Vector3[] {
  const distance = start.distanceTo(end);
  const arch = options.arch ?? Math.min(1.5, 0.3 + distance * 0.1);
  const bendX = options.bendX ?? 0;
  const bendZ = options.bendZ ?? 0;
  const at = (t: number, lift: number) =>
    start
      .clone()
      .lerp(end, t)
      .add(new THREE.Vector3(bendX * t, lift, bendZ * t));
  return [
    start.clone(),
    at(0.24, arch * 0.72),
    at(0.76, arch),
    end.clone(),
  ];
}

export const HERO_POSITION = new THREE.Vector3(8.9, 7.2, 11.1);
export const HERO_TARGET = new THREE.Vector3(0, 0.9, 0.85);
export const TOP_POSITION = new THREE.Vector3(0.01, 20.0, 2.6);
export const TOP_TARGET = new THREE.Vector3(0, 0.35, 0.15);

export function heroPose(aspect: number): { position: THREE.Vector3; target: THREE.Vector3 } {
  const scale = THREE.MathUtils.clamp(1.2 / Math.max(aspect, 0.5), 1, 1.38);
  return {
    position: HERO_TARGET.clone().add(HERO_POSITION.clone().sub(HERO_TARGET).multiplyScalar(scale)),
    target: HERO_TARGET.clone(),
  };
}

export function topPose(aspect: number): { position: THREE.Vector3; target: THREE.Vector3 } {
  const scale = THREE.MathUtils.clamp(1.22 / Math.max(aspect, 0.5), 1, 1.55);
  return {
    position: TOP_TARGET.clone().add(TOP_POSITION.clone().sub(TOP_TARGET).multiplyScalar(scale)),
    target: TOP_TARGET.clone(),
  };
}

export function focusPose(index: number, count: number, aspect: number): { position: THREE.Vector3; target: THREE.Vector3 } {
  const slots = endpointSlots(count);
  const slot = slots[Math.min(Math.max(index, 0), slots.length - 1)];
  const target = new THREE.Vector3(slot.x, 0.62, slot.z);
  const outward = new THREE.Vector3(slot.x, 0, slot.z - 0.3).normalize();
  const tangent = new THREE.Vector3(-outward.z, 0, outward.x);
  const fit = THREE.MathUtils.clamp(1.05 / Math.max(aspect, 0.5), 1, 1.28);
  const position = target
    .clone()
    .addScaledVector(outward, 3.9 * fit)
    .addScaledVector(tangent, 1.15)
    .add(new THREE.Vector3(0, 2.0, 0));
  return { position, target };
}

import { useEffect, useRef, type ComponentRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import {
  HERO_POSITION,
  HERO_TARGET,
  focusPose,
  heroPose,
  topPose,
} from "./layout";
import type { CameraMode } from "./types";

export interface CameraCommand {
  mode: CameraMode;
  nonce: number;
}

interface CameraRigProps {
  command: CameraCommand;
  selected: number;
  count: number;
  onModeChange: (mode: CameraMode) => void;
}

interface OrbitLike {
  getAzimuthalAngle: () => number;
  getPolarAngle: () => number;
  setAzimuthalAngle: (angle: number) => void;
  setPolarAngle: (angle: number) => void;
}

const MIN_POLAR = 0.085;
const MAX_POLAR = Math.PI / 2 - 0.055;

function anglesFor(position: THREE.Vector3, target: THREE.Vector3) {
  const offset = position.clone().sub(target);
  const radius = Math.max(offset.length(), 0.0001);
  return {
    azimuth: Math.atan2(offset.x, offset.z),
    polar: Math.acos(THREE.MathUtils.clamp(offset.y / radius, -1, 1)),
  };
}

function fitZoomFor(aspect: number) {
  return THREE.MathUtils.clamp(aspect, 0.55, 1);
}

function applyFitZoom(camera: THREE.Camera, aspect: number) {
  if (!(camera instanceof THREE.PerspectiveCamera)) return;
  const zoom = fitZoomFor(aspect);
  if (Math.abs(camera.zoom - zoom) < 0.002) return;
  camera.zoom = zoom;
  camera.updateProjectionMatrix();
}

function shortestAngleDelta(from: number, to: number) {
  let delta = to - from;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

export function CameraRig({ command, selected, count, onModeChange }: CameraRigProps) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const size = useThree((state) => state.size);
  const aspect = size.width / Math.max(1, size.height);

  const aspectRef = useRef(aspect);
  const selectedRef = useRef(selected);
  const countRef = useRef(count);
  const modeRef = useRef<CameraMode>("hero");
  const glidingRef = useRef(true);
  const driftRef = useRef(true);
  const initialisedRef = useRef(false);
  const pointerRef = useRef({ x: 0, y: 0 });
  const baseAnglesRef = useRef({ azimuth: 0, polar: 1.1 });
  const goalPositionRef = useRef(HERO_POSITION.clone());
  const goalTargetRef = useRef(HERO_TARGET.clone());

  selectedRef.current = selected;
  countRef.current = count;

  const applyMode = (requested: CameraMode, nextAspect: number) => {
    const resolved: CameraMode =
      requested === "reset" ? "hero" : requested === "manual" ? "hero" : requested;
    const selectedIndex = selectedRef.current;
    const podCount = countRef.current;
    const pose =
      resolved === "top-down"
        ? topPose(nextAspect)
        : resolved === "focus"
          ? focusPose(selectedIndex, podCount, nextAspect)
          : heroPose(nextAspect);

    goalPositionRef.current.copy(pose.position);
    goalTargetRef.current.copy(pose.target);
    baseAnglesRef.current = anglesFor(pose.position, pose.target);
    modeRef.current = resolved;
    driftRef.current = resolved === "hero";
    glidingRef.current = true;
    onModeChange(resolved);
  };

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    applyFitZoom(camera, aspectRef.current);
    const pose = heroPose(aspectRef.current);
    camera.position.copy(pose.position);
    controls.target.copy(pose.target);
    camera.lookAt(pose.target);
    controls.update();
    applyMode("hero", aspectRef.current);
    initialisedRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!initialisedRef.current || !controlsRef.current) return;
    applyMode(command.mode, aspectRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [command.nonce]);

  useEffect(() => {
    const previous = aspectRef.current;
    aspectRef.current = aspect;
    applyFitZoom(camera, aspect);
    if (!initialisedRef.current || Math.abs(previous - aspect) < 0.002) return;
    if (modeRef.current === "hero" && (driftRef.current || glidingRef.current)) {
      applyMode("hero", aspect);
    } else if (modeRef.current === "top-down") {
      applyMode("top-down", aspect);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aspect]);

  useEffect(() => {
    const canvas = gl.domElement;
    const onPointerMove = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerRef.current.x = THREE.MathUtils.clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
      pointerRef.current.y = THREE.MathUtils.clamp(((event.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
    };
    const onPointerLeave = () => {
      pointerRef.current.x = 0;
      pointerRef.current.y = 0;
    };
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerleave", onPointerLeave);
    return () => {
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [gl]);

  const handleStart = () => {
    glidingRef.current = false;
    driftRef.current = false;
    if (modeRef.current !== "manual") {
      modeRef.current = "manual";
      onModeChange("manual");
    }
  };

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const dt = Math.min(delta, 0.1);
    const orbit = controls as unknown as OrbitLike;

    if (glidingRef.current) {
      const blend = 1 - Math.exp(-dt * 4.35);
      camera.position.lerp(goalPositionRef.current, blend);
      controls.target.lerp(goalTargetRef.current, blend);
      const distance = camera.position.distanceTo(goalPositionRef.current);
      const targetDistance = controls.target.distanceTo(goalTargetRef.current);
      if (distance < 0.035 && targetDistance < 0.015) {
        camera.position.copy(goalPositionRef.current);
        controls.target.copy(goalTargetRef.current);
        glidingRef.current = false;
      }
    } else if (driftRef.current && modeRef.current === "hero") {
      const base = baseAnglesRef.current;
      const targetAzimuth = base.azimuth + pointerRef.current.x * 0.085;
      const targetPolar = THREE.MathUtils.clamp(
        base.polar + pointerRef.current.y * 0.036,
        MIN_POLAR + 0.03,
        MAX_POLAR - 0.05,
      );
      const blend = 1 - Math.exp(-dt * 2.6);
      const currentAzimuth = orbit.getAzimuthalAngle();
      const currentPolar = orbit.getPolarAngle();
      orbit.setAzimuthalAngle(currentAzimuth + shortestAngleDelta(currentAzimuth, targetAzimuth) * blend);
      orbit.setPolarAngle(currentPolar + (targetPolar - currentPolar) * blend);
    }

    controls.update();
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={0.075}
      rotateSpeed={0.56}
      zoomSpeed={0.72}
      minDistance={4.35}
      maxDistance={29}
      minPolarAngle={MIN_POLAR}
      maxPolarAngle={MAX_POLAR}
      onStart={handleStart}
    />
  );
}

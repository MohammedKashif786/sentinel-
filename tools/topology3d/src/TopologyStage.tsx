import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import { CameraRig, type CameraCommand } from "./CameraRig";
import { ContextLossListener, ReadySignal } from "./Atmosphere";
import { Hud } from "./Hud";
import { HERO_POSITION } from "./layout";
import { Scene } from "./Scene";
import {
  startTopologySync,
  stopTopologySync,
  useTopologySelector,
  useTopologySnapshot,
} from "./store";
import type { CameraMode } from "./types";

interface TopologyStageProps {
  onFallback: (reason: string) => void;
}

function useStageVisibility() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const element = document.getElementById("topology-3d-root");
    if (!element) return;
    const update = () => {
      setVisible(document.visibilityState !== "hidden" && element.offsetParent !== null);
    };
    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          setVisible(Boolean(entry?.isIntersecting) && document.visibilityState !== "hidden");
        },
        { threshold: 0.01 },
      );
      observer.observe(element);
    }
    document.addEventListener("visibilitychange", update);
    update();
    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  return visible;
}

export function TopologyStage({ onFallback }: TopologyStageProps) {
  const snapshot = useTopologySnapshot();
  const count = useTopologySelector((state) => state.count);
  const selected = useTopologySelector((state) => state.selected);
  const visible = useStageVisibility();
  const [cameraMode, setCameraMode] = useState<CameraMode>("hero");
  const [command, setCommand] = useState<CameraCommand>({ mode: "hero", nonce: 0 });
  const lastSelected = useRef(selected);
  const dpr = useMemo(() => Math.min(typeof window === "undefined" ? 1 : window.devicePixelRatio || 1, 1.5), []);

  useEffect(() => {
    startTopologySync();
    return () => stopTopologySync();
  }, []);

  useEffect(() => {
    if (selected !== lastSelected.current) {
      lastSelected.current = selected;
      setCommand((previous) => ({ mode: "focus", nonce: previous.nonce + 1 }));
    }
  }, [selected]);

  const handleModeChange = useCallback((mode: CameraMode) => {
    setCameraMode(mode);
  }, []);

  const handlePreset = useCallback((mode: "hero" | "top-down" | "focus" | "reset") => {
    setCommand((previous) => ({ mode, nonce: previous.nonce + 1 }));
  }, []);

  return (
    <div
      className="topo3d-stage"
      role="group"
      aria-label="Interactive 3D network topology. Drag to orbit, scroll to zoom, and click an endpoint pod to select it."
    >
      <Canvas
        className="topo3d-canvas"
        shadows
        frameloop={visible ? "always" : "demand"}
        dpr={[1, dpr]}
        camera={{ fov: 34, near: 0.1, far: 100, position: [HERO_POSITION.x, HERO_POSITION.y, HERO_POSITION.z] }}
        gl={{ antialias: true, alpha: false, powerPreference: "high-performance", stencil: false }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.2;
          gl.outputColorSpace = THREE.SRGBColorSpace;
          gl.shadowMap.enabled = true;
          gl.shadowMap.type = THREE.PCFShadowMap;
        }}
        fallback={<div className="topo3d-webgl-error">WebGL is unavailable in this browser.</div>}
      >
        <ContextLossListener onLost={() => onFallback("WebGL context lost")} />
        <ReadySignal />
        <Suspense fallback={null}>
          <Scene count={count} />
          <CameraRig
            command={command}
            selected={selected}
            count={count}
            onModeChange={handleModeChange}
          />
        </Suspense>
      </Canvas>
      <Hud snapshot={snapshot} cameraMode={cameraMode} onPreset={handlePreset} />
    </div>
  );
}

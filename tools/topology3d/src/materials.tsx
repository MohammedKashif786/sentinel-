import type { ThreeElements } from "@react-three/fiber";
import { getProceduralTextures } from "./textures";

type StandardProps = ThreeElements["meshStandardMaterial"];
type PresetName = "chassis" | "anodized" | "trim" | "dark" | "dock" | "cowl";

const PRESETS: Record<PresetName, StandardProps> = {
  chassis: {
    color: "#1f2b3d",
    metalness: 0.85,
    roughness: 0.28,
    envMapIntensity: 2.05,
  },
  anodized: {
    color: "#131d2c",
    metalness: 0.74,
    roughness: 0.46,
    envMapIntensity: 1.55,
  },
  trim: {
    color: "#8498b0",
    metalness: 0.95,
    roughness: 0.21,
    envMapIntensity: 2.0,
  },
  dark: {
    color: "#05090f",
    metalness: 0.35,
    roughness: 0.72,
    envMapIntensity: 0.55,
  },
  dock: {
    color: "#101b2a",
    metalness: 0.8,
    roughness: 0.33,
    envMapIntensity: 1.7,
  },
  cowl: {
    color: "#2a3a50",
    metalness: 0.88,
    roughness: 0.24,
    envMapIntensity: 2.2,
  },
};

interface MetalMaterialProps extends StandardProps {
  variant?: PresetName;
  brushed?: boolean;
}

export function MetalMaterial({ variant = "chassis", brushed, ...rest }: MetalMaterialProps) {
  const textures = getProceduralTextures();
  const preset = PRESETS[variant];
  const useBrush = brushed ?? variant !== "dark";
  const useRoughnessMap = variant === "anodized" || variant === "dock";
  return (
    <meshStandardMaterial
      {...preset}
      {...(useBrush ? { bumpMap: textures.brushedBump, bumpScale: 0.018 } : {})}
      {...(useRoughnessMap ? { roughnessMap: textures.brushedRough } : {})}
      {...rest}
    />
  );
}

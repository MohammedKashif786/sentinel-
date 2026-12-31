import { useMemo } from "react";
import { RoundedBox } from "@react-three/drei";
import {
  CORE_POSITION,
  PLINTH_RADIUS,
  TERRACE_FRONT_Z,
  TERRACE_TOP,
} from "./layout";
import { createTerraceGeometry } from "./geometry";
import { MetalMaterial } from "./materials";
import { getProceduralTextures } from "./textures";

const clampAngles = Array.from({ length: 12 }, (_, i) => (i / 12) * Math.PI * 2);
const clampPositions = clampAngles.map((angle) => ({
  x: Math.cos(angle) * (PLINTH_RADIUS - 0.08),
  z: Math.sin(angle) * (PLINTH_RADIUS - 0.08),
  rotY: -angle + Math.PI / 2,
}));

export function Plinth() {
  const textures = useMemo(() => getProceduralTextures(), []);
  const terraceGeometry = useMemo(() => createTerraceGeometry(), []);

  return (
    <group>
      <mesh position={[0, -0.44, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[PLINTH_RADIUS + 0.12, PLINTH_RADIUS + 0.2, 0.2, 128, 1, false]} />
        <MetalMaterial variant="anodized" />
      </mesh>
      <mesh position={[0, -0.16, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[PLINTH_RADIUS, PLINTH_RADIUS + 0.05, 0.38, 128, 1, false]} />
        <MetalMaterial variant="chassis" />
      </mesh>

      <mesh position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[PLINTH_RADIUS - 0.13, 128]} />
        <meshStandardMaterial
          map={textures.deckMap}
          roughnessMap={textures.deckRough}
          emissive="#c3d3e2"
          emissiveMap={textures.deckMap}
          emissiveIntensity={0.085}
          color="#6b7684"
          metalness={0.28}
          roughness={0.77}
          envMapIntensity={0.22}
        />
      </mesh>

      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        <torusGeometry args={[PLINTH_RADIUS - 0.045, 0.05, 10, 180]} />
        <MetalMaterial variant="trim" />
      </mesh>

      {clampPositions.map((slot, i) => (
        <group key={`clamp-${i}`} position={[slot.x, -0.03, slot.z]} rotation={[0, slot.rotY, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.34, 0.075, 0.12]} />
            <MetalMaterial variant="trim" />
          </mesh>
          <mesh position={[0, 0.04, 0]}>
            <boxGeometry args={[0.16, 0.012, 0.045]} />
            <MetalMaterial variant="dark" brushed={false} />
          </mesh>
        </group>
      ))}

      <mesh geometry={terraceGeometry} receiveShadow castShadow>
        <MetalMaterial variant="anodized" />
      </mesh>

      <RoundedBox
        args={[7.62, 0.07, 0.075]}
        radius={0.03}
        smoothness={3}
        position={[0, TERRACE_TOP - 0.045, TERRACE_FRONT_Z + 0.055]}
        castShadow
        receiveShadow
      >
        <MetalMaterial variant="trim" />
      </RoundedBox>
      <mesh position={[0, TERRACE_TOP - 0.07, TERRACE_FRONT_Z + 0.012]}>
        <boxGeometry args={[7.3, 0.035, 0.02]} />
        <MetalMaterial variant="dark" brushed={false} />
      </mesh>

      <group position={[CORE_POSITION.x, TERRACE_TOP, CORE_POSITION.z]}>
        <mesh position={[0, 0.06, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[1.2, 1.28, 0.12, 64, 1, false]} />
          <MetalMaterial variant="anodized" />
        </mesh>
        <mesh position={[0, 0.122, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[1.08, 64]} />
          <meshStandardMaterial
            map={textures.deckMap}
            roughnessMap={textures.deckRough}
            color="#9aa5b3"
            metalness={0.3}
            roughness={0.68}
            envMapIntensity={0.28}
          />
        </mesh>
        <mesh position={[0, 0.11, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.19, 0.032, 8, 80]} />
          <MetalMaterial variant="trim" />
        </mesh>
      </group>
    </group>
  );
}

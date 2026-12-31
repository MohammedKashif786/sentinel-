import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { CORE_POSITION } from "./layout";
import { MetalMaterial } from "./materials";
import { getLabelTexture } from "./textures";
import { getTopologySnapshot } from "./store";
import { ACCENT_AMBER, ACCENT_CRIMSON, ACCENT_ICE, ACCENT_ORANGE } from "./shaders";

const ventFins = Array.from({ length: 9 }, (_, i) => 1.22 + i * 0.128);
const exhaustStacks: Array<[number, number]> = [
  [-0.22, -0.14],
  [0.22, -0.14],
];

export function CoreTier() {
  const labelTexture = useMemo(() => getLabelTexture("SENTINEL CORE", "core"), []);
  const barMaterial = useRef<THREE.MeshStandardMaterial>(null);
  const currentColor = useRef(new THREE.Color("#7dd3fc"));
  const targetColor = useMemo(() => new THREE.Color(), []);

  useFrame((state, delta) => {
    const material = barMaterial.current;
    if (!material) return;
    const snapshot = getTopologySnapshot();
    let maxLv = 0;
    let attacking = false;
    snapshot.nodes.forEach((node) => {
      if (node.lv > maxLv) maxLv = node.lv;
      if (node.active) attacking = true;
    });

    if (maxLv >= 3) targetColor.copy(ACCENT_CRIMSON);
    else if (maxLv === 2) targetColor.copy(ACCENT_ORANGE);
    else if (attacking) targetColor.copy(ACCENT_AMBER);
    else targetColor.copy(ACCENT_ICE);

    const blend = 1 - Math.exp(-delta * 3.4);
    currentColor.current.lerp(targetColor, blend);
    const threat = maxLv >= 3 ? 1 : maxLv === 2 ? 0.72 : attacking ? 0.38 : 0;
    const pulse = 0.82 + 0.18 * Math.sin(state.clock.elapsedTime * (1.5 + threat * 3.2));
    material.color.copy(currentColor.current);
    material.emissive.copy(currentColor.current);
    material.emissiveIntensity = (1.55 + threat * 1.1) * pulse;
  });

  return (
    <group position={[CORE_POSITION.x, CORE_POSITION.y + 0.12, CORE_POSITION.z]}>
      <RoundedBox args={[1.54, 0.22, 1.18]} radius={0.055} smoothness={3} position={[0, 0.11, 0]} castShadow receiveShadow>
        <MetalMaterial variant="anodized" />
      </RoundedBox>
      <RoundedBox args={[1.4, 0.1, 1.04]} radius={0.035} smoothness={3} position={[0, 0.27, 0]} castShadow receiveShadow>
        <MetalMaterial variant="dock" />
      </RoundedBox>

      <RoundedBox args={[1.2, 2.08, 0.9]} radius={0.05} smoothness={3} position={[0, 1.36, 0]} castShadow receiveShadow>
        <MetalMaterial variant="chassis" />
      </RoundedBox>

      <RoundedBox args={[1.36, 0.17, 1.06]} radius={0.04} smoothness={3} position={[0, 2.47, 0]} castShadow receiveShadow>
        <MetalMaterial variant="chassis" />
      </RoundedBox>
      <RoundedBox args={[0.92, 0.18, 0.78]} radius={0.035} smoothness={3} position={[0, 2.64, 0]} castShadow receiveShadow>
        <MetalMaterial variant="anodized" />
      </RoundedBox>
      <RoundedBox args={[0.64, 0.055, 0.54]} radius={0.02} smoothness={2} position={[0, 2.755, 0]} castShadow>
        <MetalMaterial variant="trim" />
      </RoundedBox>

      {[-0.655, 0.655].map((x) => (
        <group key={x} position={[x, 1.36, 0]}>
          <RoundedBox args={[0.075, 2.12, 0.82]} radius={0.022} smoothness={2} castShadow receiveShadow>
            <MetalMaterial variant="trim" />
          </RoundedBox>
          <mesh position={[0, 0.72, 0.415]}>
            <boxGeometry args={[0.045, 0.4, 0.014]} />
            <MetalMaterial variant="dark" brushed={false} />
          </mesh>
          <mesh position={[0, -0.62, 0.415]}>
            <boxGeometry args={[0.045, 0.28, 0.014]} />
            <MetalMaterial variant="dark" brushed={false} />
          </mesh>
        </group>
      ))}

      <RoundedBox args={[1.02, 1.96, 0.035]} radius={0.018} smoothness={2} position={[-0.015, 1.36, 0.458]} castShadow>
        <MetalMaterial variant="anodized" />
      </RoundedBox>

      <mesh position={[-0.015, 0.865, 0.482]}>
        <planeGeometry args={[0.98, 0.368]} />
        <meshBasicMaterial map={labelTexture} transparent toneMapped={false} opacity={0.88} />
      </mesh>

      <mesh position={[-0.12, 1.76, 0.483]}>
        <boxGeometry args={[0.74, 1.16, 0.018]} />
        <MetalMaterial variant="dark" brushed={false} />
      </mesh>
      {ventFins.map((y) => (
        <RoundedBox
          key={y}
          args={[0.74, 0.047, 0.07]}
          radius={0.012}
          smoothness={2}
          position={[-0.12, y, 0.505]}
          castShadow
        >
          <MetalMaterial variant="trim" />
        </RoundedBox>
      ))}

      <RoundedBox args={[1.02, 0.026, 0.036]} radius={0.008} smoothness={2} position={[-0.015, 2.36, 0.478]}>
        <MetalMaterial variant="trim" />
      </RoundedBox>

      <RoundedBox args={[0.105, 1.5, 0.05]} radius={0.016} smoothness={2} position={[0.43, 1.82, 0.476]}>
        <MetalMaterial variant="dark" brushed={false} />
      </RoundedBox>
      <mesh position={[0.43, 1.82, 0.504]}>
        <boxGeometry args={[0.05, 1.38, 0.026]} />
        <meshStandardMaterial
          ref={barMaterial}
          color="#7dd3fc"
          emissive="#7dd3fc"
          emissiveIntensity={1.8}
          roughness={0.25}
          metalness={0.1}
          toneMapped={false}
        />
      </mesh>
      <RoundedBox args={[0.125, 0.055, 0.06]} radius={0.016} smoothness={2} position={[0.43, 2.6, 0.48]}>
        <MetalMaterial variant="trim" />
      </RoundedBox>
      <RoundedBox args={[0.125, 0.055, 0.06]} radius={0.016} smoothness={2} position={[0.43, 1.04, 0.48]}>
        <MetalMaterial variant="trim" />
      </RoundedBox>

      {exhaustStacks.map(([x, z]) => (
        <group key={`exhaust-${x}`} position={[x, 2.83, z]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.082, 0.095, 0.13, 20]} />
            <MetalMaterial variant="trim" />
          </mesh>
          <mesh position={[0, 0.072, 0]}>
            <cylinderGeometry args={[0.062, 0.062, 0.018, 20]} />
            <MetalMaterial variant="dark" brushed={false} />
          </mesh>
        </group>
      ))}

      <mesh position={[0, 2.64, 0.392]}>
        <boxGeometry args={[0.5, 0.035, 0.02]} />
        <MetalMaterial variant="dark" brushed={false} />
      </mesh>

      {[
        [-0.52, 0.47, 0.47],
        [0.52, 0.47, 0.47],
        [-0.52, 0.47, -0.47],
        [0.52, 0.47, -0.47],
      ].map(([x, y, z]) => (
        <mesh key={`bolt-${x}-${z}`} position={[x, y, z]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.035, 0.035, 0.03, 6]} />
          <MetalMaterial variant="trim" />
        </mesh>
      ))}
    </group>
  );
}

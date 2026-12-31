import { useMemo } from "react";
import { RoundedBox } from "@react-three/drei";
import { routerSlots } from "./layout";
import { createCowlGeometry } from "./geometry";
import { MetalMaterial } from "./materials";

const portXs = [-0.36, -0.12, 0.12, 0.36];

function RouterModule({ index, slot }: { index: number; slot: ReturnType<typeof routerSlots>[number] }) {
  const cowlGeometry = useMemo(() => createCowlGeometry(1.14, 0.76, 0.28), []);
  return (
    <group position={[slot.x, slot.y, slot.z]} rotation={[0, slot.rotY, 0]}>
      <mesh position={[0, 0.07, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.38, 0.025, 1.0]} />
        <MetalMaterial variant="dark" brushed={false} />
      </mesh>

      <RoundedBox args={[1.34, 0.14, 0.98]} radius={0.05} smoothness={3} position={[0, 0.08, 0]} castShadow receiveShadow>
        <MetalMaterial variant="anodized" />
      </RoundedBox>
      <RoundedBox args={[1.24, 0.23, 0.86]} radius={0.055} smoothness={3} position={[0, 0.255, 0]} castShadow receiveShadow>
        <MetalMaterial variant="chassis" />
      </RoundedBox>

      <mesh geometry={cowlGeometry} position={[0, 0.355, -0.01]} castShadow receiveShadow>
        <MetalMaterial variant="cowl" />
      </mesh>

      <RoundedBox args={[0.6, 0.035, 0.34]} radius={0.014} smoothness={2} position={[0, 0.605, -0.16]} castShadow>
        <MetalMaterial variant="anodized" />
      </RoundedBox>
      {[-0.2, -0.07, 0.06, 0.19].map((x) => (
        <mesh key={x} position={[x, 0.625, -0.18]} castShadow>
          <boxGeometry args={[0.055, 0.014, 0.2]} />
          <MetalMaterial variant="dark" brushed={false} />
        </mesh>
      ))}

      <RoundedBox args={[1.12, 0.035, 0.07]} radius={0.016} smoothness={2} position={[0, 0.125, 0.42]} castShadow>
        <MetalMaterial variant="trim" />
      </RoundedBox>
      <RoundedBox args={[1.06, 0.165, 0.052]} radius={0.024} smoothness={2} position={[0, 0.235, 0.443]} castShadow>
        <MetalMaterial variant="anodized" />
      </RoundedBox>

      {portXs.map((x) => (
        <group key={x} position={[x, 0.238, 0.473]}>
          <RoundedBox args={[0.105, 0.078, 0.03]} radius={0.015} smoothness={2}>
            <MetalMaterial variant="trim" />
          </RoundedBox>
          <RoundedBox args={[0.072, 0.048, 0.034]} radius={0.01} smoothness={2} position={[0, 0, 0.008]}>
            <MetalMaterial variant="dark" brushed={false} />
          </RoundedBox>
        </group>
      ))}

      <mesh position={[0, 0.298, 0.467]}>
        <boxGeometry args={[0.16, 0.015, 0.018]} />
        <meshStandardMaterial color="#7dd3fc" emissive="#7dd3fc" emissiveIntensity={1.35} roughness={0.3} toneMapped={false} />
      </mesh>

      {[-1, 1].map((side) => (
        <group key={side} position={[side * 0.672, 0.39, -0.06]} rotation={[0, 0, side * -0.2]}>
          <RoundedBox args={[0.052, 0.27, 0.44]} radius={0.02} smoothness={2} castShadow>
            <MetalMaterial variant="trim" />
          </RoundedBox>
          <RoundedBox args={[0.058, 0.05, 0.38]} radius={0.018} smoothness={2} position={[0, 0.11, 0]}>
            <MetalMaterial variant="anodized" />
          </RoundedBox>
        </group>
      ))}

      <RoundedBox args={[0.98, 0.055, 0.075]} radius={0.02} smoothness={2} position={[0, 0.2, -0.435]} castShadow>
        <MetalMaterial variant="trim" />
      </RoundedBox>

      {[-0.5, 0.5].map((x) => (
        <mesh key={x} position={[x, 0.31, 0.32]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.028, 0.028, 0.03, 8]} />
          <MetalMaterial variant="trim" />
        </mesh>
      ))}

      <mesh position={[0, 0.035, 0]} receiveShadow>
        <boxGeometry args={[0.28, 0.008, 0.08]} />
        <meshStandardMaterial color="#0b1320" roughness={0.9} metalness={0} />
      </mesh>
      <group name={`router-${index + 1}`} />
    </group>
  );
}

export function RouterTier() {
  const slots = useMemo(() => routerSlots(), []);
  return (
    <group>
      {slots.map((slot, index) => (
        <RouterModule key={index} index={index} slot={slot} />
      ))}
    </group>
  );
}

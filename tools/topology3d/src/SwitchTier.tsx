import { useMemo } from "react";
import { RoundedBox } from "@react-three/drei";
import { switchSlots } from "./layout";
import { createBladeGeometry } from "./geometry";
import { MetalMaterial } from "./materials";

const portXs = [-0.34, -0.11, 0.12, 0.35];
const portRows = [0.038, -0.036];

function SwitchModule({ slot }: { slot: ReturnType<typeof switchSlots>[number] }) {
  const bladeGeometry = useMemo(() => createBladeGeometry(1.22, 0.56, 0.17), []);
  return (
    <group position={[slot.x, slot.y, slot.z]} rotation={[0, slot.rotY, 0]}>
      <RoundedBox args={[1.32, 0.055, 0.62]} radius={0.025} smoothness={2} position={[0, 0.035, 0]} castShadow receiveShadow>
        <MetalMaterial variant="anodized" />
      </RoundedBox>

      <mesh geometry={bladeGeometry} position={[0, 0.185, 0]} castShadow receiveShadow>
        <MetalMaterial variant="chassis" />
      </mesh>

      <RoundedBox args={[0.92, 0.032, 0.33]} radius={0.014} smoothness={2} position={[0, 0.282, -0.03]} castShadow>
        <MetalMaterial variant="anodized" />
      </RoundedBox>

      <group position={[0, 0.185, 0.286]} rotation={[-0.16, 0, 0]}>
        <RoundedBox args={[1.06, 0.165, 0.04]} radius={0.022} smoothness={2} castShadow>
          <MetalMaterial variant="anodized" />
        </RoundedBox>
        {portRows.map((y) =>
          portXs.map((x) => (
            <group key={`${x}-${y}`} position={[x, y, 0.028]}>
              <RoundedBox args={[0.095, 0.05, 0.022]} radius={0.008} smoothness={2}>
                <MetalMaterial variant="trim" />
              </RoundedBox>
              <RoundedBox args={[0.068, 0.03, 0.026]} radius={0.006} smoothness={2} position={[0, 0, 0.008]}>
                <MetalMaterial variant="dark" brushed={false} />
              </RoundedBox>
            </group>
          )),
        )}
        {[-0.485, 0.485].map((x) => (
          <mesh key={x} position={[x, 0.048, 0.026]}>
            <boxGeometry args={[0.018, 0.018, 0.014]} />
            <meshStandardMaterial
              color="#7dd3fc"
              emissive="#7dd3fc"
              emissiveIntensity={1.15}
              roughness={0.3}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>

      {[-1, 1].map((side) => (
        <RoundedBox
          key={side}
          args={[0.055, 0.155, 0.4]}
          radius={0.018}
          smoothness={2}
          position={[side * 0.64, 0.19, -0.015]}
          castShadow
        >
          <MetalMaterial variant="trim" />
        </RoundedBox>
      ))}

      <RoundedBox args={[0.34, 0.04, 0.095]} radius={0.018} smoothness={2} position={[0, 0.306, -0.09]} castShadow>
        <MetalMaterial variant="trim" />
      </RoundedBox>
      <RoundedBox args={[0.88, 0.1, 0.05]} radius={0.018} smoothness={2} position={[0, 0.19, -0.305]} castShadow>
        <MetalMaterial variant="anodized" />
      </RoundedBox>

      {[-0.45, 0.45].map((x) => (
        <mesh key={`lid-${x}`} position={[x, 0.302, 0.14]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.023, 0.023, 0.025, 8]} />
          <MetalMaterial variant="trim" />
        </mesh>
      ))}
    </group>
  );
}

export function SwitchTier() {
  const slots = useMemo(() => switchSlots(), []);
  return (
    <group>
      {slots.map((slot, index) => (
        <SwitchModule key={index} slot={slot} />
      ))}
    </group>
  );
}

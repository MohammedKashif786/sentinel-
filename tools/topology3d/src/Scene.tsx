import { Atmosphere } from "./Atmosphere";
import { Conduits } from "./Conduits";
import { CoreTier } from "./CoreTier";
import { EndpointTier } from "./EndpointPod";
import { Plinth } from "./Plinth";
import { RouterTier } from "./RouterTier";
import { SwitchTier } from "./SwitchTier";

export function Scene({ count }: { count: number }) {
  return (
    <>
      <Atmosphere count={count} />
      <Plinth />
      <CoreTier />
      <RouterTier />
      <SwitchTier />
      <EndpointTier count={count} />
      <Conduits count={count} />
    </>
  );
}

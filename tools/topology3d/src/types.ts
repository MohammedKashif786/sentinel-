export type RunMode = "live" | "replay";

export interface NodeSnapshot {
  id: number;
  name: string;
  risk: number;
  lv: number;
  p: number;
  att: number;
  conn: number;
  L: number;
  G: number;
  mode: string;
  extra: number;
  isolated: boolean;
  active: boolean;
}

export interface PredictEdge {
  src: string;
  dst: string;
  flows: number;
}

export interface TopologySnapshot {
  nodes: NodeSnapshot[];
  selected: number;
  count: number;
  runMode: RunMode;
  attackMode: string;
  backendState: string;
  edges: PredictEdge[];
  edgeSource: "live" | "fallback";
}

export type CameraMode = "hero" | "top-down" | "focus" | "reset" | "manual";

export interface TopologyBridge {
  getSnapshot: () => TopologySnapshot;
  selectEndpoint: (index: number) => void;
}

declare global {
  interface Window {
    SentinelTopologyBridge?: TopologyBridge;
    SentinelTopologyRefresh?: () => void;
    SentinelTopology3D?: {
      mount: () => boolean;
      unmount: () => void;
      isMounted: () => boolean;
    };
  }
}

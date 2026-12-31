import { useSyncExternalStore } from "react";
import type { NodeSnapshot, TopologySnapshot } from "./types";

export type { TopologySnapshot } from "./types";

const fallbackNodes: NodeSnapshot[] = [0, 1, 2, 3, 4, 5].map((id) => ({
  id,
  name: `h${id + 1}`,
  risk: 3,
  lv: 0,
  p: 0,
  att: 0,
  conn: 22,
  L: 3,
  G: 0,
  mode: "beacon",
  extra: 0,
  isolated: false,
  active: false,
}));

const fallbackSnapshot: TopologySnapshot = {
  nodes: fallbackNodes,
  selected: 3,
  count: 6,
  runMode: "live",
  attackMode: "beacon",
  backendState: "checking",
  edges: [],
  edgeSource: "fallback",
};

let current: TopologySnapshot = fallbackSnapshot;
let signature = "";
let timer: number | null = null;
const listeners = new Set<() => void>();

function sanitize(input: TopologySnapshot): TopologySnapshot {
  const nodes = Array.isArray(input.nodes) && input.nodes.length ? input.nodes : fallbackNodes;
  const count = Math.max(1, Math.min(nodes.length, Number(input.count) || nodes.length));
  return {
    ...input,
    nodes,
    count,
    selected: Math.max(0, Math.min(count - 1, Number(input.selected) || 0)),
    edges: Array.isArray(input.edges) ? input.edges : [],
    edgeSource: input.edgeSource === "live" ? "live" : "fallback",
  };
}

export function refreshSnapshot() {
  const bridge = window.SentinelTopologyBridge;
  if (!bridge) return;
  try {
    const next = sanitize(bridge.getSnapshot());
    if (!next.nodes.length) return;
    const nextSignature = JSON.stringify(next);
    if (nextSignature === signature) return;
    signature = nextSignature;
    current = next;
    listeners.forEach((listener) => listener());
  } catch (error) {
    console.warn("[topology3d] snapshot refresh failed", error);
  }
}

export function startTopologySync() {
  if (timer !== null) return;
  refreshSnapshot();
  timer = window.setInterval(refreshSnapshot, 90);
  window.addEventListener("sentinel:topology-sync", refreshSnapshot);
  window.SentinelTopologyRefresh = refreshSnapshot;
}

export function stopTopologySync() {
  if (timer !== null) {
    window.clearInterval(timer);
    timer = null;
  }
  window.removeEventListener("sentinel:topology-sync", refreshSnapshot);
  if (window.SentinelTopologyRefresh === refreshSnapshot) delete window.SentinelTopologyRefresh;
}

export function subscribeTopology(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getTopologySnapshot(): TopologySnapshot {
  return current;
}

export function useTopologySnapshot(): TopologySnapshot {
  return useSyncExternalStore(subscribeTopology, getTopologySnapshot, getTopologySnapshot);
}

export function useTopologySelector<T>(selector: (snapshot: TopologySnapshot) => T): T {
  return useSyncExternalStore(
    subscribeTopology,
    () => selector(current),
    () => selector(current),
  );
}

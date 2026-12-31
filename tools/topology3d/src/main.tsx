import { createRoot, type Root } from "react-dom/client";
import { TopologyErrorBoundary } from "./ErrorBoundary";
import { TopologyStage } from "./TopologyStage";
import type {} from "./types";

let reactRoot: Root | null = null;

function reportFallback(reason: string) {
  window.setTimeout(() => {
    window.dispatchEvent(new CustomEvent("sentinel:topology-fallback", { detail: { reason } }));
  }, 0);
}

function mount() {
  const container = document.getElementById("topology-3d-root");
  if (!container) return false;
  if (reactRoot) return true;
  container.dataset.state = "mounting";
  reactRoot = createRoot(container);
  reactRoot.render(
    <TopologyErrorBoundary onFallback={reportFallback}>
      <TopologyStage onFallback={reportFallback} />
    </TopologyErrorBoundary>,
  );
  return true;
}

function unmount() {
  if (reactRoot) {
    try {
      reactRoot.unmount();
    } catch (error) {
      console.warn("[topology3d] unmount warning", error);
    }
    reactRoot = null;
  }
  const container = document.getElementById("topology-3d-root");
  if (container) {
    container.replaceChildren();
    delete container.dataset.state;
  }
  document.body.style.cursor = "";
}

window.SentinelTopology3D = {
  mount,
  unmount,
  isMounted: () => reactRoot !== null,
};

if (document.getElementById("topology-3d-root")?.dataset.want3d === "1") {
  mount();
}

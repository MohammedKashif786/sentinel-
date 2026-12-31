import type { CameraMode, NodeSnapshot, TopologySnapshot } from "./types";

interface HudProps {
  snapshot: TopologySnapshot;
  cameraMode: CameraMode;
  onPreset: (mode: "hero" | "top-down" | "focus" | "reset") => void;
}

const CAMERA_LABEL: Record<CameraMode, string> = {
  hero: "HERO",
  "top-down": "TOP-DOWN",
  focus: "FOCUS",
  reset: "HERO",
  manual: "MANUAL",
};

const PRESETS: Array<{ mode: "hero" | "top-down" | "focus" | "reset"; label: string }> = [
  { mode: "hero", label: "Hero" },
  { mode: "top-down", label: "Top-Down" },
  { mode: "focus", label: "Focus Selected" },
  { mode: "reset", label: "Reset" },
];

function sourceLabel(snapshot: TopologySnapshot) {
  if (snapshot.runMode === "replay") {
    return snapshot.backendState === "live" ? "PYTORCH REPLAY" : "RECORDED RUN";
  }
  if (snapshot.backendState === "live") return "PYTORCH LIVE";
  if (snapshot.backendState === "fallback") return "BROWSER FALLBACK";
  return "CHECKING";
}

function pickStampNode(snapshot: TopologySnapshot): NodeSnapshot | undefined {
  const candidates = snapshot.nodes.filter((node) => node.lv >= 2);
  if (!candidates.length) return undefined;
  return candidates.sort((a, b) => {
    const score = (node: NodeSnapshot) =>
      node.lv * 100 + (node.active ? 20 : 0) + node.risk + (node.id === snapshot.selected ? 8 : 0);
    return score(b) - score(a);
  })[0];
}

export function Hud({ snapshot, cameraMode, onPreset }: HudProps) {
  const selected = snapshot.nodes[snapshot.selected] ?? snapshot.nodes[0];
  const stamp = pickStampNode(snapshot);
  const camera = CAMERA_LABEL[cameraMode] ?? "HERO";
  const source = sourceLabel(snapshot);

  const telemetry: Array<[string, string, boolean?]> = [
    ["CAM", camera],
    ["HOST", (selected?.name ?? "—").toUpperCase()],
    ["RISK", `${Math.round(selected?.risk ?? 0)}/100`],
    ["LSTM", `${Math.round(selected?.L ?? 0)}%`],
    ["GNN", `${Math.round(selected?.G ?? 0)}%`],
    ["SRC", source, true],
  ];

  return (
    <div className="topo-hud">
      <div className="topo-reticles" aria-hidden="true">
        <span className="topo-reticle tl" />
        <span className="topo-reticle tr" />
        <span className="topo-reticle bl" />
        <span className="topo-reticle br" />
      </div>

      <div className="topo-presets" role="group" aria-label="Camera presets">
        {PRESETS.map((preset) => (
          <button
            key={preset.mode}
            type="button"
            className="topo-preset"
            aria-pressed={preset.mode === "reset" ? false : cameraMode === preset.mode}
            onClick={() => onPreset(preset.mode)}
          >
            {preset.label}
          </button>
        ))}
      </div>

      {stamp ? (
        <div
          key={`${stamp.name}-${stamp.lv}`}
          className="topo-stamp"
          data-level={stamp.lv}
          role="status"
          aria-live="polite"
        >
          <span className="topo-stamp-mark" aria-hidden="true" />
          <span>{stamp.name.toUpperCase()}</span>
          <span className="topo-stamp-sep" aria-hidden="true">
            //
          </span>
          <span>{stamp.lv >= 3 ? "ISOLATED" : "RESTRICTED"}</span>
        </div>
      ) : null}

      <div className="topo-telemetry" aria-hidden="true">
        {telemetry.map(([key, value, live], index) => (
          <span className="topo-telemetry-item" key={key}>
            {index > 0 ? <span className="topo-telemetry-sep">//</span> : null}
            <span className="topo-telemetry-key">{key}:</span>
            <span className={live ? "topo-telemetry-value topo-telemetry-live" : "topo-telemetry-value"}>
              {value}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

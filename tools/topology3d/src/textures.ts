import * as THREE from "three";

interface ProceduralTextures {
  brushedBump: THREE.CanvasTexture;
  brushedRough: THREE.CanvasTexture;
  deckMap: THREE.CanvasTexture;
  deckRough: THREE.CanvasTexture;
}

let cached: ProceduralTextures | null = null;
const labelCache = new Map<string, THREE.CanvasTexture>();

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  colorSpace: THREE.ColorSpace = THREE.NoColorSpace,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = colorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function drawBrushedMetal(ctx: CanvasRenderingContext2D, seed: number, contrast: number) {
  const rand = mulberry32(seed);
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 1900; i += 1) {
    const y = rand() * 512;
    const length = 90 + rand() * 430;
    const x = rand() * 512 - 60;
    const shade = rand() > 0.5 ? 255 : 0;
    ctx.strokeStyle = `rgba(${shade},${shade},${shade},${(0.025 + rand() * 0.07) * contrast})`;
    ctx.lineWidth = 0.5 + rand() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + length, y + (rand() - 0.5) * 0.8);
    ctx.stroke();
  }

  for (let i = 0; i < 130; i += 1) {
    const y = rand() * 512;
    ctx.fillStyle = `rgba(0,0,0,${(0.015 + rand() * 0.055) * contrast})`;
    ctx.fillRect(0, y, 512, 0.6 + rand() * 1.4);
  }
}

function drawDeck(ctx: CanvasRenderingContext2D, roughness: boolean) {
  const size = 1024;
  const cx = size / 2;
  const cy = size / 2;
  ctx.fillStyle = roughness ? "#a7a7a7" : "#101824";
  ctx.fillRect(0, 0, size, size);

  const base = ctx.createRadialGradient(cx, cy, 10, cx, cy, size * 0.5);
  if (roughness) {
    base.addColorStop(0, "#b8b8b8");
    base.addColorStop(0.65, "#9c9c9c");
    base.addColorStop(1, "#d0d0d0");
  } else {
    base.addColorStop(0, "#23282f");
    base.addColorStop(0.55, "#151a20");
    base.addColorStop(1, "#080b10");
  }
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  const ink = roughness ? "rgba(255,255,255,0.2)" : "rgba(158,178,201,";
  const ring = (radius: number, width: number, alpha: number) => {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.lineWidth = width;
    ctx.strokeStyle = roughness ? ink : `${ink}${alpha})`;
    ctx.stroke();
  };

  ring(486, 6, 0.52);
  ring(472, 1.6, 0.62);
  ring(430, 1.2, 0.42);
  ring(380, 3, 0.48);
  ring(372, 1.3, 0.36);
  ring(322, 1.3, 0.42);
  ring(264, 1.8, 0.46);
  ring(202, 1.3, 0.44);
  ring(130, 1.3, 0.46);

  for (let i = 0; i < 120; i += 1) {
    const angle = (i / 120) * Math.PI * 2;
    const major = i % 10 === 0;
    const mid = i % 5 === 0;
    const inner = major ? 444 : mid ? 454 : 462;
    const outer = 481;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
    ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
    ctx.lineWidth = major ? 1.8 : 0.8;
    ctx.strokeStyle = roughness ? "rgba(255,255,255,0.2)" : `rgba(150,222,255,${major ? 0.74 : 0.38})`;
    ctx.stroke();
  }

  // Radial seam marks on the outer measurement track.
  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * Math.PI * 2 + Math.PI / 12;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * 395, cy + Math.sin(angle) * 395);
    ctx.lineTo(cx + Math.cos(angle) * 486, cy + Math.sin(angle) * 486);
    ctx.lineWidth = 0.6;
    ctx.strokeStyle = roughness ? "rgba(0,0,0,0.15)" : "rgba(148,190,225,0.25)";
    ctx.stroke();
  }

  // Micro measurement ticks along concentric rings.
  const rand = mulberry32(roughness ? 71 : 29);
  for (let i = 0; i < 360; i += 1) {
    const angle = (i / 360) * Math.PI * 2;
    if (i % 3 !== 0) continue;
    const r0 = 304 + rand() * 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * r0, cy + Math.sin(angle) * r0);
    ctx.lineTo(cx + Math.cos(angle) * (r0 + 7), cy + Math.sin(angle) * (r0 + 7));
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = roughness ? "rgba(255,255,255,0.12)" : "rgba(150,222,255,0.36)";
    ctx.stroke();
  }

  if (!roughness) {
    ctx.save();
    ctx.translate(cx - 342, cy + 60);
    ctx.rotate(Math.PI / 2);
    ctx.font = "600 11px 'JetBrains Mono', monospace";
    ctx.fillStyle = "rgba(168,206,236,0.58)";
    ctx.fillText("SNTL // STAGE DECK 01", 0, 0);
    ctx.fillText("RADIAL DATUM 5.90", 0, 16);
    ctx.restore();

    ctx.save();
    ctx.translate(cx + 300, cy - 172);
    ctx.rotate(-Math.PI / 2);
    ctx.font = "600 10px 'JetBrains Mono', monospace";
    ctx.fillStyle = "rgba(168,206,236,0.5)";
    ctx.fillText("ETCHED RING ARRAY / 12 SECTORS", 0, 0);
    ctx.restore();
  }
}

export function getProceduralTextures(): ProceduralTextures {
  if (cached) return cached;
  const brushedBump = canvasTexture(512, 512, (ctx) => drawBrushedMetal(ctx, 11, 1.1));
  const brushedRough = canvasTexture(512, 512, (ctx) => drawBrushedMetal(ctx, 47, 0.7));
  brushedBump.repeat.set(2, 2);
  brushedRough.repeat.set(2, 2);
  const deckMap = canvasTexture(1024, 1024, (ctx) => drawDeck(ctx, false), THREE.SRGBColorSpace);
  const deckRough = canvasTexture(1024, 1024, (ctx) => drawDeck(ctx, true));
  deckMap.wrapS = deckMap.wrapT = THREE.ClampToEdgeWrapping;
  deckRough.wrapS = deckRough.wrapT = THREE.ClampToEdgeWrapping;
  cached = { brushedBump, brushedRough, deckMap, deckRough };
  return cached;
}

export function getLabelTexture(text: string, variant: "pod" | "core" = "pod"): THREE.CanvasTexture {
  const key = `${variant}:${text}`;
  const hit = labelCache.get(key);
  if (hit) return hit;

  const width = variant === "core" ? 512 : 256;
  const height = variant === "core" ? 192 : 128;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  ctx.clearRect(0, 0, width, height);

  if (variant === "core") {
    ctx.strokeStyle = "rgba(125,211,252,0.45)";
    ctx.lineWidth = 2;
    ctx.strokeRect(8, 8, width - 16, height - 16);
    ctx.fillStyle = "rgba(125,211,252,0.88)";
    ctx.font = "700 42px 'JetBrains Mono', monospace";
    ctx.fillText(text, 30, 78);
    ctx.fillStyle = "rgba(148,163,184,0.8)";
    ctx.font = "600 19px 'JetBrains Mono', monospace";
    ctx.fillText("GRAPH-SAGE CONDUIT NODE", 30, 118);
    ctx.fillText("SNTL-C0 / 0x4F", 30, 148);
    ctx.fillStyle = "rgba(125,211,252,0.65)";
    ctx.fillRect(30, 92, 122, 2);
  } else {
    ctx.fillStyle = "rgba(202,238,255,0.96)";
    const fontSize = text.length <= 3 ? 72 : text.length <= 6 ? 46 : 30;
    ctx.font = `700 ${fontSize}px 'JetBrains Mono', monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text.toUpperCase(), width / 2, height / 2 + 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  labelCache.set(key, texture);
  return texture;
}

import * as THREE from "three";

export const timeUniform = { value: 0 };

export const STATUS_HEX = ["#34d399", "#f59e0b", "#fb923c", "#ff4d2e"] as const;
export const STATUS_COLORS = STATUS_HEX.map((hex) => new THREE.Color(hex));
export const ACCENT_ICE = new THREE.Color("#7dd3fc");
export const ACCENT_EMERALD = new THREE.Color("#34d399");
export const ACCENT_AMBER = new THREE.Color("#f59e0b");
export const ACCENT_ORANGE = new THREE.Color("#fb923c");
export const ACCENT_CRIMSON = new THREE.Color("#ff4d2e");
export const CHAMBER_FOG = new THREE.Color("#0b1320");
export const CHAMBER_FOG_TENSE = new THREE.Color("#1c100d");

export function colorForLevel(level: number, target: THREE.Color): THREE.Color {
  const index = Math.max(0, Math.min(3, Math.round(level)));
  return target.copy(STATUS_COLORS[index]);
}

export const backdropVertex = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const backdropFragment = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uHorizon;
  uniform vec3 uWarm;
  uniform float uTension;
  uniform float uTime;
  varying vec3 vDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  void main() {
    vec3 d = normalize(vDir);
    float h = smoothstep(-0.6, 0.72, d.y);
    float horizon = exp(-pow((d.y + 0.08) / 0.3, 2.0));
    vec3 col = mix(uHorizon, uTop, h);
    col += uHorizon * 0.72 * horizon;
    col += vec3(0.018, 0.04, 0.068) * horizon;
    float overhead = exp(-pow((d.y - 0.78) / 0.2, 2.0));
    col += vec3(0.03, 0.06, 0.095) * overhead;
    col = mix(col, uWarm, uTension * (0.14 + horizon * 0.26));
    float grain = hash21(gl_FragCoord.xy + floor(uTime * 0.0));
    col += (grain - 0.5) * 0.016;
    gl_FragColor = vec4(col, 1.0);
  }
`;

export const fresnelVertex = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPosition.xyz);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const fresnelFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uPower;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  void main() {
    float fresnel = pow(1.0 - clamp(dot(normalize(vNormalView), normalize(vViewDir)), 0.0, 1.0), uPower);
    float rim = smoothstep(0.34, 0.96, fresnel);
    float alpha = clamp(rim * uIntensity * 0.42, 0.0, 1.0);
    gl_FragColor = vec4(uColor * (0.55 + rim * 0.65) * uIntensity, alpha);
  }
`;

export const riskCoreVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  void main() {
    vUv = uv;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPosition.xyz);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const riskCoreFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uHotColor;
  uniform float uRisk;
  uniform float uTime;
  uniform float uOpacity;
  uniform float uPulseFreq;
  uniform float uSelected;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    float band = fract(vUv.y * 2.6 - uTime * (0.3 + uRisk * 0.95));
    float scan = smoothstep(0.74, 0.9, band) * (1.0 - smoothstep(0.9, 0.985, band));
    float fresnel = pow(1.0 - abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.55);
    float gradient = 0.32 + vUv.y * 0.68;
    vec3 core = mix(uColor, uHotColor, 0.18 + 0.42 * vUv.y + 0.3 * scan);
    float pulse = 0.82 + 0.18 * sin(uTime * uPulseFreq * 6.2831853 + vUv.y * 2.2);
    float energy = 0.56 + uRisk * 0.58;
    float alpha = uOpacity * (0.28 * gradient + fresnel * 0.72 + scan * 0.4 + vUv.y * 0.16) * pulse * energy;
    alpha += uSelected * (0.035 + fresnel * 0.13);
    gl_FragColor = vec4(core * (0.62 + scan * 0.8 + uRisk * 0.42), clamp(alpha, 0.0, 0.95));
  }
`;

export const ringGaugeVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const ringGaugeFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uSelectColor;
  uniform float uRisk;
  uniform float uSelected;
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float angle = atan(p.x, -p.y);
    angle = angle < 0.0 ? angle + 6.2831853 : angle;
    float a01 = angle / 6.2831853;

    float outer = smoothstep(0.84, 0.875, r) * (1.0 - smoothstep(0.965, 0.99, r));
    float rail = smoothstep(0.685, 0.705, r) * (1.0 - smoothstep(0.725, 0.745, r));
    float tickZone = smoothstep(0.565, 0.585, r) * (1.0 - smoothstep(0.64, 0.66, r));
    float ticks = tickZone * step(0.72, fract(a01 * 36.0));

    float edge = uRisk * 0.75;
    float progress = 1.0 - smoothstep(edge - 0.006, edge + 0.006, a01);
    progress *= smoothstep(0.0, 0.002, edge + 0.001);

    float selectedPulse = 0.58 + 0.42 * sin(uTime * 2.8);
    vec3 col = mix(uColor, uSelectColor, clamp(uSelected * 0.38, 0.0, 1.0));
    float alpha = outer * (0.34 + progress * 0.92);
    alpha += rail * 0.24;
    alpha += ticks * 0.64;
    alpha += uSelected * outer * 0.34 * selectedPulse;
    alpha += progress * outer * 0.25;
    gl_FragColor = vec4(col * (0.9 + progress * 0.55), clamp(alpha * uOpacity, 0.0, 1.0));
  }
`;

export const containmentVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const containmentFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    float panel = fract(vUv.x * 14.0);
    float gap = smoothstep(0.055, 0.095, panel) * (1.0 - smoothstep(0.905, 0.945, panel));
    float scan = pow(0.5 + 0.5 * sin(vUv.y * 46.0 - uTime * 3.6), 7.0);
    float hazard = smoothstep(0.86, 0.93, vUv.y) + (1.0 - smoothstep(0.04, 0.11, vUv.y));
    float scanRing = pow(0.5 + 0.5 * sin((vUv.y + vUv.x * 0.035) * 74.0 - uTime * 4.6), 12.0);
    float alpha = gap * 0.2 + hazard * 0.34 + gap * scan * 0.4 + scanRing * 0.16;
    alpha = clamp(alpha * uOpacity, 0.0, 0.9);
    gl_FragColor = vec4(uColor * (0.75 + scan * 0.65 + hazard * 0.4 + scanRing * 0.5), alpha);
  }
`;

export const conduitVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const conduitFragment = /* glsl */ `
  uniform vec3 uIdle;
  uniform vec3 uWarmColor;
  uniform vec3 uSeveredColor;
  uniform float uTime;
  uniform float uSpeed;
  uniform float uDensity;
  uniform float uWarm;
  uniform float uSevered;
  uniform float uIntensity;
  uniform float uSharp;
  uniform float uPhase;
  varying vec2 vUv;

  void main() {
    float t = fract(vUv.x * uDensity - uTime * uSpeed + uPhase);
    float width = mix(0.27, 0.145, uSharp);
    float pulse = smoothstep(0.0, width, t) * (1.0 - smoothstep(width, width + 0.052, t));

    float t2 = fract(t + 0.5);
    float width2 = mix(0.21, 0.105, uSharp);
    float pulse2 = smoothstep(0.0, width2, t2) * (1.0 - smoothstep(width2, width2 + 0.05, t2));
    float pulses = pulse + pulse2 * mix(0.2, 0.75, uSharp);

    float tick = floor(uTime * 7.0) + floor(uPhase * 97.0);
    float flicker = fract(sin(tick * 12.9898) * 43758.5453);
    pulses *= mix(1.0, 0.08 + 0.92 * step(0.54, flicker), uSevered);

    vec3 baseCol = mix(uIdle, uWarmColor, clamp(uWarm, 0.0, 1.0));
    baseCol = mix(baseCol, uSeveredColor, clamp(uSevered, 0.0, 1.0));

    float guide = 0.085;
    float geometryBoost = mix(0.66, 1.0, uSharp);
    float alpha = clamp((guide + pulses * uIntensity) * geometryBoost + pulses * uWarm * 0.3, 0.0, 1.0);
    gl_FragColor = vec4(baseCol * (0.9 + pulses * 1.65), alpha);
  }
`;

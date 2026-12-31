import * as THREE from "three";
import {
  TERRACE_CENTER_Z,
  TERRACE_FRONT_Z,
  TERRACE_RADIUS,
  TERRACE_TOP,
} from "./layout";

export function createTerraceGeometry(height = TERRACE_TOP): THREE.ExtrudeGeometry {
  const bevel = 0.03;
  const depth = Math.max(0.04, height - bevel);
  const zRatio = (TERRACE_FRONT_Z - TERRACE_CENTER_Z) / TERRACE_RADIUS;
  const a = Math.acos(Math.max(-1, Math.min(1, zRatio)));
  const start = Math.PI - a;
  const end = Math.PI * 2 + a;
  const steps = 72;
  const shape = new THREE.Shape();
  for (let i = 0; i <= steps; i += 1) {
    const theta = start + ((end - start) * i) / steps;
    const x = TERRACE_RADIUS * Math.cos(theta);
    const z = TERRACE_CENTER_Z + TERRACE_RADIUS * Math.sin(theta);
    if (i === 0) shape.moveTo(x, z);
    else shape.lineTo(x, z);
  }
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 24,
    steps: 1,
  });
  geometry.rotateX(Math.PI / 2);
  geometry.translate(0, depth, 0);
  geometry.computeVertexNormals();
  return geometry;
}

export function createCowlGeometry(width: number, depth: number, height: number): THREE.ExtrudeGeometry {
  const d = depth / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-d, 0);
  shape.lineTo(d, 0);
  shape.lineTo(d * 0.8, height * 0.52);
  shape.lineTo(d * 0.2, height);
  shape.lineTo(-d * 0.62, height);
  shape.lineTo(-d, height * 0.48);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.022,
    bevelSegments: 2,
    curveSegments: 8,
    steps: 1,
  });
  geometry.translate(0, 0, -width / 2);
  geometry.rotateY(Math.PI / 2);
  geometry.computeVertexNormals();
  return geometry;
}

export function createBladeGeometry(width: number, depth: number, thickness: number): THREE.ExtrudeGeometry {
  const hw = width / 2;
  const hd = depth / 2;
  const cut = Math.min(width, depth) * 0.1;
  const shape = new THREE.Shape();
  shape.moveTo(-hw + cut, -hd);
  shape.lineTo(hw - cut, -hd);
  shape.lineTo(hw, -hd + cut);
  shape.lineTo(hw, hd - cut);
  shape.lineTo(hw - cut, hd);
  shape.lineTo(-hw + cut, hd);
  shape.lineTo(-hw, hd - cut);
  shape.lineTo(-hw, -hd + cut);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.018,
    bevelSegments: 2,
    curveSegments: 4,
    steps: 1,
  });
  geometry.translate(0, 0, -thickness / 2);
  geometry.rotateX(Math.PI / 2);
  geometry.computeVertexNormals();
  return geometry;
}

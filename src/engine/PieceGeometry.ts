import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Color, PieceSymbol } from 'chess.js';

function createLathe(points: Array<[number, number]>, segments = 22): THREE.LatheGeometry {
  const vecs = points.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(vecs, segments);
  geo.computeVertexNormals();
  return geo;
}

interface PiecePart {
  geometry: THREE.BufferGeometry;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  isAccent?: boolean;
}

interface MergedPieceBlueprint {
  body: THREE.BufferGeometry;
  accent: THREE.BufferGeometry | null;
}

const cachedMergedBlueprints = new Map<PieceSymbol, MergedPieceBlueprint>();

function normalizeForMerge(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = raw.index ? raw.toNonIndexed() : raw.clone();
  // Pieces use solid PBR materials (no UV maps), so strip UVs for clean uniform merging
  if (geo.getAttribute('uv')) geo.deleteAttribute('uv');
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  return geo;
}

function bakeMergedBlueprint(parts: PiecePart[]): MergedPieceBlueprint {
  const bodyGeos: THREE.BufferGeometry[] = [];
  const accentGeos: THREE.BufferGeometry[] = [];
  const matrix = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const euler = new THREE.Euler();

  for (const part of parts) {
    const g = normalizeForMerge(part.geometry);
    pos.set(...(part.position ?? [0, 0, 0]));
    euler.set(...(part.rotation ?? [0, 0, 0]));
    quat.setFromEuler(euler);
    scl.set(...(part.scale ?? [1, 1, 1]));
    matrix.compose(pos, quat, scl);
    g.applyMatrix4(matrix);

    if (part.isAccent) accentGeos.push(g);
    else bodyGeos.push(g);
  }

  // Dispose temporary source geometries
  const uniqueSources = new Set(parts.map((p) => p.geometry));
  uniqueSources.forEach((g) => g.dispose());

  const body = mergeGeometries(bodyGeos, false);
  bodyGeos.forEach((g) => g.dispose());
  body.computeBoundingSphere();
  body.computeBoundingBox();

  let accent: THREE.BufferGeometry | null = null;
  if (accentGeos.length > 0) {
    accent = mergeGeometries(accentGeos, false);
    accentGeos.forEach((g) => g.dispose());
    accent.computeBoundingSphere();
    accent.computeBoundingBox();
  }

  return { body, accent };
}

function buildPawnParts(): PiecePart[] {
  const body = createLathe([
    [0.0, 0.0],
    [0.31, 0.0],
    [0.31, 0.05],
    [0.29, 0.09],
    [0.24, 0.13],
    [0.22, 0.18],
    [0.16, 0.25],
    [0.11, 0.44],
    [0.095, 0.57],
    [0.155, 0.6],
    [0.155, 0.635],
    [0.1, 0.66],
    [0.075, 0.7],
    [0.0, 0.71],
  ]);

  const head = new THREE.SphereGeometry(0.155, 18, 14);
  const accentRing = new THREE.TorusGeometry(0.285, 0.016, 8, 22);

  return [
    { geometry: body },
    { geometry: head, position: [0, 0.83, 0] },
    { geometry: accentRing, position: [0, 0.055, 0], rotation: [Math.PI / 2, 0, 0], isAccent: true },
  ];
}

function buildRookParts(): PiecePart[] {
  const body = createLathe([
    [0.0, 0.0],
    [0.34, 0.0],
    [0.34, 0.06],
    [0.315, 0.11],
    [0.255, 0.16],
    [0.235, 0.23],
    [0.19, 0.32],
    [0.165, 0.68],
    [0.18, 0.78],
    [0.245, 0.84],
    [0.255, 0.94],
    [0.16, 0.94],
    [0.15, 0.87],
    [0.0, 0.87],
  ]);

  const parts: PiecePart[] = [
    { geometry: body },
    {
      geometry: new THREE.TorusGeometry(0.315, 0.017, 8, 22),
      position: [0, 0.065, 0],
      rotation: [Math.PI / 2, 0, 0],
      isAccent: true,
    },
    {
      geometry: new THREE.TorusGeometry(0.215, 0.014, 8, 22),
      position: [0, 0.81, 0],
      rotation: [Math.PI / 2, 0, 0],
      isAccent: true,
    },
  ];

  const merlonGeo = new THREE.BoxGeometry(0.11, 0.14, 0.085);
  const count = 6;
  const radius = 0.212;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    parts.push({
      geometry: merlonGeo,
      position: [Math.cos(angle) * radius, 0.99, Math.sin(angle) * radius],
      rotation: [0, -angle + Math.PI / 2, 0],
    });
  }

  return parts;
}

function buildKnightParts(): PiecePart[] {
  const pedestal = createLathe([
    [0.0, 0.0],
    [0.345, 0.0],
    [0.345, 0.06],
    [0.32, 0.11],
    [0.26, 0.16],
    [0.24, 0.23],
    [0.21, 0.3],
    [0.225, 0.34],
    [0.19, 0.37],
    [0.0, 0.37],
  ]);

  const horseShape = new THREE.Shape();
  horseShape.moveTo(-0.14, 0.0);
  horseShape.quadraticCurveTo(-0.22, 0.16, -0.2, 0.36);
  horseShape.quadraticCurveTo(-0.18, 0.56, -0.05, 0.72);
  horseShape.lineTo(-0.08, 0.84);
  horseShape.lineTo(0.03, 0.76);
  horseShape.quadraticCurveTo(0.14, 0.72, 0.24, 0.57);
  horseShape.quadraticCurveTo(0.28, 0.49, 0.22, 0.42);
  horseShape.lineTo(0.13, 0.44);
  horseShape.quadraticCurveTo(0.07, 0.47, 0.04, 0.42);
  horseShape.quadraticCurveTo(0.14, 0.28, 0.16, 0.11);
  horseShape.lineTo(0.14, 0.0);
  horseShape.closePath();

  const headGeo = new THREE.ExtrudeGeometry(horseShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.052,
    bevelSize: 0.04,
    bevelSegments: 3,
    curveSegments: 10,
  });
  headGeo.translate(0, 0, -0.07);
  headGeo.rotateY(-Math.PI / 2);
  headGeo.computeVertexNormals();

  const maneShape = new THREE.Shape();
  maneShape.moveTo(-0.16, 0.12);
  maneShape.quadraticCurveTo(-0.26, 0.34, -0.22, 0.56);
  maneShape.quadraticCurveTo(-0.17, 0.7, -0.09, 0.75);
  maneShape.lineTo(-0.07, 0.65);
  maneShape.quadraticCurveTo(-0.14, 0.46, -0.13, 0.14);
  maneShape.closePath();

  const maneGeo = new THREE.ExtrudeGeometry(maneShape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
    curveSegments: 8,
  });
  maneGeo.translate(0, 0, -0.02);
  maneGeo.rotateY(-Math.PI / 2);
  maneGeo.computeVertexNormals();

  return [
    { geometry: pedestal },
    { geometry: headGeo, position: [0, 0.34, 0] },
    { geometry: maneGeo, position: [0, 0.34, 0], isAccent: true },
    {
      geometry: new THREE.TorusGeometry(0.32, 0.017, 8, 22),
      position: [0, 0.065, 0],
      rotation: [Math.PI / 2, 0, 0],
      isAccent: true,
    },
  ];
}

function buildBishopParts(): PiecePart[] {
  const body = createLathe([
    [0.0, 0.0],
    [0.345, 0.0],
    [0.345, 0.06],
    [0.32, 0.11],
    [0.255, 0.16],
    [0.23, 0.22],
    [0.17, 0.33],
    [0.125, 0.62],
    [0.11, 0.73],
    [0.185, 0.77],
    [0.185, 0.81],
    [0.125, 0.84],
    [0.185, 0.96],
    [0.195, 1.08],
    [0.15, 1.2],
    [0.07, 1.29],
    [0.0, 1.32],
  ]);

  const finial = new THREE.SphereGeometry(0.06, 14, 10);
  const sash = new THREE.TorusGeometry(0.155, 0.015, 8, 20);

  return [
    { geometry: body },
    { geometry: finial, position: [0, 1.36, 0], isAccent: true },
    { geometry: sash, position: [0, 0.79, 0], rotation: [Math.PI / 2, 0, 0], isAccent: true },
    {
      geometry: new THREE.TorusGeometry(0.32, 0.017, 8, 22),
      position: [0, 0.065, 0],
      rotation: [Math.PI / 2, 0, 0],
      isAccent: true,
    },
  ];
}

function buildQueenParts(): PiecePart[] {
  const body = createLathe([
    [0.0, 0.0],
    [0.37, 0.0],
    [0.37, 0.065],
    [0.345, 0.12],
    [0.28, 0.18],
    [0.255, 0.25],
    [0.185, 0.4],
    [0.135, 0.76],
    [0.125, 0.94],
    [0.21, 0.99],
    [0.21, 1.04],
    [0.15, 1.07],
    [0.17, 1.18],
    [0.24, 1.32],
    [0.18, 1.35],
    [0.13, 1.38],
    [0.06, 1.43],
    [0.0, 1.45],
  ]);

  const parts: PiecePart[] = [
    { geometry: body },
    { geometry: new THREE.SphereGeometry(0.07, 14, 12), position: [0, 1.5, 0], isAccent: true },
    {
      geometry: new THREE.TorusGeometry(0.345, 0.018, 8, 22),
      position: [0, 0.07, 0],
      rotation: [Math.PI / 2, 0, 0],
      isAccent: true,
    },
    {
      geometry: new THREE.TorusGeometry(0.195, 0.015, 8, 20),
      position: [0, 1.015, 0],
      rotation: [Math.PI / 2, 0, 0],
      isAccent: true,
    },
  ];

  const pearlGeo = new THREE.SphereGeometry(0.036, 10, 8);
  const count = 8;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    parts.push({
      geometry: pearlGeo,
      position: [Math.cos(a) * 0.225, 1.365, Math.sin(a) * 0.225],
      isAccent: true,
    });
  }

  return parts;
}

function buildKingParts(): PiecePart[] {
  const body = createLathe([
    [0.0, 0.0],
    [0.39, 0.0],
    [0.39, 0.07],
    [0.365, 0.13],
    [0.295, 0.19],
    [0.27, 0.27],
    [0.195, 0.45],
    [0.145, 0.84],
    [0.135, 1.04],
    [0.225, 1.1],
    [0.225, 1.155],
    [0.16, 1.19],
    [0.175, 1.31],
    [0.245, 1.46],
    [0.21, 1.5],
    [0.12, 1.53],
    [0.0, 1.54],
  ]);

  const crossV = new THREE.BoxGeometry(0.062, 0.27, 0.062);
  const crossH = new THREE.BoxGeometry(0.2, 0.062, 0.062);

  return [
    { geometry: body },
    { geometry: crossV, position: [0, 1.66, 0], isAccent: true },
    { geometry: crossH, position: [0, 1.71, 0], isAccent: true },
    {
      geometry: new THREE.TorusGeometry(0.365, 0.019, 8, 22),
      position: [0, 0.075, 0],
      rotation: [Math.PI / 2, 0, 0],
      isAccent: true,
    },
    {
      geometry: new THREE.TorusGeometry(0.21, 0.016, 8, 20),
      position: [0, 1.125, 0],
      rotation: [Math.PI / 2, 0, 0],
      isAccent: true,
    },
  ];
}

function getMergedBlueprint(type: PieceSymbol): MergedPieceBlueprint {
  let bp = cachedMergedBlueprints.get(type);
  if (bp) return bp;

  let parts: PiecePart[];
  switch (type) {
    case 'p':
      parts = buildPawnParts();
      break;
    case 'r':
      parts = buildRookParts();
      break;
    case 'n':
      parts = buildKnightParts();
      break;
    case 'b':
      parts = buildBishopParts();
      break;
    case 'q':
      parts = buildQueenParts();
      break;
    case 'k':
      parts = buildKingParts();
      break;
  }

  bp = bakeMergedBlueprint(parts);
  cachedMergedBlueprints.set(type, bp);
  return bp;
}

export function createPieceMesh(
  type: PieceSymbol,
  color: Color,
  bodyMaterial: THREE.Material,
  accentMaterial: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  const blueprint = getMergedBlueprint(type);

  const bodyMesh = new THREE.Mesh(blueprint.body, bodyMaterial);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = false;
  group.add(bodyMesh);

  if (blueprint.accent) {
    const accentMesh = new THREE.Mesh(blueprint.accent, accentMaterial);
    accentMesh.castShadow = true;
    accentMesh.receiveShadow = false;
    group.add(accentMesh);
  }

  if (type === 'n') {
    group.rotation.y = color === 'w' ? Math.PI : 0;
  }

  group.scale.setScalar(0.92);
  return group;
}

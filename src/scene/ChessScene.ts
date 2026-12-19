import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Color, PieceSymbol, Square } from 'chess.js';
import type { BoardPiece, CameraPreset, ThemePalette } from '../types/chess';
import { createPieceMesh } from '../engine/PieceGeometry';
import { createBoardCoordsTexture, createSquareTexture } from '../themes/proceduralTextures';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const TILE_SIZE = 1.0;
const BOARD_Y = 0.0;
const BOARD_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

export function squareToWorld(square: Square, target = new THREE.Vector3()): THREE.Vector3 {
  const fileIdx = square.charCodeAt(0) - 97; // 0..7
  const rankIdx = parseInt(square[1], 10) - 1; // 0..7
  const x = (fileIdx - 3.5) * TILE_SIZE;
  const z = (3.5 - rankIdx) * TILE_SIZE;
  return target.set(x, BOARD_Y, z);
}

function worldToSquare(x: number, z: number): Square | null {
  const fileIdx = Math.floor(x / TILE_SIZE + 4);
  const rankIdx = Math.floor(4 - z / TILE_SIZE);
  if (fileIdx < 0 || fileIdx > 7 || rankIdx < 0 || rankIdx > 7) return null;
  return `${FILES[fileIdx]}${rankIdx + 1}` as Square;
}

interface PieceEntity {
  id: string;
  type: PieceSymbol;
  color: Color;
  square: Square;
  group: THREE.Group;
  height: number;
  anim?: {
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    startTime: number;
    duration: number;
    arcHeight: number;
  };
}

interface DyingPiece {
  group: THREE.Group;
  startTime: number;
  duration: number;
  startPos: THREE.Vector3;
  spinSpeed: number;
}

export interface SceneHighlights {
  selected: Square | null;
  legalMoves: Square[];
  captureMoves: Square[];
  lastMove: { from: Square; to: Square } | null;
  checkSquare: Square | null;
  hintMove: { from: Square; to: Square } | null;
  teachTargets: Square[];
  arrow: { from: Square; to: Square } | null;
}

const PIECE_HEIGHTS: Record<PieceSymbol, number> = {
  p: 0.95,
  r: 1.08,
  n: 1.15,
  b: 1.35,
  q: 1.48,
  k: 1.68,
};

export class ChessScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private ambientLight!: THREE.AmbientLight;
  private keyLight!: THREE.DirectionalLight;
  private fillLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private floorMesh!: THREE.Mesh;

  private boardGroup = new THREE.Group();
  private piecesGroup = new THREE.Group();
  private highlightGroup = new THREE.Group();
  private arrowGroup = new THREE.Group();

  // Instanced tiles (2 draw calls total instead of 64!)
  private lightTilesMesh!: THREE.InstancedMesh;
  private darkTilesMesh!: THREE.InstancedMesh;
  private lightTileMat!: THREE.MeshStandardMaterial;
  private darkTileMat!: THREE.MeshStandardMaterial;

  // Single merged coordinates plane (1 draw call instead of 32!)
  private coordsOverlayMesh!: THREE.Mesh;
  private frameMeshes: { frame: THREE.Mesh; trim: THREE.Mesh; base: THREE.Mesh } | null = null;

  private whiteBodyMat!: THREE.MeshStandardMaterial;
  private blackBodyMat!: THREE.MeshStandardMaterial;
  private whiteAccentMat!: THREE.MeshStandardMaterial;
  private blackAccentMat!: THREE.MeshStandardMaterial;

  // Cached highlight geometries (reused without re-allocating GPU buffers)
  private hlPlaneGeo = new THREE.PlaneGeometry(0.94, 0.94);
  private hlDotGeo = new THREE.CircleGeometry(0.16, 20);
  private hlSelectRingGeo = new THREE.RingGeometry(0.37, 0.45, 28);
  private hlCaptureRingGeo = new THREE.RingGeometry(0.35, 0.46, 28);
  private hlTeachRingGeo = new THREE.RingGeometry(0.34, 0.44, 28);

  private pieces = new Map<Square, PieceEntity>();
  private dyingPieces: DyingPiece[] = [];
  private nextPieceId = 1;

  private theme: ThemePalette;
  private currentHighlights: SceneHighlights = {
    selected: null,
    legalMoves: [],
    captureMoves: [],
    lastMove: null,
    checkSquare: null,
    hintMove: null,
    teachTargets: [],
    arrow: null,
  };
  private hoverRing!: THREE.Mesh;
  private checkPulseMesh: THREE.Mesh | null = null;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };
  private pendingHoverClient: { x: number; y: number } | null = null;
  private scratchHit = new THREE.Vector3();
  private scratchVec = new THREE.Vector3();
  private scratchBox = new THREE.Box3();
  private scratchMin = new THREE.Vector3();
  private scratchMax = new THREE.Vector3();
  private onSquareClick: (square: Square) => void;

  private cameraAnim: {
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    startTarget: THREE.Vector3;
    endTarget: THREE.Vector3;
    startTime: number;
    duration: number;
  } | null = null;

  private menuShowcaseMode = true;
  private orientation: Color = 'w';
  private cameraPreset: CameraPreset = 'classic';
  private animFrameId = 0;
  private lastFrameTime = performance.now();
  private shadowsDirty = true;
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialTheme: ThemePalette,
    onSquareClick: (square: Square) => void
  ) {
    this.container = container;
    this.theme = initialTheme;
    this.onSquareClick = onSquareClick;

    this.scene = new THREE.Scene();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.2, 60);
    this.camera.position.set(0, 8.6, 8.6);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      stencil: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    // Cap pixel ratio at 1.5 for crisp MSAA + ultra-high 144-240fps fill-rate
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Only update shadow map when pieces actually move or animate!
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.minDistance = 5.5;
    this.controls.maxDistance = 17;
    this.controls.minPolarAngle = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.46;
    this.controls.target.set(0, 0.2, 0);

    this.initLights();
    this.initMaterials();
    this.buildBoard();
    this.buildHoverRing();

    this.scene.add(this.boardGroup);
    this.scene.add(this.highlightGroup);
    this.scene.add(this.piecesGroup);
    this.scene.add(this.arrowGroup);

    this.applyTheme(initialTheme);

    this.bindEvents();
    this.startLoop();
  }

  private initLights() {
    this.ambientLight = new THREE.AmbientLight('#ffffff', 0.6);
    this.scene.add(this.ambientLight);

    this.keyLight = new THREE.DirectionalLight('#fff2de', 2.2);
    this.keyLight.position.set(6.5, 13, 6.5);
    this.keyLight.castShadow = true;
    // Tight frustum at 1024x1024 = crisp shadows at 4x less GPU shadow cost
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    this.keyLight.shadow.camera.near = 4;
    this.keyLight.shadow.camera.far = 26;
    const d = 5.6;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0006;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight('#c9d7ff', 0.75);
    this.fillLight.position.set(-8, 7, -5);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight('#ffbf75', 0.9);
    this.rimLight.position.set(0, 5.5, -10);
    this.scene.add(this.rimLight);

    const floorGeo = new THREE.CircleGeometry(24, 32);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#120e0b',
      roughness: 0.88,
      metalness: 0.06,
    });
    this.floorMesh = new THREE.Mesh(floorGeo, floorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.position.y = -0.56;
    this.floorMesh.receiveShadow = false;
    this.scene.add(this.floorMesh);
  }

  private initMaterials() {
    this.whiteBodyMat = new THREE.MeshStandardMaterial({ color: '#f3e5cb', roughness: 0.34, metalness: 0.08 });
    this.blackBodyMat = new THREE.MeshStandardMaterial({ color: '#2d1c13', roughness: 0.34, metalness: 0.08 });
    this.whiteAccentMat = new THREE.MeshStandardMaterial({ color: '#d4a962', roughness: 0.25, metalness: 0.55 });
    this.blackAccentMat = new THREE.MeshStandardMaterial({ color: '#8e623a', roughness: 0.25, metalness: 0.55 });

    this.lightTileMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, metalness: 0.08 });
    this.darkTileMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, metalness: 0.08 });
  }

  private buildBoard() {
    // Pedestal base
    const baseGeo = new THREE.BoxGeometry(9.45, 0.26, 9.45);
    const baseMat = new THREE.MeshStandardMaterial({ color: '#24140c', roughness: 0.55, metalness: 0.15 });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = -0.45;
    base.receiveShadow = false;
    base.castShadow = false;
    this.boardGroup.add(base);

    // Outer frame (top sits cleanly below tile top y=0 at y=-0.035)
    const frameGeo = new THREE.BoxGeometry(9.12, 0.31, 9.12);
    const frameMat = new THREE.MeshStandardMaterial({ color: '#3a2214', roughness: 0.38, metalness: 0.12 });
    const frame = new THREE.Mesh(frameGeo, frameMat);
    frame.position.y = -0.19;
    frame.receiveShadow = true;
    frame.castShadow = false;
    this.boardGroup.add(frame);

    // Metallic accent trim rim framing the 8x8 tile field (top sits at y=-0.018)
    const trimGeo = new THREE.BoxGeometry(8.18, 0.32, 8.18);
    const trimMat = new THREE.MeshStandardMaterial({ color: '#c79a4b', roughness: 0.26, metalness: 0.68 });
    const trim = new THREE.Mesh(trimGeo, trimMat);
    trim.position.y = -0.178;
    trim.receiveShadow = true;
    trim.castShadow = false;
    this.boardGroup.add(trim);

    this.frameMeshes = { frame, trim, base };

    // 64 instanced tiles (2 draw calls total: 32 light + 32 dark)
    const tileGeo = new THREE.BoxGeometry(TILE_SIZE * 0.986, 0.12, TILE_SIZE * 0.986);
    this.lightTilesMesh = new THREE.InstancedMesh(tileGeo, this.lightTileMat, 32);
    this.darkTilesMesh = new THREE.InstancedMesh(tileGeo, this.darkTileMat, 32);
    this.lightTilesMesh.receiveShadow = true;
    this.darkTilesMesh.receiveShadow = true;
    this.lightTilesMesh.castShadow = false;
    this.darkTilesMesh.castShadow = false;

    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    let lightIdx = 0;
    let darkIdx = 0;

    for (let rank = 1; rank <= 8; rank++) {
      for (let f = 0; f < 8; f++) {
        const sq = `${FILES[f]}${rank}` as Square;
        const isLight = (f + rank) % 2 === 0;
        const pos = squareToWorld(sq, this.scratchVec);
        dummy.position.set(pos.x, -0.06, pos.z);
        // Deterministic 90-deg rotation for organic wood/marble grain variation across tiles
        dummy.rotation.set(0, (((f * 7 + rank * 13) % 4) * Math.PI) / 2, 0);
        dummy.updateMatrix();

        // Subtle ±3.5% organic brightness tint per square
        const shade = 0.965 + (((f * 11 + rank * 17) % 7) / 6) * 0.07;
        tint.setRGB(shade, shade, shade);

        if (isLight) {
          this.lightTilesMesh.setMatrixAt(lightIdx, dummy.matrix);
          this.lightTilesMesh.setColorAt(lightIdx, tint);
          lightIdx++;
        } else {
          this.darkTilesMesh.setMatrixAt(darkIdx, dummy.matrix);
          this.darkTilesMesh.setColorAt(darkIdx, tint);
          darkIdx++;
        }
      }
    }

    this.lightTilesMesh.instanceMatrix.needsUpdate = true;
    this.darkTilesMesh.instanceMatrix.needsUpdate = true;
    if (this.lightTilesMesh.instanceColor) this.lightTilesMesh.instanceColor.needsUpdate = true;
    if (this.darkTilesMesh.instanceColor) this.darkTilesMesh.instanceColor.needsUpdate = true;

    this.boardGroup.add(this.lightTilesMesh);
    this.boardGroup.add(this.darkTilesMesh);

    // Single baked coordinate overlay plane (1 draw call for all 32 labels)
    const coordsGeo = new THREE.PlaneGeometry(9.12, 9.12);
    const coordsMat = new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
    });
    this.coordsOverlayMesh = new THREE.Mesh(coordsGeo, coordsMat);
    this.coordsOverlayMesh.rotation.x = -Math.PI / 2;
    this.coordsOverlayMesh.position.y = -0.031;
    this.boardGroup.add(this.coordsOverlayMesh);
  }

  private buildHoverRing() {
    const geo = new THREE.RingGeometry(0.4, 0.46, 4);
    geo.rotateZ(Math.PI / 4);
    const mat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.hoverRing = new THREE.Mesh(geo, mat);
    this.hoverRing.rotation.x = -Math.PI / 2;
    this.hoverRing.position.y = 0.012;
    this.hoverRing.visible = false;
    this.scene.add(this.hoverRing);
  }

  public applyTheme(theme: ThemePalette) {
    this.theme = theme;

    this.scene.background = new THREE.Color(theme.backgroundHex);
    this.scene.fog = new THREE.FogExp2(theme.fogHex, 0.026);
    (this.floorMesh.material as THREE.MeshStandardMaterial).color.set(theme.floorHex);

    this.ambientLight.color.set(theme.lighting.ambientColor);
    this.ambientLight.intensity = theme.lighting.ambientIntensity;
    this.keyLight.color.set(theme.lighting.keyColor);
    this.keyLight.intensity = theme.lighting.keyIntensity;
    this.fillLight.color.set(theme.lighting.fillColor);
    this.fillLight.intensity = theme.lighting.fillIntensity;
    this.rimLight.color.set(theme.lighting.rimColor);
    this.rimLight.intensity = theme.lighting.rimIntensity;

    if (this.frameMeshes) {
      const frameMat = this.frameMeshes.frame.material as THREE.MeshStandardMaterial;
      frameMat.color.set(theme.boardFrameColor);
      frameMat.roughness = theme.id === 'marble' ? 0.2 : 0.4;
      frameMat.metalness = theme.id === 'neon' ? 0.45 : 0.14;

      const trimMat = this.frameMeshes.trim.material as THREE.MeshStandardMaterial;
      trimMat.color.set(theme.boardTrimColor);
      if (theme.id === 'neon') {
        trimMat.emissive.set(theme.boardTrimColor);
        trimMat.emissiveIntensity = 0.45;
      } else {
        trimMat.emissive.set('#000000');
        trimMat.emissiveIntensity = 0;
      }

      const baseMat = this.frameMeshes.base.material as THREE.MeshStandardMaterial;
      baseMat.color.set(theme.boardFrameColor).multiplyScalar(0.7);
    }

    // Cached procedural textures — instant theme switching with zero stutter
    const lightTex = createSquareTexture(theme.squareTextureType, theme.lightSquareColor, 17);
    const darkTex = createSquareTexture(theme.squareTextureType, theme.darkSquareColor, 89);

    const tileRoughness =
      theme.squareTextureType === 'marble'
        ? 0.18
        : theme.squareTextureType === 'grid'
          ? 0.25
          : theme.squareTextureType === 'matte'
            ? 0.58
            : 0.34;
    const tileMetalness = theme.squareTextureType === 'grid' ? 0.35 : 0.06;

    this.lightTileMat.map = lightTex;
    this.lightTileMat.roughness = tileRoughness;
    this.lightTileMat.metalness = tileMetalness;
    this.lightTileMat.needsUpdate = true;

    this.darkTileMat.map = darkTex;
    this.darkTileMat.roughness = tileRoughness;
    this.darkTileMat.metalness = tileMetalness;
    this.darkTileMat.needsUpdate = true;

    // Update baked coordinate overlay texture
    const coordsMat = this.coordsOverlayMesh.material as THREE.MeshBasicMaterial;
    coordsMat.map = createBoardCoordsTexture(theme.boardTrimColor);
    coordsMat.needsUpdate = true;

    // Update piece materials
    this.whiteBodyMat.color.set(theme.whitePieceColor);
    this.whiteBodyMat.roughness = theme.pieceMaterial.roughness;
    this.whiteBodyMat.metalness = theme.pieceMaterial.metalness;
    this.whiteBodyMat.emissive.set(theme.pieceMaterial.emissiveWhite ?? '#000000');
    this.whiteBodyMat.emissiveIntensity = theme.pieceMaterial.emissiveIntensity ?? 0;

    this.blackBodyMat.color.set(theme.blackPieceColor);
    this.blackBodyMat.roughness = theme.pieceMaterial.roughness;
    this.blackBodyMat.metalness = theme.pieceMaterial.metalness;
    this.blackBodyMat.emissive.set(theme.pieceMaterial.emissiveBlack ?? '#000000');
    this.blackBodyMat.emissiveIntensity = theme.pieceMaterial.emissiveIntensity ?? 0;

    this.whiteAccentMat.color.set(theme.whitePieceAccent);
    this.whiteAccentMat.roughness = Math.max(0.15, theme.pieceMaterial.roughness - 0.1);
    this.whiteAccentMat.metalness = theme.id === 'neon' ? 0.8 : 0.6;
    this.whiteAccentMat.emissive.set(theme.pieceMaterial.emissiveWhite ?? '#000000');
    this.whiteAccentMat.emissiveIntensity = (theme.pieceMaterial.emissiveIntensity ?? 0) * 1.4;

    this.blackAccentMat.color.set(theme.blackPieceAccent);
    this.blackAccentMat.roughness = Math.max(0.15, theme.pieceMaterial.roughness - 0.1);
    this.blackAccentMat.metalness = theme.id === 'neon' ? 0.8 : 0.6;
    this.blackAccentMat.emissive.set(theme.pieceMaterial.emissiveBlack ?? '#000000');
    this.blackAccentMat.emissiveIntensity = (theme.pieceMaterial.emissiveIntensity ?? 0) * 1.4;

    this.setHighlights(this.currentHighlights);
    this.shadowsDirty = true;
  }

  public syncBoard(
    boardPieces: BoardPiece[],
    lastMove?: { from: Square; to: Square; piece?: PieceSymbol; isCastle?: boolean; rookFrom?: Square; rookTo?: Square } | null
  ) {
    const nextMap = new Map<Square, BoardPiece>();
    for (const bp of boardPieces) {
      nextMap.set(bp.square, bp);
    }

    const now = performance.now();

    if (lastMove && this.pieces.has(lastMove.from)) {
      const moving = this.pieces.get(lastMove.from)!;
      const targetSpec = nextMap.get(lastMove.to);

      if (this.pieces.has(lastMove.to)) {
        const captured = this.pieces.get(lastMove.to)!;
        this.pieces.delete(lastMove.to);
        this.startCaptureAnimation(captured);
      }

      if (targetSpec && targetSpec.color === moving.color) {
        this.pieces.delete(lastMove.from);

        if (targetSpec.type !== moving.type) {
          this.piecesGroup.remove(moving.group);
          const promotedGroup = this.spawnPieceGroup(targetSpec.type, targetSpec.color, lastMove.to);
          const startPos = moving.group.position.clone();
          promotedGroup.position.copy(startPos);
          this.pieces.set(lastMove.to, {
            id: moving.id,
            type: targetSpec.type,
            color: targetSpec.color,
            square: lastMove.to,
            group: promotedGroup,
            height: PIECE_HEIGHTS[targetSpec.type],
            anim: {
              startPos,
              endPos: squareToWorld(lastMove.to),
              startTime: now,
              duration: 300,
              arcHeight: 0.35,
            },
          });
        } else {
          moving.square = lastMove.to;
          moving.group.userData.square = lastMove.to;
          moving.anim = {
            startPos: moving.group.position.clone(),
            endPos: squareToWorld(lastMove.to),
            startTime: now,
            duration: moving.type === 'n' ? 360 : 260,
            arcHeight: moving.type === 'n' ? 1.15 : 0.14,
          };
          this.pieces.set(lastMove.to, moving);
        }

        if (lastMove.isCastle && lastMove.rookFrom && lastMove.rookTo && this.pieces.has(lastMove.rookFrom)) {
          const rook = this.pieces.get(lastMove.rookFrom)!;
          this.pieces.delete(lastMove.rookFrom);
          rook.square = lastMove.rookTo;
          rook.group.userData.square = lastMove.rookTo;
          rook.anim = {
            startPos: rook.group.position.clone(),
            endPos: squareToWorld(lastMove.rookTo),
            startTime: now,
            duration: 320,
            arcHeight: 0.25,
          };
          this.pieces.set(lastMove.rookTo, rook);
        }
      }
    }

    const toRemove: Square[] = [];
    this.pieces.forEach((entity, sq) => {
      const expected = nextMap.get(sq);
      if (!expected || expected.type !== entity.type || expected.color !== entity.color) {
        toRemove.push(sq);
      }
    });

    for (const sq of toRemove) {
      const entity = this.pieces.get(sq)!;
      this.pieces.delete(sq);
      if (lastMove && !nextMap.has(sq)) {
        this.startCaptureAnimation(entity);
      } else {
        this.piecesGroup.remove(entity.group);
      }
    }

    nextMap.forEach((bp, sq) => {
      if (!this.pieces.has(sq)) {
        const group = this.spawnPieceGroup(bp.type, bp.color, sq);
        squareToWorld(sq, group.position);
        this.pieces.set(sq, {
          id: `p_${this.nextPieceId++}`,
          type: bp.type,
          color: bp.color,
          square: sq,
          group,
          height: PIECE_HEIGHTS[bp.type],
        });
      }
    });

    this.shadowsDirty = true;
  }

  private spawnPieceGroup(type: PieceSymbol, color: Color, square: Square): THREE.Group {
    const bodyMat = color === 'w' ? this.whiteBodyMat : this.blackBodyMat;
    const accentMat = color === 'w' ? this.whiteAccentMat : this.blackAccentMat;
    const group = createPieceMesh(type, color, bodyMat, accentMat);
    group.userData.square = square;
    this.piecesGroup.add(group);
    return group;
  }

  private startCaptureAnimation(entity: PieceEntity) {
    this.dyingPieces.push({
      group: entity.group,
      startTime: performance.now(),
      duration: 340,
      startPos: entity.group.position.clone(),
      spinSpeed: (Math.random() > 0.5 ? 1 : -1) * 9,
    });
    this.shadowsDirty = true;
  }

  public setHighlights(highlights: SceneHighlights) {
    this.currentHighlights = highlights;

    // Dispose only unique per-highlight materials; shared cached geometries stay resident on GPU
    const disposedMats = new Set<THREE.Material>();
    while (this.highlightGroup.children.length > 0) {
      const child = this.highlightGroup.children[0] as THREE.Mesh;
      this.highlightGroup.remove(child);
      const mat = child.material as THREE.Material;
      if (!disposedMats.has(mat)) {
        disposedMats.add(mat);
        mat.dispose();
      }
    }
    while (this.arrowGroup.children.length > 0) {
      const child = this.arrowGroup.children[0] as THREE.Mesh;
      this.arrowGroup.remove(child);
      child.geometry.dispose();
      (child.material as THREE.Material).dispose();
    }
    this.checkPulseMesh = null;

    const colors = this.theme.highlightColors;

    const addSquareOverlay = (sq: Square, color: string, opacity: number, y = 0.008) => {
      const pos = squareToWorld(sq, this.scratchVec);
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.hlPlaneGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(pos.x, y, pos.z);
      this.highlightGroup.add(mesh);
      return mesh;
    };

    if (highlights.lastMove) {
      addSquareOverlay(highlights.lastMove.from, colors.lastMove, 0.28, 0.006);
      addSquareOverlay(highlights.lastMove.to, colors.lastMove, 0.36, 0.006);
    }

    if (highlights.selected) {
      addSquareOverlay(highlights.selected, colors.selected, 0.45, 0.009);
      const pos = squareToWorld(highlights.selected, this.scratchVec);
      const ringMat = new THREE.MeshBasicMaterial({
        color: colors.selected,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(this.hlSelectRingGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(pos.x, 0.015, pos.z);
      this.highlightGroup.add(ring);
    }

    if (highlights.legalMoves.length > 0) {
      const discMat = new THREE.MeshBasicMaterial({
        color: colors.legal,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      });
      for (const sq of highlights.legalMoves) {
        const pos = squareToWorld(sq, this.scratchVec);
        const disc = new THREE.Mesh(this.hlDotGeo, discMat);
        disc.rotation.x = -Math.PI / 2;
        disc.position.set(pos.x, 0.014, pos.z);
        this.highlightGroup.add(disc);
      }
    }

    if (highlights.captureMoves.length > 0) {
      const capMat = new THREE.MeshBasicMaterial({
        color: colors.capture,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      for (const sq of highlights.captureMoves) {
        const pos = squareToWorld(sq, this.scratchVec);
        const ring = new THREE.Mesh(this.hlCaptureRingGeo, capMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(pos.x, 0.016, pos.z);
        this.highlightGroup.add(ring);
      }
    }

    if (highlights.checkSquare) {
      this.checkPulseMesh = addSquareOverlay(highlights.checkSquare, colors.check, 0.6, 0.011);
    }

    if (highlights.hintMove) {
      addSquareOverlay(highlights.hintMove.from, colors.hint, 0.42, 0.012);
      addSquareOverlay(highlights.hintMove.to, colors.hint, 0.55, 0.012);
      this.drawArrow(highlights.hintMove.from, highlights.hintMove.to, colors.hint);
    }

    if (highlights.teachTargets.length > 0) {
      const teachRingMat = new THREE.MeshBasicMaterial({
        color: colors.teachTarget,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      for (const sq of highlights.teachTargets) {
        addSquareOverlay(sq, colors.teachTarget, 0.38, 0.011);
        const pos = squareToWorld(sq, this.scratchVec);
        const ring = new THREE.Mesh(this.hlTeachRingGeo, teachRingMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(pos.x, 0.017, pos.z);
        this.highlightGroup.add(ring);
      }
    }

    if (highlights.arrow) {
      this.drawArrow(highlights.arrow.from, highlights.arrow.to, colors.teachTarget);
    }
  }

  private drawArrow(from: Square, to: Square, color: string) {
    const start = squareToWorld(from);
    const end = squareToWorld(to);
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    if (len < 0.01) return;

    const angle = Math.atan2(dir.x, dir.z);
    const shaftLen = Math.max(0.1, len - 0.45);
    const norm = dir.clone().normalize();

    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });

    const shaftGeo = new THREE.PlaneGeometry(0.15, shaftLen);
    const shaft = new THREE.Mesh(shaftGeo, mat);
    shaft.rotation.x = -Math.PI / 2;
    shaft.rotation.z = angle;
    const mid = start.clone().addScaledVector(norm, shaftLen / 2 + 0.08);
    shaft.position.set(mid.x, 0.025, mid.z);
    this.arrowGroup.add(shaft);

    const headShape = new THREE.Shape();
    headShape.moveTo(0, 0.26);
    headShape.lineTo(-0.22, -0.15);
    headShape.lineTo(0.22, -0.15);
    headShape.closePath();
    const headGeo = new THREE.ShapeGeometry(headShape);
    const head = new THREE.Mesh(headGeo, mat.clone());
    head.rotation.x = -Math.PI / 2;
    head.rotation.z = angle - Math.PI;
    const headPos = end.clone().addScaledVector(norm, -0.16);
    head.position.set(headPos.x, 0.026, headPos.z);
    this.arrowGroup.add(head);
  }

  public setMenuShowcaseMode(enabled: boolean) {
    this.menuShowcaseMode = enabled;
    this.controls.enableRotate = !enabled;
    this.controls.enableZoom = !enabled;
    if (!enabled) {
      this.animateCameraToPreset(this.cameraPreset, this.orientation, 640);
    }
  }

  public setOrientation(color: Color, instant = false) {
    this.orientation = color;
    if (!this.menuShowcaseMode) {
      this.animateCameraToPreset(this.cameraPreset, this.orientation, instant ? 0 : 680);
    }
  }

  public setCameraPreset(preset: CameraPreset) {
    this.cameraPreset = preset;
    if (!this.menuShowcaseMode) {
      this.animateCameraToPreset(preset, this.orientation, 620);
    }
  }

  private getCameraPose(preset: CameraPreset, orientation: Color): { pos: THREE.Vector3; target: THREE.Vector3 } {
    const sign = orientation === 'w' ? 1 : -1;
    switch (preset) {
      case 'classic':
        return { pos: new THREE.Vector3(0, 8.6, 8.2 * sign), target: new THREE.Vector3(0, 0.1, 0) };
      case 'low':
        return { pos: new THREE.Vector3(0, 4.4, 9.6 * sign), target: new THREE.Vector3(0, 0.45, 0) };
      case 'top':
        return { pos: new THREE.Vector3(0, 12.6, 0.35 * sign), target: new THREE.Vector3(0, 0, 0) };
      case 'side':
        return { pos: new THREE.Vector3(8.8 * sign, 6.2, 5.2 * sign), target: new THREE.Vector3(0, 0.2, 0) };
    }
  }

  private animateCameraToPreset(preset: CameraPreset, orientation: Color, duration: number) {
    const { pos, target } = this.getCameraPose(preset, orientation);
    if (duration <= 0) {
      this.camera.position.copy(pos);
      this.controls.target.copy(target);
      this.controls.update();
      this.cameraAnim = null;
      return;
    }

    this.cameraAnim = {
      startPos: this.camera.position.clone(),
      endPos: pos,
      startTarget: this.controls.target.clone(),
      endTarget: target,
      startTime: performance.now(),
      duration,
    };
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown, { passive: true });
    dom.addEventListener('pointerup', this.handlePointerUp, { passive: true });
    dom.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    dom.addEventListener('pointerleave', this.handlePointerLeave, { passive: true });
  }

  private handleResize = () => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  /**
   * Pixel-accurate, ultra-fast picking used identically for BOTH hover and click
   * so the hover ring ALWAYS matches the exact square you click:
   * 1) Broad-phase AABB check skips 95%+ of pieces in nanoseconds
   * 2) Narrow-phase raycast tests only the 1-2 candidate piece meshes along the ray
   * 3) Falls back to O(1) analytical board plane intersection
   */
  private getSquareUnderPointer(clientX: number, clientY: number): Square | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);

    const ray = this.raycaster.ray;
    const candidateGroups: THREE.Object3D[] = [];

    this.pieces.forEach((entity) => {
      const px = entity.group.position.x;
      const py = entity.group.position.y;
      const pz = entity.group.position.z;
      this.scratchMin.set(px - 0.36, py, pz - 0.36);
      this.scratchMax.set(px + 0.36, py + entity.height, pz + 0.36);
      this.scratchBox.set(this.scratchMin, this.scratchMax);
      if (ray.intersectsBox(this.scratchBox)) {
        candidateGroups.push(entity.group);
      }
    });

    if (candidateGroups.length > 0) {
      const hits = this.raycaster.intersectObjects(candidateGroups, true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj && !obj.userData.square) {
          obj = obj.parent;
        }
        if (obj?.userData.square) {
          return obj.userData.square as Square;
        }
      }
    }

    const planeHit = ray.intersectPlane(BOARD_PLANE, this.scratchHit);
    if (!planeHit) return null;
    return worldToSquare(planeHit.x, planeHit.z);
  }

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDownPos.x = e.clientX;
    this.pointerDownPos.y = e.clientY;
    if (!this.menuShowcaseMode && e.button === 0) {
      this.cameraAnim = null;
    }
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (this.menuShowcaseMode || e.button !== 0) return;
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (dx * dx + dy * dy > 49) return;

    const sq = this.getSquareUnderPointer(e.clientX, e.clientY);
    if (sq) {
      this.onSquareClick(sq);
    }
  };

  // Throttled to once per animation frame — zero main-thread spikes on 1000Hz gaming mice!
  private handlePointerMove = (e: PointerEvent) => {
    if (this.menuShowcaseMode) return;
    this.pendingHoverClient = { x: e.clientX, y: e.clientY };
  };

  private handlePointerLeave = () => {
    this.pendingHoverClient = null;
    this.hoverRing.visible = false;
  };

  private startLoop() {
    this.lastFrameTime = performance.now();

    const tick = (now: number) => {
      if (this.disposed) return;
      this.animFrameId = requestAnimationFrame(tick);

      // Clamped delta time in seconds for silky frame-rate independence (60Hz -> 240Hz+)
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) * 0.001));
      this.lastFrameTime = now;

      // Process at most 1 hover pick per frame (uses identical logic to click)
      if (this.pendingHoverClient && !this.menuShowcaseMode) {
        const sq = this.getSquareUnderPointer(
          this.pendingHoverClient.x,
          this.pendingHoverClient.y
        );
        this.pendingHoverClient = null;
        if (sq) {
          const pos = squareToWorld(sq, this.scratchVec);
          this.hoverRing.position.set(pos.x, 0.013, pos.z);
          this.hoverRing.visible = true;
          this.renderer.domElement.style.cursor = 'pointer';
        } else {
          this.hoverRing.visible = false;
          this.renderer.domElement.style.cursor = 'grab';
        }
      }

      // Camera motion
      if (this.menuShowcaseMode) {
        const t = now * 0.00018;
        const radius = 10.6;
        this.camera.position.set(
          Math.sin(t) * radius,
          6.8 + Math.sin(t * 1.4) * 0.65,
          Math.cos(t) * radius
        );
        this.camera.lookAt(0, 0.35, 0);
      } else if (this.cameraAnim) {
        const elapsed = now - this.cameraAnim.startTime;
        const t = Math.min(1, elapsed / this.cameraAnim.duration);
        const ease = 1 - Math.pow(1 - t, 3);
        this.camera.position.lerpVectors(this.cameraAnim.startPos, this.cameraAnim.endPos, ease);
        this.controls.target.lerpVectors(this.cameraAnim.startTarget, this.cameraAnim.endTarget, ease);
        if (t >= 1) this.cameraAnim = null;
        this.controls.update();
      } else {
        this.controls.update();
      }

      // Animate moving pieces & selected piece gentle hover lift (frame-rate independent!)
      let anyPieceMoved = false;
      const liftLerp = 1 - Math.exp(-14 * dt);

      this.pieces.forEach((entity, sq) => {
        const isSelected = !this.menuShowcaseMode && this.currentHighlights.selected === sq;
        if (entity.anim) {
          const elapsed = now - entity.anim.startTime;
          const t = Math.min(1, elapsed / entity.anim.duration);
          const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
          entity.group.position.lerpVectors(entity.anim.startPos, entity.anim.endPos, ease);
          entity.group.position.y = BOARD_Y + Math.sin(t * Math.PI) * entity.anim.arcHeight;
          anyPieceMoved = true;
          if (t >= 1) {
            entity.group.position.copy(entity.anim.endPos);
            entity.anim = undefined;
          }
        } else {
          const targetY = isSelected ? BOARD_Y + 0.16 + Math.sin(now * 0.006) * 0.03 : BOARD_Y;
          const diffY = targetY - entity.group.position.y;
          if (Math.abs(diffY) > 0.0005) {
            entity.group.position.y += diffY * liftLerp;
            anyPieceMoved = true;
          } else if (entity.group.position.y !== targetY) {
            entity.group.position.y = targetY;
            anyPieceMoved = true;
          }
        }
      });

      // Animate captured pieces out (deltaTime-scaled)
      for (let i = this.dyingPieces.length - 1; i >= 0; i--) {
        const d = this.dyingPieces[i];
        const t = Math.min(1, (now - d.startTime) / d.duration);
        d.group.position.y = d.startPos.y + t * 1.15;
        d.group.rotation.y += dt * d.spinSpeed;
        const s = Math.max(0.001, (1 - t) * 0.92);
        d.group.scale.setScalar(s);
        anyPieceMoved = true;
        if (t >= 1) {
          this.piecesGroup.remove(d.group);
          this.dyingPieces.splice(i, 1);
        }
      }

      // Only regenerate shadow map when pieces actually changed position!
      if (anyPieceMoved || this.shadowsDirty) {
        this.renderer.shadowMap.needsUpdate = true;
        this.shadowsDirty = false;
      }

      if (this.checkPulseMesh) {
        const mat = this.checkPulseMesh.material as THREE.MeshBasicMaterial;
        mat.opacity = 0.42 + Math.sin(now * 0.009) * 0.25;
      }

      this.renderer.render(this.scene, this.camera);
    };

    this.animFrameId = requestAnimationFrame(tick);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.animFrameId);
    window.removeEventListener('resize', this.handleResize);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerleave', this.handlePointerLeave);
    this.controls.dispose();
    this.hlPlaneGeo.dispose();
    this.hlDotGeo.dispose();
    this.hlSelectRingGeo.dispose();
    this.hlCaptureRingGeo.dispose();
    this.hlTeachRingGeo.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}

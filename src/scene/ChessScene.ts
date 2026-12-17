import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Color, PieceSymbol, Square } from 'chess.js';
import type { BoardPiece, CameraPreset, ThemePalette } from '../types/chess';
import { createPieceMesh } from '../engine/PieceGeometry';
import { createCoordTexture, createSquareTexture } from '../themes/proceduralTextures';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const TILE_SIZE = 1.0;
const BOARD_Y = 0.0;

export function squareToWorld(square: Square): THREE.Vector3 {
  const fileIdx = square.charCodeAt(0) - 97; // 0..7
  const rankIdx = parseInt(square[1], 10) - 1; // 0..7
  const x = (fileIdx - 3.5) * TILE_SIZE;
  const z = (3.5 - rankIdx) * TILE_SIZE;
  return new THREE.Vector3(x, BOARD_Y, z);
}

interface PieceEntity {
  id: string;
  type: PieceSymbol;
  color: Color;
  square: Square;
  group: THREE.Group;
  anim?: {
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    startTime: number;
    duration: number;
    arcHeight: number;
  };
  baseY: number;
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

  private squareMeshes = new Map<Square, THREE.Mesh>();
  private frameMeshes: { frame: THREE.Mesh; trim: THREE.Mesh; base: THREE.Mesh } | null = null;
  private coordMeshes: THREE.Mesh[] = [];
  private squareTextures: THREE.Texture[] = [];

  private whiteBodyMat!: THREE.MeshStandardMaterial;
  private blackBodyMat!: THREE.MeshStandardMaterial;
  private whiteAccentMat!: THREE.MeshStandardMaterial;
  private blackAccentMat!: THREE.MeshStandardMaterial;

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
  private hoveredSquare: Square | null = null;
  private hoverRing!: THREE.Mesh;
  private checkPulseMesh: THREE.Mesh | null = null;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };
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

    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    this.camera.position.set(0, 8.6, 8.6);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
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
    this.keyLight.shadow.mapSize.width = 2048;
    this.keyLight.shadow.mapSize.height = 2048;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 30;
    const d = 6.5;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight('#c9d7ff', 0.75);
    this.fillLight.position.set(-8, 7, -5);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight('#ffbf75', 0.9);
    this.rimLight.position.set(0, 5.5, -10);
    this.scene.add(this.rimLight);

    // Subtle tabletop / floor beneath board
    const floorGeo = new THREE.CircleGeometry(28, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#120e0b',
      roughness: 0.85,
      metalness: 0.08,
    });
    this.floorMesh = new THREE.Mesh(floorGeo, floorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.position.y = -0.56;
    this.floorMesh.receiveShadow = true;
    this.scene.add(this.floorMesh);
  }

  private initMaterials() {
    this.whiteBodyMat = new THREE.MeshStandardMaterial({ color: '#f3e5cb', roughness: 0.34, metalness: 0.08 });
    this.blackBodyMat = new THREE.MeshStandardMaterial({ color: '#2d1c13', roughness: 0.34, metalness: 0.08 });
    this.whiteAccentMat = new THREE.MeshStandardMaterial({ color: '#d4a962', roughness: 0.25, metalness: 0.55 });
    this.blackAccentMat = new THREE.MeshStandardMaterial({ color: '#8e623a', roughness: 0.25, metalness: 0.55 });
  }

  private buildBoard() {
    // Pedestal base
    const baseGeo = new THREE.BoxGeometry(9.45, 0.26, 9.45);
    const baseMat = new THREE.MeshStandardMaterial({ color: '#24140c', roughness: 0.55, metalness: 0.15 });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = -0.45;
    base.receiveShadow = true;
    base.castShadow = true;
    this.boardGroup.add(base);

    // Outer frame (top sits cleanly below tile top y=0 at y=-0.035)
    const frameGeo = new THREE.BoxGeometry(9.12, 0.31, 9.12);
    const frameMat = new THREE.MeshStandardMaterial({ color: '#3a2214', roughness: 0.38, metalness: 0.12 });
    const frame = new THREE.Mesh(frameGeo, frameMat);
    frame.position.y = -0.19;
    frame.receiveShadow = true;
    frame.castShadow = true;
    this.boardGroup.add(frame);

    // Metallic accent trim rim framing the 8x8 tile field (top sits at y=-0.018, below tile surface y=0)
    const trimGeo = new THREE.BoxGeometry(8.18, 0.32, 8.18);
    const trimMat = new THREE.MeshStandardMaterial({ color: '#c79a4b', roughness: 0.26, metalness: 0.68 });
    const trim = new THREE.Mesh(trimGeo, trimMat);
    trim.position.y = -0.178;
    trim.receiveShadow = true;
    this.boardGroup.add(trim);

    this.frameMeshes = { frame, trim, base };

    // 64 individual slightly chamfered/spaced tiles rising cleanly above the trim (top face at y = 0.0)
    const tileGeo = new THREE.BoxGeometry(TILE_SIZE * 0.986, 0.12, TILE_SIZE * 0.986);

    for (let rank = 1; rank <= 8; rank++) {
      for (let f = 0; f < 8; f++) {
        const sq = `${FILES[f]}${rank}` as Square;
        const isLight = (f + rank) % 2 === 0; // a1 (0+1=1) is dark, h1 (7+1=8) is light
        const mat = new THREE.MeshStandardMaterial({
          color: '#ffffff',
          roughness: 0.35,
          metalness: 0.08,
        });
        const tile = new THREE.Mesh(tileGeo, mat);
        const pos = squareToWorld(sq);
        tile.position.set(pos.x, -0.06, pos.z);
        tile.receiveShadow = true;
        tile.userData.square = sq;
        tile.userData.isLight = isLight;
        this.boardGroup.add(tile);
        this.squareMeshes.set(sq, tile);
      }
    }

    this.buildCoordinates('#d4a259');
  }

  private buildCoordinates(colorHex: string) {
    for (const m of this.coordMeshes) {
      this.boardGroup.remove(m);
      (m.material as THREE.MeshBasicMaterial).map?.dispose();
      (m.material as THREE.MeshBasicMaterial).dispose();
      m.geometry.dispose();
    }
    this.coordMeshes = [];

    const planeGeo = new THREE.PlaneGeometry(0.32, 0.32);

    const addLabel = (text: string, x: number, z: number, rotZ = 0) => {
      const tex = createCoordTexture(text, colorHex);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(planeGeo.clone(), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = rotZ;
      mesh.position.set(x, -0.032, z);
      this.boardGroup.add(mesh);
      this.coordMeshes.push(mesh);
    };

    for (let i = 0; i < 8; i++) {
      const x = (i - 3.5) * TILE_SIZE;
      const zRank = (3.5 - i) * TILE_SIZE;
      // Bottom & top files
      addLabel(FILES[i].toUpperCase(), x, 4.3, 0);
      addLabel(FILES[i].toUpperCase(), x, -4.3, Math.PI);
      // Left & right ranks
      addLabel(String(i + 1), -4.3, zRank, 0);
      addLabel(String(i + 1), 4.3, zRank, Math.PI);
    }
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

    // Background & Fog
    this.scene.background = new THREE.Color(theme.backgroundHex);
    this.scene.fog = new THREE.FogExp2(theme.fogHex, 0.028);
    (this.floorMesh.material as THREE.MeshStandardMaterial).color.set(theme.floorHex);

    // Lighting
    this.ambientLight.color.set(theme.lighting.ambientColor);
    this.ambientLight.intensity = theme.lighting.ambientIntensity;
    this.keyLight.color.set(theme.lighting.keyColor);
    this.keyLight.intensity = theme.lighting.keyIntensity;
    this.fillLight.color.set(theme.lighting.fillColor);
    this.fillLight.intensity = theme.lighting.fillIntensity;
    this.rimLight.color.set(theme.lighting.rimColor);
    this.rimLight.intensity = theme.lighting.rimIntensity;

    // Frame & trim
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

    // Regenerate 4 light + 4 dark procedural textures for organic variety
    for (const tex of this.squareTextures) tex.dispose();
    this.squareTextures = [];

    const lightVariants = [11, 23, 37, 53].map((seed) =>
      createSquareTexture(theme.squareTextureType, theme.lightSquareColor, seed)
    );
    const darkVariants = [71, 89, 103, 127].map((seed) =>
      createSquareTexture(theme.squareTextureType, theme.darkSquareColor, seed)
    );
    this.squareTextures.push(...lightVariants, ...darkVariants);

    const tileRoughness =
      theme.squareTextureType === 'marble'
        ? 0.18
        : theme.squareTextureType === 'grid'
          ? 0.25
          : theme.squareTextureType === 'matte'
            ? 0.58
            : 0.34;
    const tileMetalness = theme.squareTextureType === 'grid' ? 0.35 : 0.06;

    let idx = 0;
    this.squareMeshes.forEach((tile) => {
      const mat = tile.material as THREE.MeshStandardMaterial;
      const isLight = tile.userData.isLight as boolean;
      const pool = isLight ? lightVariants : darkVariants;
      mat.map = pool[idx % pool.length];
      mat.color.set('#ffffff');
      mat.roughness = tileRoughness;
      mat.metalness = tileMetalness;
      mat.needsUpdate = true;
      idx++;
    });

    // Update coordinates
    this.buildCoordinates(theme.boardTrimColor);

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

    // Re-render active highlights in new theme colors
    this.setHighlights(this.currentHighlights);
  }

  public syncBoard(
    boardPieces: BoardPiece[],
    lastMove?: { from: Square; to: Square; piece?: PieceSymbol; isCastle?: boolean; rookFrom?: Square; rookTo?: Square } | null
  ) {
    // If we have a simple move transition, animate existing pieces cleanly!
    const nextMap = new Map<Square, BoardPiece>();
    for (const bp of boardPieces) {
      nextMap.set(bp.square, bp);
    }

    const now = performance.now();

    // Check if we can smoothly animate the move from -> to
    if (lastMove && this.pieces.has(lastMove.from)) {
      const moving = this.pieces.get(lastMove.from)!;
      const targetSpec = nextMap.get(lastMove.to);

      // Handle capture animation on destination (or en passant)
      if (this.pieces.has(lastMove.to)) {
        const captured = this.pieces.get(lastMove.to)!;
        this.pieces.delete(lastMove.to);
        this.startCaptureAnimation(captured);
      }

      if (targetSpec && targetSpec.color === moving.color) {
        this.pieces.delete(lastMove.from);

        // If promoted, replace mesh cleanly at destination
        if (targetSpec.type !== moving.type) {
          this.piecesGroup.remove(moving.group);
          const promotedGroup = this.spawnPieceGroup(targetSpec.type, targetSpec.color, lastMove.to);
          const startPos = moving.group.position.clone();
          promotedGroup.position.copy(startPos);
          const entity: PieceEntity = {
            id: moving.id,
            type: targetSpec.type,
            color: targetSpec.color,
            square: lastMove.to,
            group: promotedGroup,
            baseY: BOARD_Y,
            anim: {
              startPos,
              endPos: squareToWorld(lastMove.to),
              startTime: now,
              duration: 320,
              arcHeight: 0.35,
            },
          };
          this.pieces.set(lastMove.to, entity);
        } else {
          moving.square = lastMove.to;
          moving.group.userData.square = lastMove.to;
          moving.anim = {
            startPos: moving.group.position.clone(),
            endPos: squareToWorld(lastMove.to),
            startTime: now,
            duration: moving.type === 'n' ? 380 : 280,
            arcHeight: moving.type === 'n' ? 1.15 : 0.14,
          };
          this.pieces.set(lastMove.to, moving);
        }

        // Handle castling rook slide simultaneously
        if (lastMove.isCastle && lastMove.rookFrom && lastMove.rookTo && this.pieces.has(lastMove.rookFrom)) {
          const rook = this.pieces.get(lastMove.rookFrom)!;
          this.pieces.delete(lastMove.rookFrom);
          rook.square = lastMove.rookTo;
          rook.group.userData.square = lastMove.rookTo;
          rook.anim = {
            startPos: rook.group.position.clone(),
            endPos: squareToWorld(lastMove.rookTo),
            startTime: now,
            duration: 340,
            arcHeight: 0.25,
          };
          this.pieces.set(lastMove.rookTo, rook);
        }
      }
    }

    // Reconcile any remaining differences (undo, en passant victim, reset, lesson load)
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
        // Likely en passant capture
        this.startCaptureAnimation(entity);
      } else {
        this.piecesGroup.remove(entity.group);
      }
    }

    // Add missing pieces
    nextMap.forEach((bp, sq) => {
      if (!this.pieces.has(sq)) {
        const group = this.spawnPieceGroup(bp.type, bp.color, sq);
        const pos = squareToWorld(sq);
        group.position.copy(pos);
        this.pieces.set(sq, {
          id: `p_${this.nextPieceId++}`,
          type: bp.type,
          color: bp.color,
          square: sq,
          group,
          baseY: BOARD_Y,
        });
      }
    });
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
      duration: 360,
      startPos: entity.group.position.clone(),
      spinSpeed: (Math.random() > 0.5 ? 1 : -1) * 9,
    });
  }

  public setHighlights(highlights: SceneHighlights) {
    this.currentHighlights = highlights;

    // Clear old highlight meshes
    while (this.highlightGroup.children.length > 0) {
      const child = this.highlightGroup.children[0] as THREE.Mesh;
      this.highlightGroup.remove(child);
      child.geometry.dispose();
      (child.material as THREE.Material).dispose();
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
      const pos = squareToWorld(sq);
      const geo = new THREE.PlaneGeometry(0.94, 0.94);
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(pos.x, y, pos.z);
      this.highlightGroup.add(mesh);
      return mesh;
    };

    // Last move subtle tint
    if (highlights.lastMove) {
      addSquareOverlay(highlights.lastMove.from, colors.lastMove, 0.28, 0.006);
      addSquareOverlay(highlights.lastMove.to, colors.lastMove, 0.36, 0.006);
    }

    // Selected square bright highlight
    if (highlights.selected) {
      addSquareOverlay(highlights.selected, colors.selected, 0.45, 0.009);
      const pos = squareToWorld(highlights.selected);
      const ringGeo = new THREE.RingGeometry(0.37, 0.45, 36);
      const ringMat = new THREE.MeshBasicMaterial({
        color: colors.selected,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(pos.x, 0.015, pos.z);
      this.highlightGroup.add(ring);
    }

    // Legal move markers (smooth glowing dot)
    for (const sq of highlights.legalMoves) {
      const pos = squareToWorld(sq);
      const discGeo = new THREE.CircleGeometry(0.16, 28);
      const discMat = new THREE.MeshBasicMaterial({
        color: colors.legal,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      });
      const disc = new THREE.Mesh(discGeo, discMat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(pos.x, 0.014, pos.z);
      this.highlightGroup.add(disc);
    }

    // Capture move markers (ring around target piece)
    for (const sq of highlights.captureMoves) {
      const pos = squareToWorld(sq);
      const ringGeo = new THREE.RingGeometry(0.35, 0.46, 36);
      const ringMat = new THREE.MeshBasicMaterial({
        color: colors.capture,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(pos.x, 0.016, pos.z);
      this.highlightGroup.add(ring);
    }

    // Check square crimson pulse
    if (highlights.checkSquare) {
      this.checkPulseMesh = addSquareOverlay(highlights.checkSquare, colors.check, 0.6, 0.011);
    }

    // Hint squares + arrow
    if (highlights.hintMove) {
      addSquareOverlay(highlights.hintMove.from, colors.hint, 0.42, 0.012);
      addSquareOverlay(highlights.hintMove.to, colors.hint, 0.55, 0.012);
      this.drawArrow(highlights.hintMove.from, highlights.hintMove.to, colors.hint);
    }

    // Teach Me target beacons
    for (const sq of highlights.teachTargets) {
      addSquareOverlay(sq, colors.teachTarget, 0.38, 0.011);
      const pos = squareToWorld(sq);
      const ringGeo = new THREE.RingGeometry(0.34, 0.44, 36);
      const ringMat = new THREE.MeshBasicMaterial({
        color: colors.teachTarget,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(pos.x, 0.017, pos.z);
      this.highlightGroup.add(ring);
    }

    // Strategy arrow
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

    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });

    // Shaft
    const shaftGeo = new THREE.PlaneGeometry(0.15, shaftLen);
    const shaft = new THREE.Mesh(shaftGeo, mat);
    shaft.rotation.x = -Math.PI / 2;
    shaft.rotation.z = angle;
    const mid = start.clone().addScaledVector(dir.clone().normalize(), shaftLen / 2 + 0.08);
    shaft.position.set(mid.x, 0.025, mid.z);
    this.arrowGroup.add(shaft);

    // Arrowhead triangle
    const headShape = new THREE.Shape();
    headShape.moveTo(0, 0.26);
    headShape.lineTo(-0.22, -0.15);
    headShape.lineTo(0.22, -0.15);
    headShape.closePath();
    const headGeo = new THREE.ShapeGeometry(headShape);
    const headMat = mat.clone();
    const head = new THREE.Mesh(headGeo, headMat);
    head.rotation.x = -Math.PI / 2;
    head.rotation.z = angle - Math.PI;
    const headPos = end.clone().addScaledVector(dir.clone().normalize(), -0.16);
    head.position.set(headPos.x, 0.026, headPos.z);
    this.arrowGroup.add(head);
  }

  public setMenuShowcaseMode(enabled: boolean) {
    this.menuShowcaseMode = enabled;
    this.controls.enableRotate = !enabled;
    this.controls.enableZoom = !enabled;
    if (!enabled) {
      this.animateCameraToPreset(this.cameraPreset, this.orientation, 680);
    }
  }

  public setOrientation(color: Color, instant = false) {
    this.orientation = color;
    if (!this.menuShowcaseMode) {
      this.animateCameraToPreset(this.cameraPreset, this.orientation, instant ? 0 : 720);
    }
  }

  public setCameraPreset(preset: CameraPreset) {
    this.cameraPreset = preset;
    if (!this.menuShowcaseMode) {
      this.animateCameraToPreset(preset, this.orientation, 650);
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
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerleave', this.handlePointerLeave);
  }

  private handleResize = () => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private getSquareUnderPointer(clientX: number, clientY: number): Square | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);

    // Check pieces first for intuitive clicking on tall pieces
    const pieceHits = this.raycaster.intersectObjects(this.piecesGroup.children, true);
    if (pieceHits.length > 0) {
      let obj: THREE.Object3D | null = pieceHits[0].object;
      while (obj && !obj.userData.square) {
        obj = obj.parent;
      }
      if (obj?.userData.square) {
        return obj.userData.square as Square;
      }
    }

    // Fallback to tiles
    const tiles = Array.from(this.squareMeshes.values());
    const tileHits = this.raycaster.intersectObjects(tiles, false);
    if (tileHits.length > 0) {
      return (tileHits[0].object.userData.square as Square) ?? null;
    }

    return null;
  }

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    // Cancel camera animation if user grabs orbit
    if (!this.menuShowcaseMode && e.button === 0) {
      this.cameraAnim = null;
    }
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (this.menuShowcaseMode || e.button !== 0) return;
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    // Only treat as click if pointer didn't drag orbit
    if (Math.hypot(dx, dy) > 7) return;

    const sq = this.getSquareUnderPointer(e.clientX, e.clientY);
    if (sq) {
      this.onSquareClick(sq);
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (this.menuShowcaseMode) {
      this.hoverRing.visible = false;
      return;
    }
    const sq = this.getSquareUnderPointer(e.clientX, e.clientY);
    this.hoveredSquare = sq;
    if (sq) {
      const pos = squareToWorld(sq);
      this.hoverRing.position.set(pos.x, 0.013, pos.z);
      this.hoverRing.visible = true;
      this.renderer.domElement.style.cursor = 'pointer';
    } else {
      this.hoverRing.visible = false;
      this.renderer.domElement.style.cursor = 'grab';
    }
  };

  private handlePointerLeave = () => {
    this.hoveredSquare = null;
    this.hoverRing.visible = false;
  };

  private startLoop() {
    const tick = (now: number) => {
      if (this.disposed) return;
      this.animFrameId = requestAnimationFrame(tick);

      // Cinematic orbit on main menu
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

      // Animate moving pieces & selected piece gentle hover lift
      this.pieces.forEach((entity, sq) => {
        const isSelected = !this.menuShowcaseMode && this.currentHighlights.selected === sq;
        if (entity.anim) {
          const elapsed = now - entity.anim.startTime;
          const t = Math.min(1, elapsed / entity.anim.duration);
          const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
          entity.group.position.lerpVectors(entity.anim.startPos, entity.anim.endPos, ease);
          const arc = Math.sin(t * Math.PI) * entity.anim.arcHeight;
          entity.group.position.y = BOARD_Y + arc;
          if (t >= 1) {
            entity.group.position.copy(entity.anim.endPos);
            entity.anim = undefined;
          }
        } else {
          const targetY = isSelected ? BOARD_Y + 0.16 + Math.sin(now * 0.006) * 0.03 : BOARD_Y;
          entity.group.position.y += (targetY - entity.group.position.y) * 0.18;
        }
      });

      // Animate captured pieces out
      for (let i = this.dyingPieces.length - 1; i >= 0; i--) {
        const d = this.dyingPieces[i];
        const t = Math.min(1, (now - d.startTime) / d.duration);
        d.group.position.y = d.startPos.y + t * 1.15;
        d.group.rotation.y += 0.016 * d.spinSpeed;
        const s = Math.max(0.001, (1 - t) * 0.92);
        d.group.scale.setScalar(s);
        if (t >= 1) {
          this.piecesGroup.remove(d.group);
          this.dyingPieces.splice(i, 1);
        }
      }

      // Pulse check square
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
    for (const tex of this.squareTextures) tex.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}

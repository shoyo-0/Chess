import type { Color, PieceSymbol, Square } from 'chess.js';

export type ThemeId = 'walnut' | 'marble' | 'emerald' | 'neon';

export type AppScreen = 'menu' | 'play' | 'teach';

export type GameMode = 'pvp' | 'pvc' | 'online';

export type OnlineSideChoice = 'w' | 'b' | 'random';

export type OnlineRole = 'host' | 'guest';

export type OnlineConnectionStatus =
  | 'idle'
  | 'creating'
  | 'waiting'
  | 'joining'
  | 'connected'
  | 'disconnected'
  | 'error';

export type DifficultyId = 'elo400' | 'elo800' | 'elo1200' | 'elo1600' | 'elo2000';

export type CameraPreset = 'classic' | 'low' | 'top' | 'side';

export type TimeControlId = 'unlimited' | 'blitz3' | 'blitz5' | 'rapid10';

export interface TimeControl {
  id: TimeControlId;
  label: string;
  initialSeconds: number; // 0 = unlimited
  incrementSeconds: number;
}

export interface DifficultyConfig {
  id: DifficultyId;
  elo: number;
  label: string;
  eloLabel: string;
  description: string;
  engineMode: 'multipv-calibrated' | 'stockfish-elo';
  depth: number;
  moveTimeMs: number;
  /** Used by multipv-calibrated mode (400 / 800 / 1200 ELO) */
  calibration?: {
    multiPv: number;
    temperatureCp: number;
    maxNormalLossCp: number;
    slipChance: number;
    slipMinCp: number;
    slipMaxCp: number;
    mateIn1Vision: number; // probability of spotting forced mate-in-1
    hardBlunderCapCp: number; // ceiling to avoid absurd non-human blunders (except 400)
  };
}

export interface ThemePalette {
  id: ThemeId;
  name: string;
  subtitle: string;
  accentHex: string;
  previewColors: [string, string, string, string];
  soundProfile: 'wood' | 'marble' | 'club' | 'synth';
  backgroundHex: string;
  fogHex: string;
  floorHex: string;
  boardFrameColor: string;
  boardTrimColor: string;
  lightSquareColor: string;
  darkSquareColor: string;
  squareTextureType: 'wood' | 'marble' | 'matte' | 'grid';
  whitePieceColor: string;
  blackPieceColor: string;
  whitePieceAccent: string;
  blackPieceAccent: string;
  pieceMaterial: {
    roughness: number;
    metalness: number;
    clearcoat?: number;
    emissiveWhite?: string;
    emissiveBlack?: string;
    emissiveIntensity?: number;
  };
  lighting: {
    ambientColor: string;
    ambientIntensity: number;
    keyColor: string;
    keyIntensity: number;
    fillColor: string;
    fillIntensity: number;
    rimColor: string;
    rimIntensity: number;
  };
  highlightColors: {
    selected: string;
    legal: string;
    capture: string;
    lastMove: string;
    check: string;
    hint: string;
    teachTarget: string;
  };
}

export interface MoveRecord {
  moveNumber: number;
  color: Color;
  san: string;
  from: Square;
  to: Square;
  piece: PieceSymbol;
  captured?: PieceSymbol;
  promotion?: PieceSymbol;
  fenAfter: string;
}

export interface GameConfig {
  mode: GameMode;
  playerColor: Color; // used in PvC and Online
  difficulty: DifficultyId;
  timeControl: TimeControlId;
  autoFlipPvP: boolean;
  roomCode?: string;
}

export interface BoardPiece {
  square: Square;
  type: PieceSymbol;
  color: Color;
}

export interface PendingPromotion {
  from: Square;
  to: Square;
  color: Color;
}

export interface TeachPieceLesson {
  id: string;
  category: 'pieces' | 'special';
  title: string;
  subtitle: string;
  pieceSymbol?: PieceSymbol;
  valueText: string;
  summary: string;
  rules: string[];
  proTip: string;
  fen: string;
  focusSquare: Square;
  /** Optional interactive challenge on the 3D board */
  challenge: {
    instruction: string;
    /** Any of these moves completes the challenge */
    acceptedMoves: Array<{ from: Square; to: Square }>;
    targetSquares?: Square[];
    successMessage: string;
  };
}

export interface StrategyStep {
  from?: Square;
  to?: Square;
  promotion?: PieceSymbol;
  san?: string;
  title: string;
  explanation: string;
  highlightSquares?: Square[];
  arrow?: { from: Square; to: Square };
}

export interface FamousStrategy {
  id: string;
  category: 'opening' | 'tactic' | 'principles';
  title: string;
  subtitle: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Classic';
  side: Color;
  summary: string;
  keyTakeaway: string;
  startFen: string;
  steps: StrategyStep[];
}

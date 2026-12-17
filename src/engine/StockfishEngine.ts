import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js';
import type { DifficultyConfig } from '../types/chess';

export interface EngineMoveResult {
  from: Square;
  to: Square;
  promotion?: PieceSymbol;
  engineType: 'stockfish' | 'fallback';
}

interface CandidateLine {
  rank: number;
  uci: string;
  cp: number; // score from side-to-move perspective
  mate: number | null; // positive = side-to-move mates in N, negative = gets mated in N
  depth: number;
}

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

function evaluateFallback(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -99999 : 99999;
  }
  if (chess.isDraw()) return 0;

  let score = 0;
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (!cell) continue;
      const centerDist = Math.abs(3.5 - r) + Math.abs(3.5 - c);
      const positional = (7 - centerDist) * (cell.type === 'k' ? -2 : 5);
      const val = PIECE_VALUES[cell.type] + positional;
      score += cell.color === 'w' ? val : -val;
    }
  }
  return score;
}

function fallbackMove(fen: string, difficulty: DifficultyConfig): EngineMoveResult | null {
  const chess = new Chess(fen);
  const moves = chess.moves({ verbose: true });
  if (moves.length === 0) return null;

  const isWhite = chess.turn() === 'w';
  const scored: Array<{ move: Move; cp: number }> = moves.map((m) => {
    chess.move(m);
    let score = evaluateFallback(chess);
    if (!chess.isGameOver()) {
      const replies = chess.moves({ verbose: true }).filter((r) => r.captured || r.san.includes('+'));
      if (replies.length > 0) {
        let worst = score;
        for (const r of replies) {
          chess.move(r);
          const s = evaluateFallback(chess);
          chess.undo();
          if (isWhite ? s < worst : s > worst) worst = s;
        }
        score = worst;
      }
    }
    chess.undo();
    return { move: m, cp: isWhite ? score : -score };
  });

  scored.sort((a, b) => b.cp - a.cp);
  const temp = difficulty.calibration?.temperatureCp ?? 60;
  const best = scored[0].cp;
  const weights = scored.map((s) => Math.exp(-Math.max(0, best - s.cp) / Math.max(15, temp)));
  const total = weights.reduce((a, b) => a + b, 0);
  let pick = Math.random() * total;
  let chosen = scored[0].move;
  for (let i = 0; i < scored.length; i++) {
    pick -= weights[i];
    if (pick <= 0) {
      chosen = scored[i].move;
      break;
    }
  }

  return {
    from: chosen.from,
    to: chosen.to,
    promotion: chosen.promotion,
    engineType: 'fallback',
  };
}

/**
 * Selects a human-realistic move for 400, 800, or 1200 ELO from Stockfish MultiPV lines.
 * Uses exact centipawn losses with Boltzmann temperature + realistic tactical slip rates
 * so 400 plays like a genuine beginner, 800 plays like a real 800 (develops, takes free
 * pieces, spots mate-in-1, misses 2-move tactics), and 1200 plays like a solid club player.
 */
export function selectCalibratedMove(
  fen: string,
  candidates: CandidateLine[],
  difficulty: DifficultyConfig
): string | null {
  if (candidates.length === 0) return null;

  const cal = difficulty.calibration;
  if (!cal) return candidates[0].uci;

  // Sort strictly best-first by Stockfish evaluation
  const sorted = [...candidates].sort((a, b) => b.cp - a.cp);
  const best = sorted[0];

  // 1. Forced Mate-in-1 vision check
  if (best.mate === 1) {
    if (Math.random() < cal.mateIn1Vision) {
      return best.uci;
    }
    // Missed mate-in-1: sample from the non-mate moves instead
    const nonMate = sorted.filter((c) => c.mate !== 1);
    if (nonMate.length > 0) {
      const refCp = nonMate[0].cp;
      const pool = nonMate.filter((c) => refCp - c.cp <= cal.maxNormalLossCp);
      const list = pool.length > 0 ? pool : nonMate.slice(0, 5);
      return list[Math.floor(Math.random() * list.length)].uci;
    }
  }

  // 2. If there is only one reasonable move (e.g. forced escape)
  if (sorted.length === 1) return best.uci;

  // Mild opening familiarity for 800 & 1200 (plays real developing moves early on)
  const fenParts = fen.split(' ');
  const fullMoveNum = parseInt(fenParts[5] ?? '1', 10) || 1;
  const inOpening = fullMoveNum <= 5;
  const openingFactor = inOpening && difficulty.elo >= 800 ? 0.8 : 1.0;

  const effectiveTemp = cal.temperatureCp * openingFactor;
  const effectiveMaxLoss = cal.maxNormalLossCp * openingFactor;
  const effectiveSlipChance = cal.slipChance * (inOpening && difficulty.elo >= 800 ? 0.65 : 1.0);

  // 3. Realistic human slip (tactical oversight / losing a pawn or minor piece)
  if (Math.random() < effectiveSlipChance) {
    const slipPool = sorted.filter((c) => {
      const loss = best.cp - c.cp;
      // Don't walk into immediate mate-in-1 at 800+ ELO
      if (difficulty.elo >= 800 && c.mate !== null && c.mate === -1) return false;
      return loss >= cal.slipMinCp && loss <= cal.slipMaxCp;
    });
    if (slipPool.length > 0) {
      const idx = Math.floor(Math.pow(Math.random(), 1.2) * slipPool.length);
      return slipPool[idx].uci;
    }
  }

  // 4. Normal move: Boltzmann softmax over moves within normal centipawn loss budget
  let normalPool = sorted.filter((c) => {
    const loss = best.cp - c.cp;
    if (difficulty.elo >= 800 && c.mate !== null && c.mate < 0 && c.mate >= -2) return false;
    return loss <= effectiveMaxLoss;
  });

  if (normalPool.length === 0) {
    normalPool = [best];
  } else if (normalPool.length === 1 && difficulty.elo <= 400 && Math.random() < 0.25) {
    // At 400 ELO, occasionally miss an obvious recapture
    const loose = sorted.filter((c) => best.cp - c.cp <= cal.hardBlunderCapCp);
    if (loose.length > 1) normalPool = loose;
  }

  // Slight anti-perfection floor for 400/800 so they don't play the #1 Stockfish move too often
  const weights = normalPool.map((c, idx) => {
    const loss = Math.max(0, best.cp - c.cp);
    const baseWeight = Math.exp(-loss / Math.max(15, effectiveTemp));
    if (idx === 0 && normalPool.length > 2) {
      if (difficulty.elo <= 400) return baseWeight * 0.45;
      if (difficulty.elo <= 800) return baseWeight * 0.65;
    }
    return baseWeight;
  });

  const sum = weights.reduce((acc, w) => acc + w, 0);
  let r = Math.random() * sum;
  for (let i = 0; i < normalPool.length; i++) {
    r -= weights[i];
    if (r <= 0) return normalPool[i].uci;
  }

  return normalPool[0].uci;
}

class StockfishService {
  private worker: Worker | null = null;
  private ready = false;
  private failed = false;
  private initPromise: Promise<boolean> | null = null;
  private pendingResolve:
    | ((result: { best: string | null; lines: CandidateLine[] }) => void)
    | null = null;
  private currentLines = new Map<number, CandidateLine>();
  private searchTimer: number | null = null;

  public async ensureReady(): Promise<boolean> {
    if (this.ready) return true;
    if (this.failed) return false;
    if (this.initPromise) return this.initPromise;

    this.initPromise = new Promise<boolean>((resolve) => {
      try {
        const workerUrl = new URL(
          `${import.meta.env.BASE_URL}stockfish/stockfish-19-lite-single.js`,
          window.location.href
        ).href;
        const worker = new Worker(workerUrl);
        this.worker = worker;

        const timeout = window.setTimeout(() => {
          if (!this.ready) {
            this.failed = true;
            worker.terminate();
            this.worker = null;
            resolve(false);
          }
        }, 6000);

        worker.onmessage = (e: MessageEvent) => {
          const line = typeof e.data === 'string' ? e.data : String(e.data ?? '');
          if (line === 'uciok') {
            worker.postMessage('isready');
          } else if (line === 'readyok') {
            if (!this.ready) {
              this.ready = true;
              window.clearTimeout(timeout);
              resolve(true);
            }
          } else if (line.startsWith('info') && line.includes(' pv ') && line.includes(' score ')) {
            const depthMatch = line.match(/\bdepth\s+(\d+)/);
            const mpvMatch = line.match(/\bmultipv\s+(\d+)/);
            const cpMatch = line.match(/\bscore\s+cp\s+(-?\d+)/);
            const mateMatch = line.match(/\bscore\s+mate\s+(-?\d+)/);
            const pvMatch = line.match(/\bpv\s+([a-h][1-8][a-h][1-8][qrbn]?)/);

            if (pvMatch && (cpMatch || mateMatch)) {
              const rank = mpvMatch ? parseInt(mpvMatch[1], 10) : 1;
              const depth = depthMatch ? parseInt(depthMatch[1], 10) : 1;
              let cp = 0;
              let mate: number | null = null;

              if (mateMatch) {
                mate = parseInt(mateMatch[1], 10);
                cp = mate > 0 ? 10000 - mate * 50 : -10000 - mate * 50;
              } else if (cpMatch) {
                cp = parseInt(cpMatch[1], 10);
              }

              const existing = this.currentLines.get(rank);
              if (!existing || depth >= existing.depth) {
                this.currentLines.set(rank, {
                  rank,
                  uci: pvMatch[1],
                  cp,
                  mate,
                  depth,
                });
              }
            }
          } else if (line.startsWith('bestmove')) {
            const parts = line.trim().split(/\s+/);
            const moveStr = parts[1] && parts[1] !== '(none)' ? parts[1] : null;
            if (this.searchTimer !== null) {
              window.clearTimeout(this.searchTimer);
              this.searchTimer = null;
            }
            const res = this.pendingResolve;
            this.pendingResolve = null;
            res?.({
              best: moveStr,
              lines: Array.from(this.currentLines.values()),
            });
          }
        };

        worker.onerror = () => {
          window.clearTimeout(timeout);
          this.failed = true;
          this.ready = false;
          this.worker = null;
          if (this.pendingResolve) {
            const res = this.pendingResolve;
            this.pendingResolve = null;
            res({ best: null, lines: [] });
          }
          resolve(false);
        };

        worker.postMessage('uci');
      } catch {
        this.failed = true;
        resolve(false);
      }
    });

    return this.initPromise;
  }

  public stop() {
    if (this.worker && this.ready) {
      this.worker.postMessage('stop');
    }
    if (this.searchTimer !== null) {
      window.clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }
    if (this.pendingResolve) {
      const res = this.pendingResolve;
      this.pendingResolve = null;
      res({ best: null, lines: [] });
    }
  }

  public async getBestMove(
    fen: string,
    difficulty: DifficultyConfig
  ): Promise<EngineMoveResult | null> {
    const ok = await this.ensureReady();
    if (!ok || !this.worker) {
      return fallbackMove(fen, difficulty);
    }

    this.stop();
    this.currentLines.clear();

    const result = await new Promise<{ best: string | null; lines: CandidateLine[] }>(
      (resolve) => {
        this.pendingResolve = resolve;

        if (difficulty.engineMode === 'multipv-calibrated' && difficulty.calibration) {
          // Full evaluation accuracy across top N moves, then sample realistically for target ELO
          this.worker!.postMessage('setoption name UCI_LimitStrength value false');
          this.worker!.postMessage('setoption name Skill Level value 20');
          this.worker!.postMessage(`setoption name MultiPV value ${difficulty.calibration.multiPv}`);
        } else {
          // 1600 & 2000 ELO: pure Stockfish UCI_LimitStrength + UCI_Elo (do not override Skill Level!)
          this.worker!.postMessage('setoption name MultiPV value 1');
          this.worker!.postMessage('setoption name UCI_LimitStrength value true');
          this.worker!.postMessage(`setoption name UCI_Elo value ${difficulty.elo}`);
        }

        this.worker!.postMessage(`position fen ${fen}`);
        this.worker!.postMessage(`go depth ${difficulty.depth} movetime ${difficulty.moveTimeMs}`);

        this.searchTimer = window.setTimeout(() => {
          if (this.pendingResolve) {
            this.worker?.postMessage('stop');
          }
        }, difficulty.moveTimeMs + 2500);
      }
    );

    let uciMove: string | null = result.best;
    if (difficulty.engineMode === 'multipv-calibrated' && result.lines.length > 0) {
      // Keep only lines from the highest reached search depth so scores are apples-to-apples
      const maxDepth = Math.max(...result.lines.map((l) => l.depth));
      const cleanLines = result.lines.filter((l) => l.depth >= maxDepth - 1);
      uciMove = selectCalibratedMove(fen, cleanLines.length > 0 ? cleanLines : result.lines, difficulty) ?? result.best;
    }

    if (!uciMove || uciMove.length < 4) {
      return fallbackMove(fen, difficulty);
    }

    return {
      from: uciMove.slice(0, 2) as Square,
      to: uciMove.slice(2, 4) as Square,
      promotion: uciMove.length >= 5 ? (uciMove[4] as PieceSymbol) : undefined,
      engineType: 'stockfish',
    };
  }

  public async getHint(fen: string): Promise<EngineMoveResult | null> {
    const ok = await this.ensureReady();
    if (!ok || !this.worker) {
      return fallbackMove(fen, {
        id: 'elo2000',
        elo: 2000,
        label: 'Hint',
        eloLabel: '2000',
        description: '',
        engineMode: 'stockfish-elo',
        depth: 12,
        moveTimeMs: 600,
      });
    }

    this.stop();
    this.currentLines.clear();

    const result = await new Promise<{ best: string | null; lines: CandidateLine[] }>(
      (resolve) => {
        this.pendingResolve = resolve;
        this.worker!.postMessage('setoption name MultiPV value 1');
        this.worker!.postMessage('setoption name UCI_LimitStrength value false');
        this.worker!.postMessage('setoption name Skill Level value 20');
        this.worker!.postMessage(`position fen ${fen}`);
        this.worker!.postMessage('go depth 14 movetime 650');

        this.searchTimer = window.setTimeout(() => {
          if (this.pendingResolve) {
            this.worker?.postMessage('stop');
          }
        }, 3000);
      }
    );

    const uciMove = result.best;
    if (!uciMove || uciMove.length < 4) return null;

    return {
      from: uciMove.slice(0, 2) as Square,
      to: uciMove.slice(2, 4) as Square,
      promotion: uciMove.length >= 5 ? (uciMove[4] as PieceSymbol) : undefined,
      engineType: 'stockfish',
    };
  }
}

export const stockfishEngine = new StockfishService();

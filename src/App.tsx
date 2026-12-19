import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import type {
  AppScreen,
  BoardPiece,
  CameraPreset,
  GameConfig,
  MoveRecord,
  OnlineConnectionStatus,
  OnlineSideChoice,
  PendingPromotion,
  ThemeId,
  TimeControlId,
} from './types/chess';
import { DIFFICULTIES, THEMES, TIME_CONTROLS } from './themes/themeDefinitions';
import { ChessScene } from './scene/ChessScene';
import { chessAudio } from './engine/ChessAudio';
import { stockfishEngine } from './engine/StockfishEngine';
import { normalizeRoomCode, onlineRoom, type OnlineMessage } from './engine/OnlineRoom';
import { FAMOUS_STRATEGIES, PIECE_LESSONS } from './data/teachContent';
import { MainMenu } from './components/MainMenu';
import { GameHUD } from './components/GameHUD';
import { TeachPanel, type TeachTab } from './components/TeachPanel';
import { PromotionModal } from './components/PromotionModal';
import { GameOverModal, type GameOverInfo } from './components/GameOverModal';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

function extractBoardPieces(chess: Chess): BoardPiece[] {
  const out: BoardPiece[] = [];
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (cell) {
        out.push({ square: cell.square, type: cell.type, color: cell.color });
      }
    }
  }
  return out;
}

function findKingSquare(chess: Chess, color: Color): Square | null {
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (cell && cell.type === 'k' && cell.color === color) {
        return cell.square;
      }
    }
  }
  return null;
}

function computeCapturedAndAdvantage(chess: Chess): {
  capturedByWhite: PieceSymbol[];
  capturedByBlack: PieceSymbol[];
  materialAdvantage: number;
} {
  const initial: Record<Color, Record<PieceSymbol, number>> = {
    w: { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 },
    b: { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 },
  };
  const current: Record<Color, Record<PieceSymbol, number>> = {
    w: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
    b: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
  };

  let whiteScore = 0;
  let blackScore = 0;

  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell) continue;
      current[cell.color][cell.type]++;
      if (cell.color === 'w') whiteScore += PIECE_VALUES[cell.type];
      else blackScore += PIECE_VALUES[cell.type];
    }
  }

  const order: PieceSymbol[] = ['q', 'r', 'b', 'n', 'p'];
  const capturedByWhite: PieceSymbol[] = [];
  const capturedByBlack: PieceSymbol[] = [];

  for (const sym of order) {
    const missingBlack = Math.max(0, initial.b[sym] - current.b[sym]);
    for (let i = 0; i < missingBlack; i++) capturedByWhite.push(sym);

    const missingWhite = Math.max(0, initial.w[sym] - current.w[sym]);
    for (let i = 0; i < missingWhite; i++) capturedByBlack.push(sym);
  }

  return {
    capturedByWhite,
    capturedByBlack,
    materialAdvantage: whiteScore - blackScore,
  };
}

function getCastleRookSquares(move: Move): { rookFrom: Square; rookTo: Square } | null {
  if (move.flags.includes('k')) {
    return move.color === 'w'
      ? { rookFrom: 'h1', rookTo: 'f1' }
      : { rookFrom: 'h8', rookTo: 'f8' };
  }
  if (move.flags.includes('q')) {
    return move.color === 'w'
      ? { rookFrom: 'a1', rookTo: 'd1' }
      : { rookFrom: 'a8', rookTo: 'd8' };
  }
  return null;
}

function getInitialRoomCodeFromUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    return code ? normalizeRoomCode(code) : '';
  } catch {
    return '';
  }
}

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<ChessScene | null>(null);
  const chessRef = useRef<Chess>(new Chess());

  // App state
  const [screen, setScreen] = useState<AppScreen>('menu');
  const [themeId, setThemeId] = useState<ThemeId>('walnut');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('classic');
  const [boardOrientation, setBoardOrientation] = useState<Color>('w');

  // Play mode state
  const [gameConfig, setGameConfig] = useState<GameConfig>({
    mode: 'pvp',
    playerColor: 'w',
    difficulty: 'elo800',
    timeControl: 'unlimited',
    autoFlipPvP: true,
  });
  const [fen, setFen] = useState<string>(START_FEN);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [hintMove, setHintMove] = useState<{ from: Square; to: Square } | null>(null);
  const [hintLoading, setHintLoading] = useState(false);
  const [moves, setMoves] = useState<MoveRecord[]>([]);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);
  const [gameOver, setGameOver] = useState<GameOverInfo | null>(null);
  const [isThinking, setIsThinking] = useState(false);
  const [engineLabel, setEngineLabel] = useState('Stockfish 19');
  const [whiteSeconds, setWhiteSeconds] = useState(0);
  const [blackSeconds, setBlackSeconds] = useState(0);
  const whiteSecondsRef = useRef(0);
  const blackSecondsRef = useRef(0);

  // Online P2P room state
  const [initialJoinCode] = useState<string>(() => getInitialRoomCodeFromUrl());
  const [onlineStatus, setOnlineStatus] = useState<OnlineConnectionStatus>('idle');
  const [onlineStatusText, setOnlineStatusText] = useState('');
  const [hostedRoomCode, setHostedRoomCode] = useState('');
  const [drawOfferSent, setDrawOfferSent] = useState(false);
  const [drawOfferReceived, setDrawOfferReceived] = useState(false);
  const [rematchSent, setRematchSent] = useState(false);
  const [rematchReceived, setRematchReceived] = useState(false);

  // Pending host settings while waiting for friend to connect
  const hostSetupRef = useRef<{ side: OnlineSideChoice; timeControl: TimeControlId }>({
    side: 'random',
    timeControl: 'unlimited',
  });
  const gameConfigRef = useRef<GameConfig>(gameConfig);
  const gameOverRef = useRef<GameOverInfo | null>(gameOver);

  // Teach Me mode state
  const [teachTab, setTeachTab] = useState<TeachTab>('pieces');
  const [activeLessonId, setActiveLessonId] = useState<string>(PIECE_LESSONS[0].id);
  const [challengeCompleted, setChallengeCompleted] = useState(false);
  const [activeStrategyId, setActiveStrategyId] = useState<string>(FAMOUS_STRATEGIES[0].id);
  const [strategyStepIndex, setStrategyStepIndex] = useState(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);

  // PWA install prompt
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  // Refs for latest callbacks inside Three.js / PeerJS listeners
  const clickHandlerRef = useRef<(sq: Square) => void>(() => {});
  const onlineMsgHandlerRef = useRef<(msg: OnlineMessage) => void>(() => {});
  const onlineConnectedHandlerRef = useRef<(role: 'host' | 'guest', code: string) => void>(() => {});
  const onlineDisconnectHandlerRef = useRef<() => void>(() => {});

  useEffect(() => {
    gameConfigRef.current = gameConfig;
  }, [gameConfig]);

  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver]);

  useEffect(() => {
    whiteSecondsRef.current = whiteSeconds;
  }, [whiteSeconds]);

  useEffect(() => {
    blackSecondsRef.current = blackSeconds;
  }, [blackSeconds]);

  const currentTheme = THEMES[themeId];
  const activeTimeControl = useMemo(
    () => TIME_CONTROLS.find((t) => t.id === gameConfig.timeControl) ?? TIME_CONTROLS[0],
    [gameConfig.timeControl]
  );

  const activeLesson = useMemo(
    () => PIECE_LESSONS.find((l) => l.id === activeLessonId) ?? PIECE_LESSONS[0],
    [activeLessonId]
  );
  const activeStrategy = useMemo(
    () => FAMOUS_STRATEGIES.find((s) => s.id === activeStrategyId) ?? FAMOUS_STRATEGIES[0],
    [activeStrategyId]
  );

  // Capture browser PWA install prompt (Chrome/Edge on Windows, Android, etc.)
  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setInstallPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const handleInstallApp = useCallback(async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  }, [installPrompt]);

  // Warm up Stockfish WASM silently in background
  useEffect(() => {
    stockfishEngine.ensureReady().then((ok) => {
      setEngineLabel(ok ? 'Stockfish 19' : 'AI');
    });
  }, []);

  // Wire OnlineRoomManager lifecycle once
  useEffect(() => {
    onlineRoom.setCallbacks({
      onStatusChange: (status, detail) => {
        setOnlineStatus(status);
        setOnlineStatusText(detail ?? '');
      },
      onPeerConnected: (role, code) => {
        onlineConnectedHandlerRef.current(role, code);
      },
      onMessage: (msg) => {
        onlineMsgHandlerRef.current(msg);
      },
      onPeerDisconnected: () => {
        onlineDisconnectHandlerRef.current();
      },
    });
    return () => {
      onlineRoom.disconnect(true);
    };
  }, []);

  // Mount Three.js scene once
  useEffect(() => {
    if (!mountRef.current) return;
    const scene = new ChessScene(mountRef.current, THEMES[themeId], (sq) => {
      clickHandlerRef.current(sq);
    });
    sceneRef.current = scene;
    scene.syncBoard(extractBoardPieces(chessRef.current));

    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync theme to 3D scene, audio engine, and CSS accent variable
  useEffect(() => {
    sceneRef.current?.applyTheme(currentTheme);
    chessAudio.setProfile(currentTheme.soundProfile);
    document.documentElement.style.setProperty('--accent', currentTheme.accentHex);
  }, [currentTheme]);

  // Sync sound toggle
  useEffect(() => {
    chessAudio.setEnabled(soundEnabled);
  }, [soundEnabled]);

  // Sync menu showcase mode
  useEffect(() => {
    sceneRef.current?.setMenuShowcaseMode(screen === 'menu');
  }, [screen]);

  // Sync 3D highlights whenever selection, board state, hint, or teach state changes
  const refreshHighlights = useCallback(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (screen === 'menu') {
      scene.setHighlights({
        selected: null,
        legalMoves: [],
        captureMoves: [],
        lastMove: null,
        checkSquare: null,
        hintMove: null,
        teachTargets: [],
        arrow: null,
      });
      return;
    }

    const chess = chessRef.current;
    const legalMoves: Square[] = [];
    const captureMoves: Square[] = [];

    if (selectedSquare) {
      const verbose = chess.moves({ square: selectedSquare, verbose: true });
      for (const m of verbose) {
        if (m.captured) captureMoves.push(m.to);
        else legalMoves.push(m.to);
      }
    }

    const checkSquare = chess.inCheck() ? findKingSquare(chess, chess.turn()) : null;

    let teachTargets: Square[] = [];
    let arrow: { from: Square; to: Square } | null = null;

    if (screen === 'teach') {
      if (teachTab !== 'strategies') {
        if (!challengeCompleted && activeLesson.challenge.targetSquares) {
          teachTargets = activeLesson.challenge.targetSquares;
        }
      } else {
        const step = activeStrategy.steps[strategyStepIndex];
        if (step?.highlightSquares) teachTargets = step.highlightSquares;
        if (step?.arrow) arrow = step.arrow;
      }
    }

    scene.setHighlights({
      selected: selectedSquare,
      legalMoves,
      captureMoves,
      lastMove,
      checkSquare,
      hintMove,
      teachTargets,
      arrow,
    });
  }, [
    screen,
    selectedSquare,
    lastMove,
    hintMove,
    teachTab,
    challengeCompleted,
    activeLesson,
    activeStrategy,
    strategyStepIndex,
    fen,
  ]);

  useEffect(() => {
    refreshHighlights();
  }, [refreshHighlights]);

  // Play sound for executed move
  const playMoveAudio = useCallback((move: Move, chessAfter: Chess) => {
    if (chessAfter.isCheckmate()) {
      chessAudio.playVictory();
    } else if (chessAfter.isDraw()) {
      chessAudio.playDraw();
    } else if (chessAfter.inCheck()) {
      chessAudio.playCheck();
    } else if (move.promotion) {
      chessAudio.playPromote();
    } else if (move.flags.includes('k') || move.flags.includes('q')) {
      chessAudio.playCastle();
    } else if (move.captured) {
      chessAudio.playCapture();
    } else {
      chessAudio.playMove();
    }
  }, []);

  const checkAndTriggerGameOver = useCallback((chess: Chess) => {
    if (!chess.isGameOver()) return false;
    if (chess.isCheckmate()) {
      const winner = chess.turn() === 'w' ? 'Black' : 'White';
      setGameOver({
        title: `${winner} Wins!`,
        subtitle: 'Checkmate delivered on the 3D arena.',
        isDraw: false,
      });
    } else if (chess.isStalemate()) {
      setGameOver({
        title: 'Draw by Stalemate',
        subtitle: 'No legal moves remaining, and the King is not in check.',
        isDraw: true,
      });
    } else if (chess.isThreefoldRepetition()) {
      setGameOver({
        title: 'Draw by Repetition',
        subtitle: 'The same board position occurred three times.',
        isDraw: true,
      });
    } else if (chess.isInsufficientMaterial()) {
      setGameOver({
        title: 'Draw — Insufficient Material',
        subtitle: 'Neither side has enough pieces left to force checkmate.',
        isDraw: true,
      });
    } else {
      setGameOver({
        title: 'Game Drawn',
        subtitle: '50-move rule or draw agreement.',
        isDraw: true,
      });
    }
    return true;
  }, []);

  // Start a match (PvP, PvC, or Online)
  const startMatch = useCallback((config: GameConfig, customStartFen?: string) => {
    stockfishEngine.stop();
    const chess = new Chess(customStartFen ?? START_FEN);
    chessRef.current = chess;

    const tc = TIME_CONTROLS.find((t) => t.id === config.timeControl) ?? TIME_CONTROLS[0];
    setGameConfig(config);
    setFen(chess.fen());
    setMoves([]);
    setSelectedSquare(null);
    setLastMove(null);
    setHintMove(null);
    setPendingPromotion(null);
    setGameOver(null);
    setIsThinking(false);
    setDrawOfferSent(false);
    setDrawOfferReceived(false);
    setRematchSent(false);
    setRematchReceived(false);
    setWhiteSeconds(tc.initialSeconds);
    setBlackSeconds(tc.initialSeconds);
    whiteSecondsRef.current = tc.initialSeconds;
    blackSecondsRef.current = tc.initialSeconds;
    setScreen('play');

    const startOrientation: Color =
      config.mode === 'pvc' || config.mode === 'online' ? config.playerColor : 'w';
    setBoardOrientation(startOrientation);
    setCameraPreset('classic');
    sceneRef.current?.syncBoard(extractBoardPieces(chess));
    sceneRef.current?.setCameraPreset('classic');
    sceneRef.current?.setOrientation(startOrientation);
    chessAudio.playMove();
  }, []);

  // Execute a legal move in PLAY mode
  const executePlayMove = useCallback(
    (from: Square, to: Square, promotion?: PieceSymbol, isRemoteOnlineMove = false) => {
      const chess = chessRef.current;
      let move: Move | null = null;
      try {
        move = chess.move({ from, to, promotion });
      } catch {
        chessAudio.playIllegal();
        return false;
      }
      if (!move) {
        chessAudio.playIllegal();
        return false;
      }

      const castle = getCastleRookSquares(move);
      sceneRef.current?.syncBoard(extractBoardPieces(chess), {
        from: move.from,
        to: move.to,
        piece: move.piece,
        isCastle: !!castle,
        rookFrom: castle?.rookFrom,
        rookTo: castle?.rookTo,
      });

      playMoveAudio(move, chess);

      // Apply Fischer clock increment to side who just moved
      let nextW = whiteSecondsRef.current;
      let nextB = blackSecondsRef.current;
      if (activeTimeControl.initialSeconds > 0 && activeTimeControl.incrementSeconds > 0) {
        if (move.color === 'w') {
          nextW += activeTimeControl.incrementSeconds;
          setWhiteSeconds(nextW);
          whiteSecondsRef.current = nextW;
        } else {
          nextB += activeTimeControl.incrementSeconds;
          setBlackSeconds(nextB);
          blackSecondsRef.current = nextB;
        }
      }

      const newFen = chess.fen();
      setFen(newFen);
      setSelectedSquare(null);
      setHintMove(null);
      setDrawOfferSent(false);
      setLastMove({ from: move.from, to: move.to });

      setMoves((prev) => [
        ...prev,
        {
          moveNumber: Math.floor(prev.length / 2) + 1,
          color: move!.color,
          san: move!.san,
          from: move!.from,
          to: move!.to,
          piece: move!.piece,
          captured: move!.captured,
          promotion: move!.promotion,
          fenAfter: newFen,
        },
      ]);

      // Send local player's move over WebRTC to online friend
      if (gameConfigRef.current.mode === 'online' && !isRemoteOnlineMove) {
        onlineRoom.send({
          type: 'move',
          from: move.from,
          to: move.to,
          promotion: move.promotion,
          whiteSeconds: activeTimeControl.initialSeconds > 0 ? nextW : undefined,
          blackSeconds: activeTimeControl.initialSeconds > 0 ? nextB : undefined,
        });
      }

      const ended = checkAndTriggerGameOver(chess);

      // Auto-flip camera in Local PvP
      if (!ended && gameConfigRef.current.mode === 'pvp' && gameConfigRef.current.autoFlipPvP) {
        const nextTurn = chess.turn();
        window.setTimeout(() => {
          setBoardOrientation(nextTurn);
          sceneRef.current?.setOrientation(nextTurn);
        }, 420);
      }

      return true;
    },
    [activeTimeControl, checkAndTriggerGameOver, playMoveAudio]
  );

  // Wire Online PeerJS callbacks to latest React state
  useEffect(() => {
    onlineConnectedHandlerRef.current = (role, code) => {
      if (role === 'host') {
        const setup = hostSetupRef.current;
        const hostColor: Color =
          setup.side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : setup.side;
        const guestColor: Color = hostColor === 'w' ? 'b' : 'w';

        onlineRoom.send({
          type: 'start',
          guestColor,
          timeControl: setup.timeControl,
          roomCode: code,
        });

        startMatch({
          mode: 'online',
          playerColor: hostColor,
          difficulty: 'elo800',
          timeControl: setup.timeControl,
          autoFlipPvP: false,
          roomCode: code,
        });
      }
    };

    onlineMsgHandlerRef.current = (msg) => {
      switch (msg.type) {
        case 'start':
          startMatch({
            mode: 'online',
            playerColor: msg.guestColor,
            difficulty: 'elo800',
            timeControl: msg.timeControl,
            autoFlipPvP: false,
            roomCode: msg.roomCode,
          });
          break;

        case 'move':
          if (typeof msg.whiteSeconds === 'number') {
            setWhiteSeconds(msg.whiteSeconds);
            whiteSecondsRef.current = msg.whiteSeconds;
          }
          if (typeof msg.blackSeconds === 'number') {
            setBlackSeconds(msg.blackSeconds);
            blackSecondsRef.current = msg.blackSeconds;
          }
          executePlayMove(msg.from, msg.to, msg.promotion, true);
          break;

        case 'resign': {
          const myColor = gameConfigRef.current.playerColor;
          const winner = myColor === 'w' ? 'White' : 'Black';
          chessAudio.playVictory();
          setGameOver({
            title: `${winner} Wins!`,
            subtitle: 'Your friend resigned the match.',
            isDraw: false,
          });
          break;
        }

        case 'draw_offer':
          setDrawOfferReceived(true);
          chessAudio.playSelect();
          break;

        case 'draw_accept':
          setDrawOfferSent(false);
          setDrawOfferReceived(false);
          chessAudio.playDraw();
          setGameOver({
            title: 'Draw Agreed',
            subtitle: 'Both players agreed to a draw.',
            isDraw: true,
          });
          break;

        case 'draw_decline':
          setDrawOfferSent(false);
          break;

        case 'rematch_offer':
          setRematchReceived(true);
          chessAudio.playSelect();
          break;

        case 'rematch_accept': {
          const cur = gameConfigRef.current;
          startMatch({
            ...cur,
            playerColor: msg.nextGuestColor,
          });
          break;
        }
      }
    };

    onlineDisconnectHandlerRef.current = () => {
      if (gameConfigRef.current.mode === 'online' && !gameOverRef.current) {
        chessAudio.playDraw();
        setGameOver({
          title: 'Friend Disconnected',
          subtitle: 'The peer-to-peer connection closed.',
          isDraw: true,
        });
      }
    };
  }, [executePlayMove, startMatch]);

  // Stockfish turn trigger in PvC mode
  useEffect(() => {
    if (screen !== 'play') return;
    if (gameConfig.mode !== 'pvc') return;
    if (gameOver || pendingPromotion) return;

    const chess = chessRef.current;
    if (chess.isGameOver()) return;
    if (chess.turn() === gameConfig.playerColor) return;

    let cancelled = false;
    setIsThinking(true);

    const diff = DIFFICULTIES.find((d) => d.id === gameConfig.difficulty) ?? DIFFICULTIES[1];
    const currentFen = chess.fen();

    const timer = window.setTimeout(async () => {
      const result = await stockfishEngine.getBestMove(currentFen, diff);
      if (cancelled) return;
      setIsThinking(false);
      if (result) {
        setEngineLabel(result.engineType === 'stockfish' ? 'Stockfish 19' : 'AI');
        executePlayMove(result.from, result.to, result.promotion ?? 'q');
      }
    }, 340);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      stockfishEngine.stop();
      setIsThinking(false);
    };
  }, [fen, screen, gameConfig, gameOver, pendingPromotion, executePlayMove]);

  // Countdown clock in Play mode
  useEffect(() => {
    if (screen !== 'play' || activeTimeControl.initialSeconds === 0 || gameOver) return;
    if (moves.length === 0 && (gameConfig.mode === 'pvp' || gameConfig.mode === 'online')) return;

    const interval = window.setInterval(() => {
      const turn = chessRef.current.turn();
      if (turn === 'w') {
        setWhiteSeconds((prev) => {
          if (prev <= 1) {
            chessAudio.playVictory();
            setGameOver({
              title: 'Black Wins on Time!',
              subtitle: 'White ran out of time on the clock.',
              isDraw: false,
            });
            return 0;
          }
          return prev - 1;
        });
      } else {
        setBlackSeconds((prev) => {
          if (prev <= 1) {
            chessAudio.playVictory();
            setGameOver({
              title: 'White Wins on Time!',
              subtitle: 'Black ran out of time on the clock.',
              isDraw: false,
            });
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [screen, activeTimeControl.initialSeconds, gameOver, moves.length, gameConfig.mode]);

  // Load a Teach Me piece/special lesson onto the 3D board
  const loadLessonOnBoard = useCallback((lessonId: string) => {
    const lesson = PIECE_LESSONS.find((l) => l.id === lessonId) ?? PIECE_LESSONS[0];
    setActiveLessonId(lesson.id);
    setChallengeCompleted(false);
    setHintMove(null);
    setLastMove(null);

    const chess = new Chess(lesson.fen);
    chessRef.current = chess;
    setFen(chess.fen());
    setSelectedSquare(lesson.focusSquare);

    sceneRef.current?.syncBoard(extractBoardPieces(chess));
    setBoardOrientation('w');
    sceneRef.current?.setOrientation('w');
  }, []);

  // Load a Famous Strategy at a specific step index
  const loadStrategyStep = useCallback(
    (strategyId: string, targetStep: number, animateLastStep: boolean) => {
      const strategy = FAMOUS_STRATEGIES.find((s) => s.id === strategyId) ?? FAMOUS_STRATEGIES[0];
      const clamped = Math.max(0, Math.min(strategy.steps.length - 1, targetStep));
      const chess = new Chess(strategy.startFen);

      let animatedMove: Move | null = null;
      for (let i = 1; i <= clamped; i++) {
        const st = strategy.steps[i];
        if (st.from && st.to) {
          const mv = chess.move({ from: st.from, to: st.to, promotion: st.promotion ?? 'q' });
          if (i === clamped) animatedMove = mv;
        }
      }

      chessRef.current = chess;
      setFen(chess.fen());
      setSelectedSquare(null);
      setHintMove(null);
      setStrategyStepIndex(clamped);

      if (animatedMove && animateLastStep) {
        const castle = getCastleRookSquares(animatedMove);
        sceneRef.current?.syncBoard(extractBoardPieces(chess), {
          from: animatedMove.from,
          to: animatedMove.to,
          piece: animatedMove.piece,
          isCastle: !!castle,
          rookFrom: castle?.rookFrom,
          rookTo: castle?.rookTo,
        });
        setLastMove({ from: animatedMove.from, to: animatedMove.to });
        playMoveAudio(animatedMove, chess);
      } else {
        sceneRef.current?.syncBoard(extractBoardPieces(chess));
        setLastMove(animatedMove ? { from: animatedMove.from, to: animatedMove.to } : null);
      }

      setBoardOrientation(strategy.side);
      sceneRef.current?.setOrientation(strategy.side);
    },
    [playMoveAudio]
  );

  // Auto-play timer for Famous Strategies
  useEffect(() => {
    if (screen !== 'teach' || teachTab !== 'strategies' || !isAutoPlaying) return;
    if (strategyStepIndex >= activeStrategy.steps.length - 1) {
      setIsAutoPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      loadStrategyStep(activeStrategy.id, strategyStepIndex + 1, true);
    }, 1650);
    return () => window.clearTimeout(timer);
  }, [screen, teachTab, isAutoPlaying, strategyStepIndex, activeStrategy, loadStrategyStep]);

  // Unified 3D square click handler
  const handleSquareClick = useCallback(
    (square: Square) => {
      if (screen === 'play') {
        if (gameOver || isThinking || pendingPromotion) return;
        const chess = chessRef.current;

        // Ignore clicks during opponent's turn in PvC or Online mode
        if (
          (gameConfig.mode === 'pvc' || gameConfig.mode === 'online') &&
          chess.turn() !== gameConfig.playerColor
        ) {
          return;
        }

        if (selectedSquare) {
          if (selectedSquare === square) {
            setSelectedSquare(null);
            return;
          }

          const legalFromSelected = chess.moves({ square: selectedSquare, verbose: true });
          const matching = legalFromSelected.filter((m) => m.to === square);

          if (matching.length > 0) {
            if (matching.some((m) => m.promotion)) {
              setPendingPromotion({
                from: selectedSquare,
                to: square,
                color: chess.turn(),
              });
              return;
            }
            executePlayMove(selectedSquare, square);
            return;
          }
        }

        const piece = chess.get(square);
        if (piece && piece.color === chess.turn()) {
          setSelectedSquare(square);
          chessAudio.playSelect();
        } else {
          setSelectedSquare(null);
        }
        return;
      }

      if (screen === 'teach' && teachTab !== 'strategies') {
        const chess = chessRef.current;
        if (selectedSquare) {
          if (selectedSquare === square) {
            setSelectedSquare(null);
            return;
          }
          const legalFromSelected = chess.moves({ square: selectedSquare, verbose: true });
          const match = legalFromSelected.find((m) => m.to === square);
          if (match) {
            const mv = chess.move({
              from: selectedSquare,
              to: square,
              promotion: match.promotion ? 'q' : undefined,
            });
            if (mv) {
              const castle = getCastleRookSquares(mv);
              sceneRef.current?.syncBoard(extractBoardPieces(chess), {
                from: mv.from,
                to: mv.to,
                piece: mv.piece,
                isCastle: !!castle,
                rookFrom: castle?.rookFrom,
                rookTo: castle?.rookTo,
              });
              setFen(chess.fen());
              setLastMove({ from: mv.from, to: mv.to });
              setSelectedSquare(null);

              const solved = activeLesson.challenge.acceptedMoves.some(
                (a) => a.from === mv.from && a.to === mv.to
              );
              if (solved) {
                setChallengeCompleted(true);
                chessAudio.playSuccess();
              } else {
                playMoveAudio(mv, chess);
              }
              return;
            }
          }
        }

        const piece = chess.get(square);
        if (piece && piece.color === chess.turn()) {
          setSelectedSquare(square);
          chessAudio.playSelect();
        } else {
          setSelectedSquare(null);
        }
      }
    },
    [
      screen,
      gameOver,
      isThinking,
      pendingPromotion,
      gameConfig,
      selectedSquare,
      executePlayMove,
      teachTab,
      activeLesson,
      playMoveAudio,
    ]
  );

  useEffect(() => {
    clickHandlerRef.current = handleSquareClick;
  }, [handleSquareClick]);

  // Online menu actions
  const handleCreateOnlineRoom = useCallback((side: OnlineSideChoice, tc: TimeControlId) => {
    hostSetupRef.current = { side, timeControl: tc };
    setHostedRoomCode('');
    onlineRoom
      .createRoom()
      .then((code) => setHostedRoomCode(code))
      .catch(() => {});
  }, []);

  const handleJoinOnlineRoom = useCallback((code: string) => {
    onlineRoom.joinRoom(code).catch(() => {});
  }, []);

  const handleCancelOnlineRoom = useCallback(() => {
    onlineRoom.disconnect();
    setHostedRoomCode('');
  }, []);

  const handleBackToMenu = useCallback(() => {
    stockfishEngine.stop();
    onlineRoom.disconnect();
    setHostedRoomCode('');
    setIsAutoPlaying(false);
    setGameOver(null);
    setPendingPromotion(null);
    setSelectedSquare(null);
    setHintMove(null);
    setLastMove(null);
    setDrawOfferSent(false);
    setDrawOfferReceived(false);
    setRematchSent(false);
    setRematchReceived(false);

    const fresh = new Chess();
    chessRef.current = fresh;
    setFen(fresh.fen());
    sceneRef.current?.syncBoard(extractBoardPieces(fresh));
    setScreen('menu');
  }, []);

  const handleOpenTeach = useCallback(() => {
    stockfishEngine.stop();
    onlineRoom.disconnect();
    setHostedRoomCode('');
    setScreen('teach');
    setTeachTab('pieces');
    setIsAutoPlaying(false);
    setCameraPreset('classic');
    sceneRef.current?.setCameraPreset('classic');
    loadLessonOnBoard(PIECE_LESSONS[0].id);
  }, [loadLessonOnBoard]);

  const handleTeachTabChange = useCallback(
    (nextTab: TeachTab) => {
      setTeachTab(nextTab);
      setIsAutoPlaying(false);
      if (nextTab === 'pieces') {
        loadLessonOnBoard(PIECE_LESSONS.find((l) => l.category === 'pieces')!.id);
      } else if (nextTab === 'special') {
        loadLessonOnBoard(PIECE_LESSONS.find((l) => l.category === 'special')!.id);
      } else {
        setActiveStrategyId(FAMOUS_STRATEGIES[0].id);
        loadStrategyStep(FAMOUS_STRATEGIES[0].id, 0, false);
      }
    },
    [loadLessonOnBoard, loadStrategyStep]
  );

  const handleNextLesson = useCallback(() => {
    const idx = PIECE_LESSONS.findIndex((l) => l.id === activeLessonId);
    const next = PIECE_LESSONS[(idx + 1) % PIECE_LESSONS.length];
    setTeachTab(next.category);
    loadLessonOnBoard(next.id);
  }, [activeLessonId, loadLessonOnBoard]);

  const handleUndo = useCallback(() => {
    if (isThinking || moves.length === 0 || gameConfig.mode === 'online') return;
    const chess = chessRef.current;
    const pliesToUndo =
      gameConfig.mode === 'pvc' && chess.turn() === gameConfig.playerColor && moves.length >= 2
        ? 2
        : 1;

    for (let i = 0; i < pliesToUndo; i++) {
      chess.undo();
    }

    const updatedMoves = moves.slice(0, Math.max(0, moves.length - pliesToUndo));
    const prevLast = updatedMoves[updatedMoves.length - 1];
    setMoves(updatedMoves);
    setFen(chess.fen());
    setSelectedSquare(null);
    setHintMove(null);
    setGameOver(null);
    setLastMove(prevLast ? { from: prevLast.from, to: prevLast.to } : null);
    sceneRef.current?.syncBoard(extractBoardPieces(chess));
    chessAudio.playSelect();

    if (gameConfig.mode === 'pvp' && gameConfig.autoFlipPvP) {
      const t = chess.turn();
      setBoardOrientation(t);
      sceneRef.current?.setOrientation(t);
    }
  }, [gameConfig, isThinking, moves]);

  const handleHint = useCallback(async () => {
    if (isThinking || hintLoading || gameOver || gameConfig.mode === 'online') return;
    setHintLoading(true);
    const res = await stockfishEngine.getHint(chessRef.current.fen());
    setHintLoading(false);
    if (res) {
      setHintMove({ from: res.from, to: res.to });
      chessAudio.playSelect();
    }
  }, [gameConfig.mode, gameOver, hintLoading, isThinking]);

  const handleFlipBoard = useCallback(() => {
    const next: Color = boardOrientation === 'w' ? 'b' : 'w';
    setBoardOrientation(next);
    sceneRef.current?.setOrientation(next);
  }, [boardOrientation]);

  const handleSelectCamera = useCallback((preset: CameraPreset) => {
    setCameraPreset(preset);
    sceneRef.current?.setCameraPreset(preset);
  }, []);

  const handleResign = useCallback(() => {
    if (gameOver) return;
    if (gameConfig.mode === 'online') {
      onlineRoom.send({ type: 'resign' });
    }
    const loser =
      gameConfig.mode === 'pvc' || gameConfig.mode === 'online'
        ? gameConfig.playerColor === 'w'
          ? 'White'
          : 'Black'
        : chessRef.current.turn() === 'w'
          ? 'White'
          : 'Black';
    const winner = loser === 'White' ? 'Black' : 'White';
    chessAudio.playVictory();
    setGameOver({
      title: `${winner} Wins by Resignation`,
      subtitle: `${loser} resigned the match.`,
      isDraw: false,
    });
  }, [gameConfig, gameOver]);

  const handleOfferDraw = useCallback(() => {
    if (gameConfig.mode !== 'online' || drawOfferSent || gameOver) return;
    if (onlineRoom.send({ type: 'draw_offer' })) {
      setDrawOfferSent(true);
      chessAudio.playSelect();
    }
  }, [drawOfferSent, gameConfig.mode, gameOver]);

  const handleAcceptDraw = useCallback(() => {
    onlineRoom.send({ type: 'draw_accept' });
    setDrawOfferReceived(false);
    chessAudio.playDraw();
    setGameOver({
      title: 'Draw Agreed',
      subtitle: 'Both players agreed to a draw.',
      isDraw: true,
    });
  }, []);

  const handleDeclineDraw = useCallback(() => {
    onlineRoom.send({ type: 'draw_decline' });
    setDrawOfferReceived(false);
  }, []);

  const handleRequestRematch = useCallback(() => {
    if (gameConfig.mode !== 'online') {
      startMatch(gameConfig);
      return;
    }
    if (onlineRoom.send({ type: 'rematch_offer' })) {
      setRematchSent(true);
    }
  }, [gameConfig, startMatch]);

  const handleAcceptRematch = useCallback(() => {
    const myNextColor: Color = gameConfig.playerColor === 'w' ? 'b' : 'w';
    const peerNextColor: Color = gameConfig.playerColor;
    onlineRoom.send({ type: 'rematch_accept', nextGuestColor: peerNextColor });
    startMatch({
      ...gameConfig,
      playerColor: myNextColor,
    });
  }, [gameConfig, startMatch]);

  const { capturedByWhite, capturedByBlack, materialAdvantage } = useMemo(
    () => computeCapturedAndAdvantage(chessRef.current),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fen]
  );

  return (
    <div className="app-root">
      {/* Persistent Full-Viewport 3D Canvas */}
      <div ref={mountRef} className="canvas-stage" />

      {/* Main Menu Overlay */}
      {screen === 'menu' && (
        <MainMenu
          themeId={themeId}
          onSelectTheme={setThemeId}
          soundEnabled={soundEnabled}
          onToggleSound={() => setSoundEnabled((s) => !s)}
          onStartGame={(cfg) => startMatch(cfg)}
          onOpenTeach={handleOpenTeach}
          initialJoinCode={initialJoinCode}
          onlineStatus={onlineStatus}
          onlineStatusText={onlineStatusText}
          hostedRoomCode={hostedRoomCode}
          onCreateOnlineRoom={handleCreateOnlineRoom}
          onJoinOnlineRoom={handleJoinOnlineRoom}
          onCancelOnlineRoom={handleCancelOnlineRoom}
          canInstallApp={!!installPrompt}
          onInstallApp={handleInstallApp}
        />
      )}

      {/* Play Mode HUD */}
      {screen === 'play' && (
        <GameHUD
          config={gameConfig}
          turn={chessRef.current.turn()}
          inCheck={chessRef.current.inCheck()}
          isThinking={isThinking}
          engineLabel={engineLabel}
          moves={moves}
          capturedByWhite={capturedByWhite}
          capturedByBlack={capturedByBlack}
          materialAdvantage={materialAdvantage}
          whiteSeconds={whiteSeconds}
          blackSeconds={blackSeconds}
          isTimed={activeTimeControl.initialSeconds > 0}
          themeId={themeId}
          cameraPreset={cameraPreset}
          soundEnabled={soundEnabled}
          canUndo={moves.length > 0 && !gameOver}
          hintLoading={hintLoading}
          onlineStatus={onlineStatus}
          drawOfferSent={drawOfferSent}
          drawOfferReceived={drawOfferReceived}
          onOfferDraw={handleOfferDraw}
          onAcceptDraw={handleAcceptDraw}
          onDeclineDraw={handleDeclineDraw}
          onSelectTheme={setThemeId}
          onSelectCamera={handleSelectCamera}
          onFlipBoard={handleFlipBoard}
          onToggleSound={() => setSoundEnabled((s) => !s)}
          onUndo={handleUndo}
          onHint={handleHint}
          onRestart={() => startMatch(gameConfig)}
          onResign={handleResign}
          onBackToMenu={handleBackToMenu}
        />
      )}

      {/* Teach Me Mode HUD */}
      {screen === 'teach' && (
        <TeachPanel
          tab={teachTab}
          onChangeTab={handleTeachTabChange}
          pieceLessons={PIECE_LESSONS}
          activeLessonId={activeLessonId}
          onSelectLesson={loadLessonOnBoard}
          challengeCompleted={challengeCompleted}
          onResetLesson={() => loadLessonOnBoard(activeLessonId)}
          onNextLesson={handleNextLesson}
          strategies={FAMOUS_STRATEGIES}
          activeStrategyId={activeStrategyId}
          onSelectStrategy={(id) => {
            setIsAutoPlaying(false);
            setActiveStrategyId(id);
            loadStrategyStep(id, 0, false);
          }}
          strategyStepIndex={strategyStepIndex}
          isAutoPlaying={isAutoPlaying}
          onStepPrev={() => {
            setIsAutoPlaying(false);
            loadStrategyStep(activeStrategyId, strategyStepIndex - 1, false);
          }}
          onStepNext={() => {
            setIsAutoPlaying(false);
            loadStrategyStep(activeStrategyId, strategyStepIndex + 1, true);
          }}
          onStepReset={() => {
            setIsAutoPlaying(false);
            loadStrategyStep(activeStrategyId, 0, false);
          }}
          onToggleAutoPlay={() => {
            if (!isAutoPlaying && strategyStepIndex >= activeStrategy.steps.length - 1) {
              loadStrategyStep(activeStrategyId, 0, false);
            }
            setIsAutoPlaying((v) => !v);
          }}
          onPracticeStrategy={() => {
            setIsAutoPlaying(false);
            const fenNow = chessRef.current.fen();
            const safeFen = chessRef.current.isGameOver() ? activeStrategy.startFen : fenNow;
            startMatch(
              {
                mode: 'pvc',
                playerColor: activeStrategy.side,
                difficulty: 'elo800',
                timeControl: 'unlimited',
                autoFlipPvP: false,
              },
              safeFen
            );
          }}
          themeId={themeId}
          onSelectTheme={setThemeId}
          soundEnabled={soundEnabled}
          onToggleSound={() => setSoundEnabled((s) => !s)}
          onBackToMenu={handleBackToMenu}
        />
      )}

      {/* Promotion Modal */}
      {pendingPromotion && (
        <PromotionModal
          color={pendingPromotion.color}
          onSelect={(piece) => {
            const p = pendingPromotion;
            setPendingPromotion(null);
            executePlayMove(p.from, p.to, piece);
          }}
          onCancel={() => setPendingPromotion(null)}
        />
      )}

      {/* Game Over Modal */}
      {gameOver && (
        <GameOverModal
          info={gameOver}
          isOnline={gameConfig.mode === 'online'}
          onlineConnected={onlineStatus === 'connected'}
          rematchSent={rematchSent}
          rematchReceived={rematchReceived}
          onRematch={handleRequestRematch}
          onAcceptRematch={handleAcceptRematch}
          onBackToMenu={handleBackToMenu}
          onDismiss={() => setGameOver(null)}
        />
      )}
    </div>
  );
}

export default App;

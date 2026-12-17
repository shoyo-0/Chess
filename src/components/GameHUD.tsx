import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Flag,
  Handshake,
  Lightbulb,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { Color, PieceSymbol } from 'chess.js';
import type {
  CameraPreset,
  GameConfig,
  MoveRecord,
  OnlineConnectionStatus,
  ThemeId,
} from '../types/chess';
import { DIFFICULTIES, THEME_LIST } from '../themes/themeDefinitions';

interface GameHUDProps {
  config: GameConfig;
  turn: Color;
  inCheck: boolean;
  isThinking: boolean;
  engineLabel: string;
  moves: MoveRecord[];
  capturedByWhite: PieceSymbol[];
  capturedByBlack: PieceSymbol[];
  materialAdvantage: number;
  whiteSeconds: number;
  blackSeconds: number;
  isTimed: boolean;
  themeId: ThemeId;
  cameraPreset: CameraPreset;
  soundEnabled: boolean;
  canUndo: boolean;
  hintLoading: boolean;
  // Online state
  onlineStatus: OnlineConnectionStatus;
  drawOfferSent: boolean;
  drawOfferReceived: boolean;
  onOfferDraw: () => void;
  onAcceptDraw: () => void;
  onDeclineDraw: () => void;

  onSelectTheme: (id: ThemeId) => void;
  onSelectCamera: (preset: CameraPreset) => void;
  onFlipBoard: () => void;
  onToggleSound: () => void;
  onUndo: () => void;
  onHint: () => void;
  onRestart: () => void;
  onResign: () => void;
  onBackToMenu: () => void;
}

const PIECE_UNICODE: Record<Color, Record<PieceSymbol, string>> = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
};

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  config,
  turn,
  inCheck,
  isThinking,
  moves,
  capturedByWhite,
  capturedByBlack,
  materialAdvantage,
  whiteSeconds,
  blackSeconds,
  isTimed,
  themeId,
  cameraPreset,
  soundEnabled,
  canUndo,
  hintLoading,
  onlineStatus,
  drawOfferSent,
  drawOfferReceived,
  onOfferDraw,
  onAcceptDraw,
  onDeclineDraw,
  onSelectTheme,
  onSelectCamera,
  onFlipBoard,
  onToggleSound,
  onUndo,
  onHint,
  onRestart,
  onResign,
  onBackToMenu,
}) => {
  const [themeOpen, setThemeOpen] = useState(false);
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const isOnline = config.mode === 'online';
  const isMyOnlineTurn = isOnline && turn === config.playerColor;
  const diffObj = DIFFICULTIES.find((d) => d.id === config.difficulty);
  const aiTitle = diffObj ? `AI · ${diffObj.elo} ELO` : 'AI';

  const whiteName =
    config.mode === 'pvp'
      ? 'White'
      : config.mode === 'online'
        ? config.playerColor === 'w'
          ? 'You (White)'
          : 'Friend (White)'
        : config.playerColor === 'w'
          ? 'You (White)'
          : aiTitle;

  const blackName =
    config.mode === 'pvp'
      ? 'Black'
      : config.mode === 'online'
        ? config.playerColor === 'b'
          ? 'You (Black)'
          : 'Friend (Black)'
        : config.playerColor === 'b'
          ? 'You (Black)'
          : aiTitle;

  const movePairs: Array<{ num: number; white?: MoveRecord; black?: MoveRecord }> = [];
  for (const m of moves) {
    if (m.color === 'w') {
      movePairs.push({ num: m.moveNumber, white: m });
    } else {
      const last = movePairs[movePairs.length - 1];
      if (last && !last.black && last.num === m.moveNumber) {
        last.black = m;
      } else {
        movePairs.push({ num: m.moveNumber, black: m });
      }
    }
  }

  const handleCopyRoomCode = async () => {
    if (!config.roomCode) return;
    try {
      await navigator.clipboard.writeText(config.roomCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1600);
    } catch {
      // ignore
    }
  };

  const turnText = isThinking
    ? `${aiTitle} thinking…`
    : isOnline
      ? inCheck
        ? isMyOnlineTurn
          ? 'You are in check!'
          : 'Friend is in check!'
        : isMyOnlineTurn
          ? 'Your turn'
          : "Friend's turn…"
      : inCheck
        ? `${turn === 'w' ? 'White' : 'Black'} in check`
        : `${turn === 'w' ? 'White' : 'Black'} to move`;

  return (
    <div className="hud-layer">
      {/* Top Floating Bar */}
      <div className="hud-topbar">
        <div className="topbar-left">
          <button className="soft-pill icon-btn" onClick={onBackToMenu}>
            <ArrowLeft size={16} />
            <span>{isOnline ? 'Leave' : 'Menu'}</span>
          </button>

          {isOnline && config.roomCode && (
            <button
              className={`soft-pill online-badge ${
                onlineStatus === 'connected' ? 'connected' : 'offline'
              }`}
              onClick={handleCopyRoomCode}
              title="Click to copy room code"
            >
              {onlineStatus === 'connected' ? <Wifi size={14} /> : <WifiOff size={14} />}
              <span>
                {onlineStatus === 'connected'
                  ? copiedCode
                    ? 'Copied!'
                    : `Room ${config.roomCode}`
                  : 'Disconnected'}
              </span>
              {onlineStatus === 'connected' &&
                (copiedCode ? <Check size={13} /> : <Copy size={13} />)}
            </button>
          )}
        </div>

        <div className={`turn-pill soft-pill ${inCheck ? 'danger' : ''}`}>
          <span
            className={`turn-dot ${turn === 'w' ? 'white' : 'black'} ${
              isThinking || (isOnline && !isMyOnlineTurn) ? 'pulse' : ''
            }`}
          />
          <span>{turnText}</span>
        </div>

        <div className="topbar-actions">
          <div className="theme-popover-wrap">
            <button
              className="soft-pill icon-btn"
              onClick={() => setThemeOpen((o) => !o)}
              title="Change Theme"
            >
              <Palette size={16} />
              <span className="hide-sm">Theme</span>
            </button>
            {themeOpen && (
              <div className="theme-popover surface-card anim-in">
                {THEME_LIST.map((t) => (
                  <button
                    key={t.id}
                    className={`theme-pop-item ${t.id === themeId ? 'active' : ''}`}
                    onClick={() => {
                      onSelectTheme(t.id);
                      setThemeOpen(false);
                    }}
                  >
                    <span className="swatch-disc mini">
                      <span style={{ background: t.previewColors[0] }} />
                      <span style={{ background: t.previewColors[1] }} />
                    </span>
                    <span>{t.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            className="soft-pill icon-btn"
            onClick={onToggleSound}
            title={soundEnabled ? 'Mute' : 'Unmute'}
          >
            {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>

          <button
            className="soft-pill icon-btn"
            onClick={() => setPanelCollapsed((c) => !c)}
            title={panelCollapsed ? 'Show match panel' : 'Hide match panel'}
          >
            {panelCollapsed ? <PanelRightOpen size={16} /> : <PanelRightClose size={16} />}
          </button>
        </div>
      </div>

      {/* Incoming Online Draw Offer Toast */}
      {isOnline && drawOfferReceived && (
        <div className="draw-toast surface-card anim-in">
          <Handshake size={18} className="accent-icon" />
          <span>Your friend offered a draw</span>
          <div className="draw-toast-actions">
            <button className="play-btn compact" onClick={onAcceptDraw}>
              Accept
            </button>
            <button className="soft-btn" onClick={onDeclineDraw}>
              Decline
            </button>
          </div>
        </div>
      )}

      {/* Sleek Collapsible Match Drawer */}
      {!panelCollapsed && (
        <aside className="hud-sidebar surface-card anim-in">
          {/* Black Player */}
          <div className={`player-strip ${turn === 'b' ? 'active-turn' : ''}`}>
            <div className="player-id">
              <span className="piece-badge dark">♚</span>
              <div className="player-meta">
                <div className="player-name">{blackName}</div>
                <div className="captured-row">
                  {capturedByBlack.map((p, i) => (
                    <span key={i}>{PIECE_UNICODE.w[p]}</span>
                  ))}
                  {materialAdvantage < 0 && (
                    <span className="adv-badge">+{Math.abs(materialAdvantage)}</span>
                  )}
                </div>
              </div>
            </div>
            {isTimed && (
              <div className={`clock-readout ${blackSeconds <= 30 ? 'low' : ''}`}>
                {formatClock(blackSeconds)}
              </div>
            )}
          </div>

          {/* Moves List */}
          <div className="move-log-wrap">
            <div className="move-log-header">
              <span>Moves</span>
              <span className="muted-tag">{moves.length}</span>
            </div>
            <div className="move-log-list">
              {movePairs.length === 0 ? (
                <div className="empty-log">
                  {isOnline
                    ? isMyOnlineTurn
                      ? 'Make the opening move'
                      : 'Waiting for friend…'
                    : 'Select a piece on the board'}
                </div>
              ) : (
                movePairs.map((pair) => (
                  <div key={pair.num} className="move-row">
                    <span className="move-num">{pair.num}.</span>
                    <span className="move-san">{pair.white?.san ?? '…'}</span>
                    <span className="move-san">{pair.black?.san ?? ''}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* White Player */}
          <div className={`player-strip ${turn === 'w' ? 'active-turn' : ''}`}>
            <div className="player-id">
              <span className="piece-badge light">♔</span>
              <div className="player-meta">
                <div className="player-name">{whiteName}</div>
                <div className="captured-row">
                  {capturedByWhite.map((p, i) => (
                    <span key={i}>{PIECE_UNICODE.b[p]}</span>
                  ))}
                  {materialAdvantage > 0 && (
                    <span className="adv-badge">+{materialAdvantage}</span>
                  )}
                </div>
              </div>
            </div>
            {isTimed && (
              <div className={`clock-readout ${whiteSeconds <= 30 ? 'low' : ''}`}>
                {formatClock(whiteSeconds)}
              </div>
            )}
          </div>

          {/* Controls (Online vs Local/AI) */}
          {isOnline ? (
            <div className="hud-actions-grid">
              <button
                className="soft-btn"
                onClick={onOfferDraw}
                disabled={drawOfferSent || onlineStatus !== 'connected'}
              >
                <Handshake size={15} />
                <span>{drawOfferSent ? 'Draw Sent' : 'Offer Draw'}</span>
              </button>
              <button
                className="soft-btn danger-subtle"
                onClick={onResign}
                disabled={onlineStatus !== 'connected'}
              >
                <Flag size={15} />
                <span>Resign</span>
              </button>
            </div>
          ) : (
            <div className="hud-actions-grid">
              <button
                className="soft-btn"
                onClick={onHint}
                disabled={isThinking || hintLoading}
                title="Show suggested move"
              >
                <Lightbulb size={15} />
                <span>{hintLoading ? 'Thinking…' : 'Hint'}</span>
              </button>
              <button className="soft-btn" onClick={onUndo} disabled={!canUndo || isThinking}>
                <RotateCcw size={15} />
                <span>Undo</span>
              </button>
              <button className="soft-btn" onClick={onRestart}>
                <RefreshCw size={15} />
                <span>Restart</span>
              </button>
              <button className="soft-btn danger-subtle" onClick={onResign}>
                <Flag size={15} />
                <span>Resign</span>
              </button>
            </div>
          )}
        </aside>
      )}

      {/* Smooth Floating Camera Dock */}
      <div className="camera-dock soft-pill">
        {(
          [
            { id: 'classic', label: 'Classic' },
            { id: 'low', label: 'Low' },
            { id: 'top', label: 'Top' },
            { id: 'side', label: 'Side' },
          ] as Array<{ id: CameraPreset; label: string }>
        ).map((c) => (
          <button
            key={c.id}
            className={`cam-btn ${cameraPreset === c.id ? 'active' : ''}`}
            onClick={() => onSelectCamera(c.id)}
          >
            {c.label}
          </button>
        ))}
        <span className="dock-sep" />
        <button className="cam-btn" onClick={onFlipBoard} title="Flip board view">
          <RotateCw size={14} />
          <span>Flip</span>
        </button>
      </div>
    </div>
  );
};

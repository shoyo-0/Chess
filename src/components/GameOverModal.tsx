import React from 'react';
import { Crown, Home, Loader2, RefreshCw } from 'lucide-react';

export interface GameOverInfo {
  title: string;
  subtitle: string;
  isDraw: boolean;
}

interface GameOverModalProps {
  info: GameOverInfo;
  isOnline?: boolean;
  onlineConnected?: boolean;
  rematchSent?: boolean;
  rematchReceived?: boolean;
  onRematch: () => void;
  onAcceptRematch?: () => void;
  onBackToMenu: () => void;
  onDismiss: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  info,
  isOnline = false,
  onlineConnected = false,
  rematchSent = false,
  rematchReceived = false,
  onRematch,
  onAcceptRematch,
  onBackToMenu,
  onDismiss,
}) => {
  return (
    <div className="modal-backdrop" onClick={onDismiss}>
      <div
        className="modal-card surface-card gameover-card anim-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={`gameover-emblem ${info.isDraw ? 'draw' : ''}`}>
          <Crown size={28} />
        </div>
        <h2>{info.title}</h2>
        <p>{info.subtitle}</p>
        <div className="gameover-actions">
          {isOnline ? (
            onlineConnected ? (
              rematchReceived ? (
                <button className="play-btn" onClick={onAcceptRematch}>
                  <RefreshCw size={16} />
                  <span>Accept Rematch (Swap Sides)</span>
                </button>
              ) : (
                <button className="play-btn" onClick={onRematch} disabled={rematchSent}>
                  {rematchSent ? (
                    <>
                      <Loader2 size={16} className="spin" />
                      <span>Waiting for friend…</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw size={16} />
                      <span>Request Rematch</span>
                    </>
                  )}
                </button>
              )
            ) : null
          ) : (
            <button className="play-btn" onClick={onRematch}>
              <RefreshCw size={16} />
              <span>Play Again</span>
            </button>
          )}
          <button className="soft-btn" onClick={onBackToMenu}>
            <Home size={16} />
            <span>Main Menu</span>
          </button>
          <button className="ghost-link" onClick={onDismiss}>
            Inspect Final 3D Board
          </button>
        </div>
      </div>
    </div>
  );
};

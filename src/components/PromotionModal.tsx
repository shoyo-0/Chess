import React from 'react';
import type { Color, PieceSymbol } from 'chess.js';

interface PromotionModalProps {
  color: Color;
  onSelect: (piece: PieceSymbol) => void;
  onCancel: () => void;
}

const CHOICES: Array<{ symbol: PieceSymbol; name: string; w: string; b: string }> = [
  { symbol: 'q', name: 'Queen', w: '♕', b: '♛' },
  { symbol: 'r', name: 'Rook', w: '♖', b: '♜' },
  { symbol: 'b', name: 'Bishop', w: '♗', b: '♝' },
  { symbol: 'n', name: 'Knight', w: '♘', b: '♞' },
];

export const PromotionModal: React.FC<PromotionModalProps> = ({ color, onSelect, onCancel }) => {
  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal-card surface-card anim-in" onClick={(e) => e.stopPropagation()}>
        <h3>Promote Your Pawn</h3>
        <p>Choose the piece to crown on the 8th rank</p>
        <div className="promotion-grid">
          {CHOICES.map((c) => (
            <button key={c.symbol} className="promo-btn" onClick={() => onSelect(c.symbol)}>
              <span className="promo-glyph">{color === 'w' ? c.w : c.b}</span>
              <span>{c.name}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

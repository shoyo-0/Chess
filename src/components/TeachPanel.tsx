import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Swords,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { FamousStrategy, TeachPieceLesson, ThemeId } from '../types/chess';
import { THEME_LIST } from '../themes/themeDefinitions';

export type TeachTab = 'pieces' | 'special' | 'strategies';

interface TeachPanelProps {
  tab: TeachTab;
  onChangeTab: (tab: TeachTab) => void;
  pieceLessons: TeachPieceLesson[];
  activeLessonId: string;
  onSelectLesson: (id: string) => void;
  challengeCompleted: boolean;
  onResetLesson: () => void;
  onNextLesson: () => void;

  strategies: FamousStrategy[];
  activeStrategyId: string;
  onSelectStrategy: (id: string) => void;
  strategyStepIndex: number;
  isAutoPlaying: boolean;
  onStepPrev: () => void;
  onStepNext: () => void;
  onStepReset: () => void;
  onToggleAutoPlay: () => void;
  onPracticeStrategy: () => void;

  themeId: ThemeId;
  onSelectTheme: (id: ThemeId) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBackToMenu: () => void;
}

const PIECE_GLYPH: Record<string, string> = {
  p: '♙',
  r: '♖',
  n: '♘',
  b: '♗',
  q: '♕',
  k: '♔',
};

export const TeachPanel: React.FC<TeachPanelProps> = ({
  tab,
  onChangeTab,
  pieceLessons,
  activeLessonId,
  onSelectLesson,
  challengeCompleted,
  onResetLesson,
  onNextLesson,
  strategies,
  activeStrategyId,
  onSelectStrategy,
  strategyStepIndex,
  isAutoPlaying,
  onStepPrev,
  onStepNext,
  onStepReset,
  onToggleAutoPlay,
  onPracticeStrategy,
  themeId,
  onSelectTheme,
  soundEnabled,
  onToggleSound,
  onBackToMenu,
}) => {
  const [themeOpen, setThemeOpen] = useState(false);

  const filteredLessons = pieceLessons.filter((l) => l.category === tab);
  const currentLesson =
    pieceLessons.find((l) => l.id === activeLessonId) ?? filteredLessons[0] ?? pieceLessons[0];
  const currentStrategy =
    strategies.find((s) => s.id === activeStrategyId) ?? strategies[0];
  const currentStep = currentStrategy.steps[strategyStepIndex] ?? currentStrategy.steps[0];
  const totalSteps = currentStrategy.steps.length;
  const progressPct = totalSteps > 1 ? (strategyStepIndex / (totalSteps - 1)) * 100 : 100;

  return (
    <div className="hud-layer">
      {/* Top Bar */}
      <div className="hud-topbar">
        <button className="soft-pill icon-btn" onClick={onBackToMenu}>
          <ArrowLeft size={16} />
          <span>Menu</span>
        </button>

        <div className="teach-tab-bar soft-pill">
          <button
            className={tab === 'pieces' ? 'active' : ''}
            onClick={() => onChangeTab('pieces')}
          >
            Pieces
          </button>
          <button
            className={tab === 'special' ? 'active' : ''}
            onClick={() => onChangeTab('special')}
          >
            Special Rules
          </button>
          <button
            className={tab === 'strategies' ? 'active' : ''}
            onClick={() => onChangeTab('strategies')}
          >
            Famous Strategies
          </button>
        </div>

        <div className="topbar-actions">
          <div className="theme-popover-wrap">
            <button
              className="soft-pill icon-btn"
              onClick={() => setThemeOpen((o) => !o)}
              title="Change Theme"
            >
              <Palette size={16} />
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
          <button className="soft-pill icon-btn" onClick={onToggleSound}>
            {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
        </div>
      </div>

      {/* Left Smooth Learning Sheet */}
      <aside className="teach-sidebar surface-card anim-in">
        {tab !== 'strategies' ? (
          <>
            <div className="teach-selector-grid">
              {filteredLessons.map((lesson) => (
                <button
                  key={lesson.id}
                  className={`teach-pill ${lesson.id === currentLesson.id ? 'active' : ''}`}
                  onClick={() => onSelectLesson(lesson.id)}
                >
                  {lesson.pieceSymbol && (
                    <span className="teach-glyph">{PIECE_GLYPH[lesson.pieceSymbol]}</span>
                  )}
                  <span>{lesson.title.replace(/^The\s+/i, '')}</span>
                </button>
              ))}
            </div>

            <div className="teach-body">
              <div className="teach-title-row">
                <div>
                  <h2>{currentLesson.title}</h2>
                  <span className="teach-subtitle">{currentLesson.subtitle}</span>
                </div>
                <span className="value-badge">{currentLesson.valueText}</span>
              </div>

              <p className="teach-summary">{currentLesson.summary}</p>

              <ul className="teach-rules">
                {currentLesson.rules.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>

              <div className="tip-box">
                <strong>Tip:</strong> {currentLesson.proTip}
              </div>

              <div className={`challenge-box ${challengeCompleted ? 'completed' : ''}`}>
                <div className="challenge-header">
                  {challengeCompleted ? (
                    <>
                      <CheckCircle2 size={18} className="success-icon" />
                      <strong>Nice move!</strong>
                    </>
                  ) : (
                    <strong>Try it on the board</strong>
                  )}
                </div>
                <p>
                  {challengeCompleted
                    ? currentLesson.challenge.successMessage
                    : currentLesson.challenge.instruction}
                </p>

                <div className="challenge-actions">
                  <button className="soft-btn" onClick={onResetLesson}>
                    <RotateCcw size={14} />
                    <span>Reset</span>
                  </button>
                  <button className="play-btn compact" onClick={onNextLesson}>
                    <span>Next Lesson</span>
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="strategy-list">
              {strategies.map((st) => (
                <button
                  key={st.id}
                  className={`strategy-item ${st.id === currentStrategy.id ? 'active' : ''}`}
                  onClick={() => onSelectStrategy(st.id)}
                >
                  <div className="strategy-item-top">
                    <strong>{st.title}</strong>
                    <span className={`tag-pill ${st.category}`}>{st.category}</span>
                  </div>
                  <span>{st.subtitle}</span>
                </button>
              ))}
            </div>

            <div className="teach-body">
              <div className="teach-title-row">
                <div>
                  <h2>{currentStrategy.title}</h2>
                  <span className="teach-subtitle">{currentStrategy.subtitle}</span>
                </div>
                <span className="value-badge">{currentStrategy.difficulty}</span>
              </div>

              <p className="teach-summary">{currentStrategy.summary}</p>

              <div className="step-card">
                <div className="step-progress-bar">
                  <div className="step-progress-fill" style={{ width: `${progressPct}%` }} />
                </div>

                <div className="step-meta">
                  <span className="step-counter">
                    Step {strategyStepIndex + 1} of {totalSteps}
                  </span>
                  {currentStep.san && <span className="san-badge">{currentStep.san}</span>}
                </div>
                <h3>{currentStep.title}</h3>
                <p>{currentStep.explanation}</p>

                <div className="stepper-controls">
                  <button
                    className="icon-square-btn"
                    onClick={onStepReset}
                    title="Restart strategy"
                  >
                    <RotateCcw size={15} />
                  </button>
                  <button
                    className="icon-square-btn"
                    onClick={onStepPrev}
                    disabled={strategyStepIndex === 0}
                    title="Previous step"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button className="play-step-btn" onClick={onToggleAutoPlay}>
                    {isAutoPlaying ? <Pause size={15} /> : <Play size={15} />}
                    <span>{isAutoPlaying ? 'Pause' : 'Auto-play'}</span>
                  </button>
                  <button
                    className="icon-square-btn"
                    onClick={onStepNext}
                    disabled={strategyStepIndex >= totalSteps - 1}
                    title="Next step"
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
              </div>

              <div className="tip-box">
                <strong>Takeaway:</strong> {currentStrategy.keyTakeaway}
              </div>

              <button className="play-btn compact" onClick={onPracticeStrategy}>
                <Swords size={16} />
                <span>Practice this vs 800 ELO AI</span>
              </button>
            </div>
          </>
        )}
      </aside>
    </div>
  );
};

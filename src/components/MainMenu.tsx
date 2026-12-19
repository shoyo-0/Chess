import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Check,
  Copy,
  Download,
  Globe,
  GraduationCap,
  Link2,
  Loader2,
  Play,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { Color } from 'chess.js';
import type {
  DifficultyId,
  GameConfig,
  OnlineConnectionStatus,
  OnlineSideChoice,
  ThemeId,
  TimeControlId,
} from '../types/chess';
import { DIFFICULTIES, THEME_LIST, TIME_CONTROLS } from '../themes/themeDefinitions';
import { buildInviteLink, normalizeRoomCode } from '../engine/OnlineRoom';

interface MainMenuProps {
  themeId: ThemeId;
  onSelectTheme: (id: ThemeId) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onStartGame: (config: GameConfig) => void;
  onOpenTeach: () => void;
  // Online P2P room props
  initialJoinCode: string;
  onlineStatus: OnlineConnectionStatus;
  onlineStatusText: string;
  hostedRoomCode: string;
  onCreateOnlineRoom: (side: OnlineSideChoice, timeControl: TimeControlId) => void;
  onJoinOnlineRoom: (code: string) => void;
  onCancelOnlineRoom: () => void;
  // PWA 1-click install
  canInstallApp: boolean;
  onInstallApp: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  themeId,
  onSelectTheme,
  soundEnabled,
  onToggleSound,
  onStartGame,
  onOpenTeach,
  initialJoinCode,
  onlineStatus,
  onlineStatusText,
  hostedRoomCode,
  onCreateOnlineRoom,
  onJoinOnlineRoom,
  onCancelOnlineRoom,
  canInstallApp,
  onInstallApp,
}) => {
  const [selectedMode, setSelectedMode] = useState<'pvp' | 'pvc' | 'online'>(
    initialJoinCode ? 'online' : 'pvp'
  );
  const [playerColor, setPlayerColor] = useState<Color>('w');
  const [onlineSide, setOnlineSide] = useState<OnlineSideChoice>('random');
  const [joinCode, setJoinCode] = useState<string>(initialJoinCode);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [difficulty, setDifficulty] = useState<DifficultyId>('elo800');
  const [timeControl, setTimeControl] = useState<TimeControlId>('unlimited');
  const [autoFlipPvP, setAutoFlipPvP] = useState<boolean>(true);

  useEffect(() => {
    if (initialJoinCode) {
      setSelectedMode('online');
      setJoinCode(initialJoinCode);
    }
  }, [initialJoinCode]);

  const activeDiffIndex = Math.max(
    0,
    DIFFICULTIES.findIndex((d) => d.id === difficulty)
  );
  const activeDiff = DIFFICULTIES[activeDiffIndex] ?? DIFFICULTIES[0];

  const isWaitingForFriend =
    onlineStatus === 'creating' || onlineStatus === 'waiting';
  const isJoiningRoom = onlineStatus === 'joining';

  const handleSwitchMode = (mode: 'pvp' | 'pvc' | 'online') => {
    if (selectedMode === 'online' && mode !== 'online' && isWaitingForFriend) {
      onCancelOnlineRoom();
    }
    setSelectedMode(mode);
  };

  const handleLaunchLocal = () => {
    if (selectedMode === 'online') return;
    onStartGame({
      mode: selectedMode,
      playerColor,
      difficulty,
      timeControl,
      autoFlipPvP,
    });
  };

  const handleCopy = async (kind: 'code' | 'link') => {
    if (!hostedRoomCode) return;
    const text = kind === 'code' ? hostedRoomCode : buildInviteLink(hostedRoomCode);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(kind);
      window.setTimeout(() => setCopiedType(null), 1800);
    } catch {
      // Fallback prompt if clipboard API blocked
      window.prompt(kind === 'code' ? 'Room Code:' : 'Invite Link:', text);
    }
  };

  return (
    <div className="menu-overlay">
      {/* Subtle Top Controls */}
      <div className="menu-topbar">
        <div className="brand-mark">
          <span className="brand-dot" />
          <span>crownfall</span>
        </div>

        <div className="topbar-actions">
          {canInstallApp && (
            <button
              className="soft-pill icon-btn install-pill-btn"
              onClick={onInstallApp}
              title="Install Crownfall as a standalone app"
            >
              <Download size={16} />
              <span>Install App</span>
            </button>
          )}
          <button
            className="soft-pill icon-btn"
            onClick={onToggleSound}
            title={soundEnabled ? 'Mute sound' : 'Enable sound'}
          >
            {soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
            <span>{soundEnabled ? 'Sound' : 'Muted'}</span>
          </button>
        </div>
      </div>

      {/* Smooth Left Sheet over Live 3D Board */}
      <div className="menu-layout">
        <div className="menu-sheet surface-card anim-in">
          <div className="menu-header">
            <h1>Crownfall</h1>
            <p>Pick a mode, choose your board, and play.</p>
          </div>

          {/* Fluid 3-Way Mode Switcher */}
          <div className="mode-switch three-col">
            <button
              className={`mode-switch-btn ${selectedMode === 'pvp' ? 'active' : ''}`}
              onClick={() => handleSwitchMode('pvp')}
            >
              <Users size={16} />
              <span>Local</span>
            </button>
            <button
              className={`mode-switch-btn ${selectedMode === 'pvc' ? 'active' : ''}`}
              onClick={() => handleSwitchMode('pvc')}
            >
              <Bot size={16} />
              <span>vs AI</span>
            </button>
            <button
              className={`mode-switch-btn ${selectedMode === 'online' ? 'active' : ''}`}
              onClick={() => handleSwitchMode('online')}
            >
              <Globe size={16} />
              <span>Online</span>
            </button>
          </div>

          {/* Mode Options */}
          <div className="menu-body">
            {selectedMode === 'online' ? (
              <div className="online-panel">
                {isWaitingForFriend ? (
                  <div className="room-waiting-card anim-in">
                    <div className="room-waiting-top">
                      <span className="waiting-badge">
                        <Loader2 size={14} className="spin" />
                        <span>
                          {onlineStatus === 'creating'
                            ? 'Creating room…'
                            : 'Waiting for friend to join…'}
                        </span>
                      </span>
                      <button
                        className="icon-tiny-btn"
                        onClick={onCancelOnlineRoom}
                        title="Cancel room"
                      >
                        <X size={15} />
                      </button>
                    </div>

                    {hostedRoomCode && (
                      <>
                        <div className="room-code-display">{hostedRoomCode}</div>
                        <p className="room-code-hint">
                          Share this code or send your friend the direct invite link.
                        </p>
                        <div className="room-copy-row">
                          <button
                            className="soft-btn"
                            onClick={() => handleCopy('code')}
                          >
                            {copiedType === 'code' ? <Check size={15} /> : <Copy size={15} />}
                            <span>{copiedType === 'code' ? 'Copied!' : 'Copy Code'}</span>
                          </button>
                          <button
                            className="play-btn compact"
                            onClick={() => handleCopy('link')}
                          >
                            {copiedType === 'link' ? <Check size={15} /> : <Link2 size={15} />}
                            <span>{copiedType === 'link' ? 'Link Copied!' : 'Copy Invite Link'}</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <>
                    {/* Join an existing friend's room */}
                    <div className="setting-block">
                      <span className="setting-label">Join friend&apos;s room</span>
                      <div className="join-row">
                        <input
                          type="text"
                          className="room-input"
                          placeholder="CODE"
                          maxLength={6}
                          value={joinCode}
                          onChange={(e) => setJoinCode(normalizeRoomCode(e.target.value))}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && joinCode.length >= 4 && !isJoiningRoom) {
                              onJoinOnlineRoom(joinCode);
                            }
                          }}
                        />
                        <button
                          className="play-btn compact join-submit-btn"
                          disabled={joinCode.length < 4 || isJoiningRoom}
                          onClick={() => onJoinOnlineRoom(joinCode)}
                        >
                          {isJoiningRoom ? (
                            <>
                              <Loader2 size={15} className="spin" />
                              <span>Joining…</span>
                            </>
                          ) : (
                            <span>Join Room</span>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="online-divider">
                      <span>or host a new match</span>
                    </div>

                    {/* Host side preference */}
                    <div className="setting-row">
                      <span className="setting-label">Your side</span>
                      <div className="soft-segment">
                        <button
                          className={onlineSide === 'w' ? 'active' : ''}
                          onClick={() => setOnlineSide('w')}
                        >
                          ♔ White
                        </button>
                        <button
                          className={onlineSide === 'random' ? 'active' : ''}
                          onClick={() => setOnlineSide('random')}
                        >
                          Random
                        </button>
                        <button
                          className={onlineSide === 'b' ? 'active' : ''}
                          onClick={() => setOnlineSide('b')}
                        >
                          ♚ Black
                        </button>
                      </div>
                    </div>

                    {/* Clock for hosted match */}
                    <div className="setting-block">
                      <span className="setting-label">Time control</span>
                      <div className="pill-row">
                        {TIME_CONTROLS.map((tc) => (
                          <button
                            key={tc.id}
                            className={`soft-chip ${timeControl === tc.id ? 'active' : ''}`}
                            onClick={() => setTimeControl(tc.id)}
                          >
                            {tc.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {onlineStatus === 'error' && onlineStatusText && (
                      <div className="online-error-box">{onlineStatusText}</div>
                    )}
                  </>
                )}
              </div>
            ) : selectedMode === 'pvc' ? (
              <>
                <div className="setting-row">
                  <span className="setting-label">Play as</span>
                  <div className="soft-segment">
                    <button
                      className={playerColor === 'w' ? 'active' : ''}
                      onClick={() => setPlayerColor('w')}
                    >
                      ♔ White
                    </button>
                    <button
                      className={playerColor === 'b' ? 'active' : ''}
                      onClick={() => setPlayerColor('b')}
                    >
                      ♚ Black
                    </button>
                  </div>
                </div>

                {/* 5-Tier ELO Selector Track (400 -> 2000) */}
                <div className="setting-block">
                  <div className="elo-header">
                    <span className="setting-label">AI Strength</span>
                    <span className="elo-readout">
                      {activeDiff.label} · <strong>{activeDiff.elo} ELO</strong>
                    </span>
                  </div>

                  <div className="elo-track-wrap">
                    <div className="elo-track-line">
                      <div
                        className="elo-track-fill"
                        style={{
                          width: `${(activeDiffIndex / (DIFFICULTIES.length - 1)) * 100}%`,
                        }}
                      />
                    </div>
                    <div className="elo-stops">
                      {DIFFICULTIES.map((d, idx) => (
                        <button
                          key={d.id}
                          className={`elo-stop ${d.id === difficulty ? 'active' : ''} ${
                            idx <= activeDiffIndex ? 'passed' : ''
                          }`}
                          onClick={() => setDifficulty(d.id)}
                        >
                          <span className="elo-node" />
                          <span className="elo-num">{d.eloLabel}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <p className="elo-desc">{activeDiff.description}</p>
                </div>

                <div className="setting-block">
                  <span className="setting-label">Time control</span>
                  <div className="pill-row">
                    {TIME_CONTROLS.map((tc) => (
                      <button
                        key={tc.id}
                        className={`soft-chip ${timeControl === tc.id ? 'active' : ''}`}
                        onClick={() => setTimeControl(tc.id)}
                      >
                        {tc.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="setting-row">
                  <div>
                    <span className="setting-label">Auto-flip camera</span>
                    <p className="setting-hint">Rotates the board after every turn</p>
                  </div>
                  <button
                    className={`smooth-toggle ${autoFlipPvP ? 'on' : ''}`}
                    onClick={() => setAutoFlipPvP((v) => !v)}
                    aria-pressed={autoFlipPvP}
                  >
                    <span className="smooth-knob" />
                  </button>
                </div>

                <div className="setting-block">
                  <span className="setting-label">Time control</span>
                  <div className="pill-row">
                    {TIME_CONTROLS.map((tc) => (
                      <button
                        key={tc.id}
                        className={`soft-chip ${timeControl === tc.id ? 'active' : ''}`}
                        onClick={() => setTimeControl(tc.id)}
                      >
                        {tc.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* Tactile Board Themes */}
            <div className="setting-block">
              <div className="elo-header">
                <span className="setting-label">Board theme</span>
                <span className="theme-active-label">
                  {THEME_LIST.find((t) => t.id === themeId)?.name}
                </span>
              </div>
              <div className="swatch-row">
                {THEME_LIST.map((t) => (
                  <button
                    key={t.id}
                    className={`swatch-btn ${themeId === t.id ? 'active' : ''}`}
                    onClick={() => onSelectTheme(t.id)}
                    title={t.name}
                  >
                    <span className="swatch-disc">
                      <span style={{ background: t.previewColors[0] }} />
                      <span style={{ background: t.previewColors[1] }} />
                    </span>
                    <span className="swatch-title">{t.name.split(' ')[0]}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Primary Play CTA + Dedicated Teach Me Entry */}
          <div className="menu-footer">
            {selectedMode === 'online' ? (
              !isWaitingForFriend && (
                <button
                  className="play-btn"
                  disabled={isJoiningRoom}
                  onClick={() => onCreateOnlineRoom(onlineSide, timeControl)}
                >
                  <Globe size={18} />
                  <span>Create Room &amp; Get Code</span>
                </button>
              )
            ) : (
              <button className="play-btn" onClick={handleLaunchLocal}>
                <Play size={18} fill="currentColor" />
                <span>
                  {selectedMode === 'pvp'
                    ? 'Start Pass & Play'
                    : `Play vs ${activeDiff.elo} ELO`}
                </span>
              </button>
            )}

            <button className="teach-banner-btn" onClick={onOpenTeach}>
              <div className="teach-banner-left">
                <span className="teach-icon-wrap">
                  <GraduationCap size={18} />
                </span>
                <div>
                  <strong>Teach Me</strong>
                  <span>Learn piece moves &amp; famous strategies</span>
                </div>
              </div>
              <ArrowRight size={17} className="teach-arrow" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

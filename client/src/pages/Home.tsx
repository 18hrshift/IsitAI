import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import type { GameMode } from '@shared/types';
import Icon from '../lib/icons';

const FAKE_BOARD = [
  { rank: 1, name: 'pixeldoubt',   score: 18420, acc: 94 },
  { rank: 2, name: 'lattice_wren', score: 16980, acc: 91 },
  { rank: 3, name: 'okfren',       score: 15440, acc: 89 },
  { rank: 4, name: 'mothlight',    score: 14210, acc: 88 },
  { rank: 5, name: 'no.signal',    score: 13770, acc: 87 },
  { rank: 6, name: 'sourgrape',    score: 12990, acc: 86 },
];

type ModeId = GameMode | 'endless';

const MODES: Array<{ id: ModeId; num: string; name: string; desc: string; meta: string }> = [
  { id: 'single-guess',       num: '01', name: 'Single Guess', desc: 'One photo. Real or AI? Trust your gut.',                          meta: '10 rounds' },
  { id: 'side-by-side',       num: '02', name: 'Same Scene',   desc: 'Two versions of the same photo — one real, one AI. Pick it.',     meta: '10 rounds' },
  { id: 'side-by-side-mixed', num: '03', name: 'Mixed Pair',   desc: 'Two unrelated photos — one is real, one is AI. Which is which?',  meta: '10 rounds'  },
  { id: 'grid-hunt',          num: '04', name: 'Grid Hunt',    desc: 'Spot every AI photo in a grid. Miss nothing.',                    meta: '5 rounds'  },
  { id: 'grid-puzzle',        num: '05', name: 'AI Puzzle',    desc: 'Flag every AI image using row and column count hints.',           meta: 'Endless'  },
  { id: 'minesweeper',        num: '06', name: 'Minesweeper',  desc: 'Click real photos to clear the board. Avoid AI mines.',           meta: 'Endless'  },
  { id: 'endless',            num: '07', name: 'Endless',      desc: 'One image at a time, forever. No rounds — just score.',          meta: '∞'  },
];

const DIFFS: Array<{ id: string; name: string; bars: number; desc: string }> = [
  { id: 'random', name: 'Random', bars: 5, desc: 'Anything goes' },
  { id: 'easy',   name: 'Easy',   bars: 2, desc: 'Mostly obvious' },
  { id: 'medium', name: 'Medium', bars: 3, desc: 'Subtle cues' },
  { id: 'hard',   name: 'Hard',   bars: 4, desc: 'Near-perfect fakes' },
];

const BOARD_SIZE_OPTIONS: Array<{ id: string; name: string; desc: string; grid: string }> = [
  { id: 'small',  name: 'Small',  desc: '4×4 grid',  grid: '4×4'  },
  { id: 'medium', name: 'Medium', desc: '5×5 grid',  grid: '5×5'  },
  { id: 'large',  name: 'Large',  desc: '6×6 grid',  grid: '6×6'  },
];

function ModeIcon({ id }: { id: ModeId }) {
  if (id === 'single-guess' || id === 'endless') return <Icon name="eye" size={20} />;
  if (id === 'side-by-side' || id === 'side-by-side-mixed') return <Icon name="single" size={20} />;
  return <Icon name="grid" size={20} />;
}

const BOARD_SIZE_MODES: ModeId[] = ['grid-puzzle', 'minesweeper'];

export default function Home() {
  const navigate = useNavigate();

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try { return (localStorage.getItem('isitai-theme') as 'dark' | 'light') || 'dark'; } catch { return 'dark'; }
  });
  const [mode, setMode] = useState<ModeId>('side-by-side');
  const [diff, setDiff] = useState('random');
  const [boardSize, setBoardSize] = useState('medium');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('isitai-theme', theme); } catch { /* ignore */ }
  }, [theme]);

  const selMode = MODES.find(m => m.id === mode)!;
  const selDiff = DIFFS.find(d => d.id === diff)!;
  const showBoardSize = BOARD_SIZE_MODES.includes(mode);

  const handlePlay = () => {
    if (mode === 'grid-puzzle') {
      const params = new URLSearchParams();
      if (diff !== 'random') params.set('diff', diff);
      params.set('size', boardSize);
      navigate(`/puzzle?${params}`);
    } else if (mode === 'minesweeper') {
      const params = new URLSearchParams();
      if (diff !== 'random') params.set('diff', diff);
      params.set('size', boardSize);
      navigate(`/minesweeper?${params}`);
    } else if (mode === 'endless') {
      const params = new URLSearchParams({ endless: 'true' });
      if (diff !== 'random') params.set('diff', diff);
      navigate(`/game/single-guess?${params}`);
    } else {
      navigate(`/game/${mode}${diff !== 'random' ? `?diff=${diff}` : ''}`);
    }
  };

  return (
    <div className="lobby-app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-sep" />
          <a href="/" className="brand-name">SpotSlop</a>
          <span className="brand-meta">v1.0 · beta</span>
        </div>
        <div className="topbar-right">
          <a href="/admin" className="ghost">Admin</a>
          <button className="icon-btn" title="Toggle theme" onClick={() => setTheme(t => t === 'dark' ? 'light' : 'dark')}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={16} />
          </button>
        </div>
      </header>

      <div className="shell">
        <section className="hero">
          <div>
            <div className="eyebrow">Real · or · rendered</div>
            <h1 className="hero-title">Spot the <strong>Slop</strong>.</h1>
            <p className="hero-body">
              Every round shows you something cooked up by a model. Your only job: catch it.
              Play solo, compare pairs, or hunt a grid of suspects. Points scale with difficulty; streaks compound.
            </p>
          </div>
          <div className="hero-side">
            <div className="eyebrow" style={{ marginBottom: 14 }}>Leaderboard</div>
            <div className="mini-board">
              {FAKE_BOARD.map(r => (
                <div key={r.rank} className={`mini-row${r.rank === 1 ? ' gold' : r.rank === 2 ? ' silver' : r.rank === 3 ? ' bronze' : ''}`}>
                  <span className="mini-rank">{String(r.rank).padStart(2, '0')}</span>
                  <span className="mini-avatar">{r.name.slice(0, 2).toUpperCase()}</span>
                  <span className="mini-name">{r.name}</span>
                  <span className="mini-score">{r.score.toLocaleString()}</span>
                </div>
              ))}
            </div>
            <div className="mini-footer">
              <span className="mini-footer-label">Global rankings — coming soon</span>
            </div>
          </div>
        </section>

        <section className="setup">
          <div>
            <div className="section-head">
              <span className="section-label">Difficulty</span>
              <span className="section-hint">{selDiff.desc}</span>
            </div>
            <div className="diff">
              {DIFFS.map(d => (
                <button key={d.id} className={`diff-btn${diff === d.id ? ' active' : ''}`} onClick={() => setDiff(d.id)}>
                  <span className="diff-bars">
                    {[1, 2, 3, 4, 5].map(i => (
                      <span key={i} className="diff-bar" style={{ height: `${i * 2 + 2}px`, opacity: i <= d.bars ? 1 : 0.25 }} />
                    ))}
                  </span>
                  <span>{d.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="section-head">
              <span className="section-label">Choose a game mode</span>
              <span className="section-hint">{selMode.meta}</span>
            </div>
            <div className="modes">
              {MODES.map(m => (
                <button key={m.id} className={`mode${mode === m.id ? ' active' : ''}`} onClick={() => setMode(m.id)}>
                  <span className="mode-glyph"><ModeIcon id={m.id} /></span>
                  <span className="mode-num">{m.num}</span>
                  <p className="mode-name">{m.name}</p>
                  <p className="mode-desc">{m.desc}</p>
                  <span className="mode-foot">
                    <span>{m.meta}</span>
                    <strong>{mode === m.id ? 'Selected' : 'Pick'}</strong>
                  </span>
                </button>
              ))}
            </div>
          </div>

          {showBoardSize && (
            <div>
              <div className="section-head">
                <span className="section-label">Board size</span>
                <span className="section-hint">{BOARD_SIZE_OPTIONS.find(b => b.id === boardSize)?.desc}</span>
              </div>
              <div className="bsize">
                {BOARD_SIZE_OPTIONS.map(b => (
                  <button
                    key={b.id}
                    className={`bsize-btn${boardSize === b.id ? ' active' : ''}`}
                    onClick={() => setBoardSize(b.id)}
                  >
                    <span className="bsize-grid">{b.grid}</span>
                    <span className="bsize-name">{b.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="play-row">
            <div className="play-summary">
              <strong>{selMode.name}</strong>
              <span className="play-dot">·</span>
              <strong>{selDiff.name}</strong>
              {showBoardSize && (
                <>
                  <span className="play-dot">·</span>
                  <strong>{BOARD_SIZE_OPTIONS.find(b => b.id === boardSize)?.name}</strong>
                </>
              )}
            </div>
            <button className="btn-primary" onClick={handlePlay}>
              Start playing <Icon name="arrow" size={16} />
            </button>
          </div>
        </section>
      </div>

      <style>{styles}</style>
    </div>
  );
}

const styles = `
  .lobby-app { min-height: 100vh; display: flex; flex-direction: column; }

  /* ── Topbar ── */
  .topbar {
    display: flex; align-items: center; justify-content: space-between;
    padding: 20px 32px; border-bottom: 1px solid var(--line);
    position: sticky; top: 0; z-index: 20;
    background: color-mix(in oklch, var(--bg) 86%, transparent);
    backdrop-filter: blur(14px);
  }
  .brand { display: flex; align-items: baseline; gap: 12px; }
  .brand-name { font-family: var(--display); font-size: 24px; font-weight: 700; letter-spacing: -0.03em; font-style: normal; color: var(--ink); text-decoration: none; }
  .brand-name:hover { color: var(--accent); }
  .brand-sep { width: 4px; height: 4px; border-radius: 99px; background: var(--accent); display: inline-block; transform: translateY(-4px); }
  .brand-meta { font-family: var(--mono); font-size: 10px; letter-spacing: 0.16em; text-transform: uppercase; color: var(--ink-3); }
  .topbar-right { display: flex; align-items: center; gap: 10px; }
  .ghost {
    font-size: 13px; color: var(--ink-2); padding: 8px 14px; border-radius: 99px;
    border: 1px solid var(--line); display: inline-flex; align-items: center; gap: 8px;
    transition: all 160ms ease; text-decoration: none;
  }
  .ghost:hover { color: var(--ink); border-color: var(--line-strong); }
  .icon-btn {
    width: 38px; height: 38px; border-radius: 99px; border: 1px solid var(--line);
    color: var(--ink-2); display: inline-flex; align-items: center; justify-content: center;
    transition: all 160ms ease;
  }
  .icon-btn:hover { color: var(--ink); border-color: var(--line-strong); }
  .btn-primary {
    background: var(--accent); color: var(--on-accent); padding: 14px 26px; border-radius: 99px;
    font-size: 15px; font-weight: 600; letter-spacing: -0.005em;
    display: inline-flex; align-items: center; gap: 10px;
    transition: filter 160ms ease, transform 100ms ease;
  }
  .btn-primary:hover { filter: brightness(1.08); }
  .btn-primary:active { transform: translateY(1px); }
  .btn-primary:disabled { background: var(--panel-2); color: var(--ink-3); cursor: not-allowed; }

  /* ── Shell ── */
  .shell { flex: 1; max-width: 1280px; width: 100%; margin: 0 auto; padding: 56px 40px 72px; display: flex; flex-direction: column; gap: 48px; }

  /* ── Hero ── */
  .hero { display: grid; grid-template-columns: 1.35fr 1fr; gap: 56px; align-items: end; }
  .eyebrow {
    font-family: var(--mono); font-size: 11px; letter-spacing: 0.22em;
    text-transform: uppercase; color: var(--ink-3);
    display: inline-flex; align-items: center; gap: 10px;
  }
  .eyebrow::before { content: ""; width: 24px; height: 1px; background: currentColor; }
  .hero-title {
    font-family: var(--display); font-weight: 300;
    font-size: clamp(64px, 10vw, 132px); line-height: 0.9; letter-spacing: -0.035em;
    margin: 16px 0 0; font-variation-settings: "opsz" 144, "SOFT" 50;
  }
  .hero-title strong { font-style: normal; font-weight: 900; color: var(--accent); letter-spacing: -0.045em; font-variation-settings: "opsz" 144; }
  .hero-body { max-width: 42ch; font-size: 17px; line-height: 1.55; color: var(--ink-2); margin: 28px 0 0; }
  .hero-side { padding-left: 28px; border-left: 1px solid var(--line); }

  /* ── Mini leaderboard ── */
  .mini-board { display: flex; flex-direction: column; margin-top: 14px; }
  .mini-row {
    display: grid; grid-template-columns: 28px 26px 1fr auto;
    gap: 12px; align-items: center; padding: 11px 0; border-top: 1px solid var(--line);
  }
  .mini-row:first-of-type { border-top: 0; }
  .mini-rank { font-family: var(--display); font-size: 22px; font-weight: 400; color: var(--ink-3); font-variant-numeric: tabular-nums; }
  .mini-row.gold .mini-rank { color: oklch(0.82 0.14 85); }
  .mini-row.silver .mini-rank { color: oklch(0.78 0.02 280); }
  .mini-row.bronze .mini-rank { color: oklch(0.68 0.12 55); }
  .mini-avatar {
    width: 26px; height: 26px; border-radius: 99px; background: var(--accent-soft); color: var(--accent);
    display: inline-flex; align-items: center; justify-content: center;
    font-family: var(--mono); font-size: 10px; font-weight: 600;
  }
  .mini-name { font-size: 14px; font-weight: 500; }
  .mini-score { font-family: var(--mono); font-size: 13px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .mini-footer { margin-top: 12px; }
  .mini-footer-label { font-family: var(--mono); font-size: 11px; color: var(--ink-3); }

  /* ── Setup ── */
  .setup { display: flex; flex-direction: column; gap: 36px; }
  .section-head {
    display: flex; justify-content: space-between; align-items: baseline;
    margin-bottom: 14px; padding-bottom: 10px; border-bottom: 1px solid var(--line);
  }
  .section-label { font-family: var(--display); font-style: italic; font-size: 22px; font-weight: 400; letter-spacing: -0.015em; }
  .section-hint { font-family: var(--mono); font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; color: var(--ink-3); }

  /* ── Mode tiles ── */
  .modes { display: grid; grid-template-columns: repeat(7, 1fr); gap: 14px; }
  .mode {
    position: relative; background: var(--panel); border: 1px solid var(--line);
    border-radius: var(--radius-xl); padding: 24px 22px 22px; text-align: left; color: var(--ink);
    display: flex; flex-direction: column; gap: 12px; min-height: 188px;
    transition: all 180ms ease; cursor: pointer; overflow: hidden;
  }
  .mode::after {
    content: ""; position: absolute; inset: auto 0 0 0; height: 2px;
    background: var(--accent); transform: scaleX(0); transform-origin: left;
    transition: transform 260ms cubic-bezier(.2,.8,.3,1);
  }
  .mode:hover { border-color: var(--line-strong); transform: translateY(-2px); }
  .mode.active { border-color: var(--accent); background: color-mix(in oklch, var(--accent-soft) 55%, var(--panel)); }
  .mode.active::after { transform: scaleX(1); }
  .mode-num { font-family: var(--display); font-size: 40px; font-weight: 300; letter-spacing: -0.02em; line-height: 1; color: var(--ink-3); font-variation-settings: "opsz" 144; }
  .mode.active .mode-num { color: var(--accent); }
  .mode-name { font-size: 18px; font-weight: 600; letter-spacing: -0.01em; margin: 0; }
  .mode-desc { font-size: 13.5px; color: var(--ink-3); line-height: 1.45; margin: 0; flex: 1; }
  .mode-foot {
    font-family: var(--mono); font-size: 10px; letter-spacing: 0.14em; text-transform: uppercase;
    color: var(--ink-3); display: inline-flex; align-items: center; justify-content: space-between;
  }
  .mode.active .mode-foot strong { color: var(--accent); }
  .mode-glyph { position: absolute; top: 22px; right: 20px; color: var(--ink-3); opacity: 0.55; }
  .mode.active .mode-glyph { color: var(--accent); opacity: 1; }

  /* ── Difficulty ── */
  .diff { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; padding: 5px; background: var(--panel); border: 1px solid var(--line); border-radius: 14px; }
  .diff-btn {
    padding: 12px 6px 10px; border-radius: 9px; color: var(--ink-2); font-size: 13px; font-weight: 500;
    display: flex; flex-direction: column; align-items: center; gap: 6px; transition: all 140ms ease;
  }
  .diff-btn:hover { color: var(--ink); background: var(--panel-2); }
  .diff-btn.active { background: var(--accent); color: var(--on-accent); font-weight: 600; }
  .diff-bars { display: inline-flex; gap: 2px; align-items: flex-end; height: 12px; }
  .diff-bar { width: 3px; background: currentColor; opacity: 0.3; border-radius: 1px; }
  .diff-btn.active .diff-bar { opacity: 1; }

  /* ── Board size ── */
  .bsize { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .bsize-btn {
    padding: 18px 16px; border-radius: var(--radius-xl); border: 1px solid var(--line);
    background: var(--panel); color: var(--ink-2);
    display: flex; flex-direction: column; align-items: center; gap: 8px;
    transition: all 160ms ease; cursor: pointer;
  }
  .bsize-btn:hover { border-color: var(--line-strong); color: var(--ink); transform: translateY(-1px); }
  .bsize-btn.active { border-color: var(--accent); background: color-mix(in oklch, var(--accent-soft) 55%, var(--panel)); color: var(--ink); }
  .bsize-grid { font-family: var(--mono); font-size: 18px; font-weight: 700; letter-spacing: -0.02em; }
  .bsize-btn.active .bsize-grid { color: var(--accent); }
  .bsize-name { font-size: 12px; font-weight: 500; letter-spacing: 0.04em; }

  /* ── Play row ── */
  .play-row { display: flex; justify-content: space-between; align-items: center; padding-top: 12px; }
  .play-summary { font-family: var(--mono); font-size: 12px; letter-spacing: 0.06em; color: var(--ink-3); text-transform: uppercase; }
  .play-summary strong { color: var(--ink); font-weight: 600; }
  .play-dot { margin: 0 10px; opacity: 0.4; }

  /* ── Responsive ── */
  @media (max-width: 1100px) {
    .modes { grid-template-columns: repeat(4, 1fr); }
  }
  @media (max-width: 900px) {
    .hero { grid-template-columns: 1fr; gap: 36px; }
    .hero-side { padding-left: 0; border-left: 0; }
    .modes { grid-template-columns: repeat(3, 1fr); }
    .shell { padding: 32px 20px; gap: 32px; }
  }
  @media (max-width: 720px) {
    .diff { grid-template-columns: repeat(2, 1fr); }
    .play-row { flex-direction: column; gap: 16px; align-items: stretch; }
    .btn-primary { justify-content: center; }
    .topbar { padding: 16px 20px; }
    .modes { grid-template-columns: repeat(2, 1fr); }
  }
`;

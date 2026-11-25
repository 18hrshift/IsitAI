import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { GameMode } from '@shared/types';
import Icon from '../lib/icons';
import DailyEntry from '../components/DailyEntry';
import SiteHeader from '../components/SiteHeader';
import PhotoExample from '../components/PhotoExample';
import type { SubjectAvailability } from '@shared/subjects';
import type { Difficulty } from '@shared/types';
import { BOARD_SIZES } from '../lib/constants';

type ModeId = GameMode | 'endless';

const MODES: Array<{ id: ModeId; num: string; name: string; desc: string; meta: string }> = [
  {
    id: 'single-guess',
    num: '01',
    name: 'Single Guess',
    desc: 'One photo. Real or AI? Trust your gut.',
    meta: '10 rounds',
  },
  {
    id: 'side-by-side',
    num: '02',
    name: 'Same Scene',
    desc: 'Two versions of the same photo — one real, one AI. Pick it.',
    meta: '10 rounds',
  },
  {
    id: 'side-by-side-mixed',
    num: '03',
    name: 'Mixed Pair',
    desc: 'Two unrelated photos — one is real, one is AI. Which is which?',
    meta: '10 rounds',
  },
  {
    id: 'grid-hunt',
    num: '04',
    name: 'Grid Hunt',
    desc: 'Spot every AI photo in a grid. Miss nothing.',
    meta: '10 rounds',
  },
  {
    id: 'grid-puzzle',
    num: '05',
    name: 'AI Puzzle',
    desc: 'Flag every AI image using row and column count hints.',
    meta: 'Endless',
  },
  {
    id: 'minesweeper',
    num: '06',
    name: 'Minesweeper',
    desc: 'Inspect photos, clear the real ones, and avoid AI mines.',
    meta: 'Endless',
  },
  {
    id: 'endless',
    num: '07',
    name: 'Endless',
    desc: 'One image at a time. Keep playing until you choose Finish.',
    meta: '∞',
  },
];

const DIFFS: Array<{ id: string; name: string; bars: number; desc: string }> = [
  { id: 'random', name: 'Random', bars: 5, desc: 'Anything goes' },
  { id: 'easy', name: 'Easy', bars: 2, desc: 'Mostly obvious' },
  { id: 'medium', name: 'Medium', bars: 3, desc: 'Subtle cues' },
  { id: 'hard', name: 'Hard', bars: 4, desc: 'Near-perfect fakes' },
];

const BOARD_SIZE_OPTIONS: Array<{ id: string; name: string; desc: string; grid: string }> = [
  { id: 'small', name: 'Small', desc: '4×4 grid', grid: '4×4' },
  { id: 'medium', name: 'Medium', desc: '5×5 grid', grid: '5×5' },
  { id: 'large', name: 'Large', desc: '6×6 grid', grid: '6×6' },
];

function ModeIcon({ id }: { id: ModeId }) {
  if (id === 'single-guess' || id === 'endless') return <Icon name="eye" size={20} />;
  if (id === 'side-by-side' || id === 'side-by-side-mixed') return <Icon name="single" size={20} />;
  return <Icon name="grid" size={20} />;
}

const BOARD_SIZE_MODES: ModeId[] = ['grid-puzzle', 'minesweeper'];

export default function Home() {
  const navigate = useNavigate();

  const [mode, setMode] = useState<ModeId>('single-guess');
  const [diff, setDiff] = useState('easy');
  const [customizing, setCustomizing] = useState(false);
  const [boardSize, setBoardSize] = useState('small');
  const [category, setCategory] = useState('');
  const [subjects, setSubjects] = useState<SubjectAvailability[] | null>(null);
  const [subjectError, setSubjectError] = useState(false);
  const [subjectRetry, setSubjectRetry] = useState(0);
  useEffect(() => {
    if (!customizing) return;
    let active = true;
    setSubjectError(false);
    fetch('/api/images/subjects', { signal: AbortSignal.timeout(10000) })
      .then(async (response) => {
        if (!response.ok) throw new Error('Subject counts unavailable');
        const data = (await response.json()) as SubjectAvailability[];
        if (active) setSubjects(data);
      })
      .catch(() => {
        if (active) {
          setSubjectError(true);
          setSubjects(null);
        }
      });
    return () => {
      active = false;
    };
  }, [customizing, subjectRetry]);
  const setup = useRef<HTMLElement>(null);
  useEffect(() => {
    if (customizing) setup.current?.focus();
  }, [customizing]);

  const selMode = MODES.find((m) => m.id === mode)!;
  const selDiff = DIFFS.find((d) => d.id === diff)!;
  const showBoardSize = BOARD_SIZE_MODES.includes(mode);
  const needed = showBoardSize
    ? BOARD_SIZES[boardSize] ** 2
    : mode === 'grid-hunt'
      ? 6
      : mode === 'side-by-side-mixed'
        ? 2
        : 1;
  const subject = subjects?.find((item) => item.category === category);
  const subjectUnavailable = Boolean(category && (!subject || subject.sources < needed));

  const handlePlay = () => {
    if (subjectUnavailable) return;
    const params = new URLSearchParams();
    if (diff !== 'random') params.set('diff', diff);
    if (category) params.set('category', category);
    if (showBoardSize) params.set('size', boardSize);
    if (mode === 'endless') params.set('endless', 'true');
    const route =
      mode === 'grid-puzzle'
        ? '/puzzle'
        : mode === 'minesweeper'
          ? '/minesweeper'
          : `/game/${mode === 'endless' ? 'single-guess' : mode}`;
    navigate(`${route}${params.size ? `?${params}` : ''}`);
  };

  return (
    <div className="lobby-app">
      <SiteHeader />

      <main className="shell">
        <Link className="header-link" to="/history">
          Your practice history
        </Link>
        {' · '}
        <Link className="header-link" to="/challenge/new">
          Challenge a friend
        </Link>
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow">THE DAILY PHOTO GAME</div>
            <h1 className="hero-title">
              REAL
              <br />
              OR AI?
            </h1>
            <p className="hero-body">
              Take a look. Make your guess. See the original and the AI version after each answer.
            </p>
            <DailyEntry />
            <button
              className="customize-btn"
              aria-expanded={customizing}
              aria-controls="game-setup"
              onClick={() => setCustomizing((v) => !v)}
            >
              {customizing ? 'Hide practice games' : 'Practice & other games'}{' '}
              <Icon name="arrow" size={16} />
            </button>
          </div>
          <PhotoExample />
        </section>
        <section className="how-to" id="how-to-play" aria-labelledby="how-title">
          <div className="how-intro">
            <span className="eyebrow">THE RULES</span>
            <h2 id="how-title">How to play</h2>
          </div>
          <div className="how-step">
            <span>01</span>
            <div>
              <h3>Inspect the photo</h3>
              <p>Tap or click a photo to zoom in.</p>
            </div>
          </div>
          <div className="how-step">
            <span>02</span>
            <div>
              <h3>Choose real or AI</h3>
              <p>Your first answer counts. Take your time.</p>
            </div>
          </div>
          <div className="how-step">
            <span>03</span>
            <div>
              <h3>Compare the images</h3>
              <p>See both versions, then move to the next photo.</p>
            </div>
          </div>
        </section>

        {customizing && (
          <section
            className="setup"
            id="game-setup"
            ref={setup}
            tabIndex={-1}
            aria-label="Practice game options"
          >
            <div>
              <div className="section-head">
                <span className="section-label">Difficulty</span>
                <span className="section-hint">{selDiff.desc}</span>
              </div>
              <div className="diff">
                {DIFFS.map((d) => (
                  <button
                    key={d.id}
                    aria-pressed={diff === d.id}
                    className={`diff-btn${diff === d.id ? ' active' : ''}`}
                    onClick={() => setDiff(d.id)}
                  >
                    <span className="diff-bars">
                      {[1, 2, 3, 4, 5].map((i) => (
                        <span
                          key={i}
                          className="diff-bar"
                          style={{ height: `${i * 2 + 2}px`, opacity: i <= d.bars ? 1 : 0.25 }}
                        />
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
                {MODES.map((m) => (
                  <button
                    key={m.id}
                    aria-pressed={mode === m.id}
                    className={`mode${mode === m.id ? ' active' : ''}`}
                    onClick={() => setMode(m.id)}
                  >
                    <span className="mode-glyph">
                      <ModeIcon id={m.id} />
                    </span>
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
                  <span className="section-hint">
                    {BOARD_SIZE_OPTIONS.find((b) => b.id === boardSize)?.desc}
                  </span>
                </div>
                <div className="bsize">
                  {BOARD_SIZE_OPTIONS.map((b) => (
                    <button
                      aria-pressed={boardSize === b.id}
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
              <div style={{ flexBasis: '100%' }}>
                <label htmlFor="practice-subject">Practice subject</label>{' '}
                <select
                  id="practice-subject"
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  style={{
                    maxWidth: '100%',
                    padding: 10,
                    background: 'var(--panel)',
                    color: 'var(--ink)',
                    border: '1px solid var(--line)',
                  }}
                >
                  <option value="">All subjects</option>
                  {(subjects ?? []).map((item) => (
                    <option
                      key={item.category}
                      value={item.category}
                      disabled={item.sources < needed}
                    >
                      {item.category} — {item.sources} source photos
                      {item.sources < needed ? ` (needs ${needed})` : ''}
                    </option>
                  ))}
                </select>
                {subjectError ? (
                  <p role="status">
                    Subject counts couldn’t load. All-subject practice is still available.{' '}
                    <button className="game-action" onClick={() => setSubjectRetry((n) => n + 1)}>
                      Retry subject counts
                    </button>
                    {category && (
                      <button className="game-action" onClick={() => setCategory('')}>
                        Use all subjects
                      </button>
                    )}
                  </p>
                ) : !subjects ? (
                  <p role="status">Loading subject availability…</p>
                ) : (
                  <p>
                    Counts include available, eligible source photos; generated variants of the same
                    original count once.
                  </p>
                )}
                {subject && (
                  <p role="status">
                    {subject.sources} source photos in {category}.{' '}
                    {subjectUnavailable
                      ? `This mode needs ${needed}; choose a smaller board or another subject.`
                      : diff !== 'random' && subject.difficulties[diff as Difficulty] < needed
                        ? `Not enough ${diff} photos for this board; other difficulty levels within ${category} will be used.`
                        : ''}{' '}
                    {subject.sources < 10
                      ? 'Small collection: photos may repeat across rounds.'
                      : ''}
                  </p>
                )}
              </div>
              <div className="play-summary">
                <strong>{selMode.name}</strong>
                <span className="play-dot">·</span>
                <strong>{selDiff.name}</strong>
                {category && (
                  <>
                    <span className="play-dot">·</span>
                    <strong>{category}</strong>
                  </>
                )}
                {showBoardSize && (
                  <>
                    <span className="play-dot">·</span>
                    <strong>{BOARD_SIZE_OPTIONS.find((b) => b.id === boardSize)?.name}</strong>
                  </>
                )}
              </div>
              <button className="btn-primary" onClick={handlePlay} disabled={subjectUnavailable}>
                Start playing <Icon name="arrow" size={16} />
              </button>
            </div>
          </section>
        )}
      </main>

      <footer className="site-footer">
        <strong>SpotSlop</strong>
        <span>A new daily challenge at midnight UTC.</span>
        <span>Beta</span>
      </footer>
    </div>
  );
}

import React, { useCallback, useEffect, useRef, useState } from 'react';
import ContentReview from '../components/ContentReview';
import type {
  AdminStatus,
  AdminBrowseResponse,
  BrowsePair,
  Difficulty,
  ImageCategory,
} from '@shared/types';

const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];
const CATEGORIES: ImageCategory[] = [
  'landscape',
  'portrait',
  'architecture',
  'nature',
  'food',
  'animals',
  'urban',
  'sports',
  'travel',
  'street',
  'weather',
  'underwater',
  'aerial',
  'night',
  'fashion',
  'macro',
];

const DIFF_COLOR: Record<Difficulty, string> = {
  easy: 'var(--color-success)',
  medium: 'var(--color-warning)',
  hard: 'var(--color-danger)',
};

const API = '/api/admin';
let adminToken = '';

async function apiFetch<T>(url: string, opts?: RequestInit): Promise<T> {
  const headers = new Headers(opts?.headers);
  headers.set('Authorization', `Bearer ${adminToken}`);
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000), ...opts, headers });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------

export default function Admin() {
  const [token, setToken] = useState('');
  const [authenticated, setAuthenticated] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(
    () => () => {
      adminToken = '';
    },
    [],
  );
  if (authenticated)
    return (
      <>
        <button
          className="game-action"
          onClick={() => {
            adminToken = '';
            setToken('');
            setAuthenticated(false);
          }}
        >
          Lock admin
        </button>
        <AdminDashboard />
      </>
    );
  return (
    <main className="admin">
      <a href="/">Back to game</a>
      <h1>Admin access</h1>
      <p>Enter the admin token configured on your server. It stays in memory for this visit.</p>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy) return;
          setBusy(true);
          setError('');
          adminToken = token;
          try {
            await apiFetch(`${API}/status`);
            setAuthenticated(true);
            setToken('');
          } catch (err) {
            adminToken = '';
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Admin token{' '}
          <input
            type="password"
            autoComplete="off"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            required
          />
        </label>
        <button className="game-action" disabled={busy || !token}>
          {busy ? 'Checking...' : 'Unlock admin'}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      <style>{STYLES}</style>
    </main>
  );
}

function AdminDashboard() {
  const [status, setStatus] = useState<AdminStatus | null>(null);
  const [browse, setBrowse] = useState<AdminBrowseResponse | null>(null);
  const [browseFilter, setBrowseFilter] = useState<{
    difficulty?: Difficulty;
    category?: ImageCategory;
  }>({});
  const [selectedPair, setSelectedPair] = useState<BrowsePair | null>(null);
  const [actionMsg, setActionMsg] = useState<string>('');
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchStatus = useCallback(async () => {
    try {
      const data = await apiFetch<AdminStatus>(`${API}/status`);
      setStatus(data);
    } catch (err) {
      setActionMsg((err as Error).message);
    }
  }, []);

  const fetchBrowse = useCallback(async (diff?: Difficulty, cat?: ImageCategory) => {
    const params = new URLSearchParams();
    if (diff) params.set('difficulty', diff);
    if (cat) params.set('category', cat);
    try {
      const data = await apiFetch<AdminBrowseResponse>(`${API}/browse?${params}`);
      setBrowse(data);
    } catch {
      setBrowse(null);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
    fetchBrowse();
    pollRef.current = setInterval(fetchStatus, 4000);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [fetchStatus, fetchBrowse]);

  useEffect(() => {
    fetchBrowse(browseFilter.difficulty, browseFilter.category);
  }, [browseFilter, fetchBrowse]);

  const handleStart = async (difficulty: Difficulty, category?: ImageCategory) => {
    try {
      await apiFetch(`${API}/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ difficulty, category }),
      });
      setActionMsg(`▶ Started ${difficulty}${category ? `/${category}` : ''}`);
      await fetchStatus();
    } catch (e) {
      setActionMsg(`Error: ${(e as Error).message}`);
    }
    setTimeout(() => setActionMsg(''), 4000);
  };

  const handleStop = async (difficulty: Difficulty) => {
    try {
      await apiFetch(`${API}/stop`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ difficulty }),
      });
      setActionMsg(`■ Stop requested for ${difficulty}`);
      await fetchStatus();
    } catch (e) {
      setActionMsg(`Error: ${(e as Error).message}`);
    }
    setTimeout(() => setActionMsg(''), 4000);
  };

  const handleSetTarget = async (difficulty: Difficulty, target: number) => {
    try {
      await apiFetch(`${API}/target`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ difficulty, target }),
      });
      setActionMsg(`◎ Target for ${difficulty} set to ${target}`);
      await fetchStatus();
    } catch (e) {
      setActionMsg(`Error: ${(e as Error).message}`);
    }
    setTimeout(() => setActionMsg(''), 4000);
  };

  return (
    <div className="admin">
      <header className="admin__header">
        <a href="/" className="admin__back">
          ← game
        </a>
        <h1 className="admin__title">[ ADMIN ]</h1>
        {status && (
          <span className="admin__provider">
            provider: <strong>{status.providerName}</strong>
          </span>
        )}
      </header>

      {actionMsg && <div className="admin__msg">{actionMsg}</div>}
      <ContentReview request={apiFetch} />

      {/* ── Generation control cards ────────────────────────────── */}
      <section className="admin__section">
        <h2 className="admin__section-title">
          Generation
          <button
            className="btn btn--start"
            onClick={() => DIFFICULTIES.forEach((d) => handleStart(d))}
          >
            ▶ Start All
          </button>
          <button
            className="btn btn--stop"
            onClick={() => DIFFICULTIES.forEach((d) => handleStop(d))}
          >
            ■ Stop All
          </button>
        </h2>
        <div className="admin__cards">
          {DIFFICULTIES.map((diff) => (
            <DifficultyCard
              key={diff}
              difficulty={diff}
              status={status?.difficulties[diff] ?? null}
              onStart={handleStart}
              onStop={handleStop}
              onSetTarget={handleSetTarget}
            />
          ))}
        </div>
      </section>

      {/* ── Image browser ───────────────────────────────────────── */}
      <section className="admin__section">
        <h2 className="admin__section-title">
          Image Browser
          {browse && <span className="admin__count">{browse.total} pairs</span>}
        </h2>

        <div className="admin__filters">
          <label className="admin__filter-label">
            Difficulty
            <select
              className="admin__select"
              value={browseFilter.difficulty ?? ''}
              onChange={(e) =>
                setBrowseFilter((f) => ({
                  ...f,
                  difficulty: (e.target.value as Difficulty) || undefined,
                }))
              }
            >
              <option value="">all</option>
              {DIFFICULTIES.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>

          <label className="admin__filter-label">
            Category
            <select
              className="admin__select"
              value={browseFilter.category ?? ''}
              onChange={(e) =>
                setBrowseFilter((f) => ({
                  ...f,
                  category: (e.target.value as ImageCategory) || undefined,
                }))
              }
            >
              <option value="">all</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        </div>

        {browse && browse.pairs.length === 0 && (
          <p className="admin__empty">No images generated yet for this filter.</p>
        )}

        <div className="admin__grid">
          {(browse?.pairs ?? []).map((pair) => (
            <PairThumbnail
              key={`${pair.difficulty}-${pair.category}-${pair.index}`}
              pair={pair}
              onClick={() =>
                setSelectedPair(
                  selectedPair?.index === pair.index && selectedPair.difficulty === pair.difficulty
                    ? null
                    : pair,
                )
              }
              isSelected={
                selectedPair?.index === pair.index && selectedPair?.difficulty === pair.difficulty
              }
            />
          ))}
        </div>
      </section>

      {/* ── Detail modal ────────────────────────────────────────── */}
      {selectedPair && <PairDetail pair={selectedPair} onClose={() => setSelectedPair(null)} />}

      <style>{STYLES}</style>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Difficulty card
// ---------------------------------------------------------------------------

interface DifficultyCardProps {
  difficulty: Difficulty;
  status: AdminStatus['difficulties'][Difficulty] | null;
  onStart: (d: Difficulty, cat?: ImageCategory) => void;
  onStop: (d: Difficulty) => void;
  onSetTarget: (d: Difficulty, target: number) => void;
}

function DifficultyCard({ difficulty, status, onStart, onStop, onSetTarget }: DifficultyCardProps) {
  const [selectedCat, setSelectedCat] = useState<string>('');
  const [targetInput, setTargetInput] = useState<string>('');
  const color = DIFF_COLOR[difficulty];
  const pct = status ? Math.min(100, Math.round((status.count / status.target) * 100)) : 0;

  return (
    <div className="diff-card" style={{ '--diff-color': color } as React.CSSProperties}>
      <div className="diff-card__header">
        <span className="diff-card__name">{difficulty.toUpperCase()}</span>
        <span className="diff-card__count">
          {status ? `${status.count} / ${status.target}` : '…'}
        </span>
      </div>

      <div className="diff-card__bar-track">
        <div className="diff-card__bar-fill" style={{ width: `${pct}%` }} />
      </div>
      <div className="diff-card__pct">{pct}%</div>

      {status?.byCategory && Object.keys(status.byCategory).length > 0 && (
        <div className="diff-card__cats">
          {Object.entries(status.byCategory).map(([cat, n]) => (
            <span key={cat} className="diff-card__cat-pill">
              {cat} <em>{n}</em>
            </span>
          ))}
        </div>
      )}

      <div className="diff-card__target-row">
        <input
          className="diff-card__target-input"
          type="number"
          min={1}
          placeholder={String(status?.target ?? '…')}
          value={targetInput}
          onChange={(e) => setTargetInput(e.target.value)}
        />
        <button
          className="btn btn--target"
          disabled={!targetInput || isNaN(parseInt(targetInput))}
          onClick={() => {
            const n = parseInt(targetInput);
            if (n > 0) {
              onSetTarget(difficulty, n);
              setTargetInput('');
            }
          }}
        >
          set target
        </button>
      </div>

      <div className="diff-card__controls">
        <select
          className="admin__select admin__select--sm"
          value={selectedCat}
          onChange={(e) => setSelectedCat(e.target.value)}
        >
          <option value="">all categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        {status?.isGenerating ? (
          <button className="btn btn--stop" onClick={() => onStop(difficulty)}>
            ■ Stop
          </button>
        ) : (
          <button
            className="btn btn--start"
            onClick={() => onStart(difficulty, (selectedCat as ImageCategory) || undefined)}
          >
            ▶ {status?.isStopped ? 'Resume' : 'Start'}
          </button>
        )}
      </div>

      {status?.isGenerating && <div className="diff-card__pulse">generating…</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pair thumbnail
// ---------------------------------------------------------------------------

interface PairThumbnailProps {
  pair: BrowsePair;
  onClick: () => void;
  isSelected: boolean;
}

function PairThumbnail({ pair, onClick, isSelected }: PairThumbnailProps) {
  return (
    <button className={`pair-thumb ${isSelected ? 'pair-thumb--selected' : ''}`} onClick={onClick}>
      <div className="pair-thumb__imgs">
        <img src={pair.realUrl} alt="real" loading="lazy" />
        <img src={pair.aiUrl} alt="ai" loading="lazy" />
      </div>
      <div className="pair-thumb__labels">
        <span className="pair-thumb__label pair-thumb__label--real">REAL</span>
        <span className="pair-thumb__label pair-thumb__label--ai">AI</span>
      </div>
      <div className="pair-thumb__meta">
        <span style={{ color: DIFF_COLOR[pair.difficulty] }}>{pair.difficulty}</span>
        {' · '}
        {pair.category}
        {' · '}
        <span className="pair-thumb__idx">#{String(pair.index).padStart(4, '0')}</span>
      </div>
    </button>
  );
}

// ---------------------------------------------------------------------------
// Detail overlay
// ---------------------------------------------------------------------------

function PairDetail({ pair, onClose }: { pair: BrowsePair; onClose: () => void }) {
  return (
    <div className="detail-overlay" onClick={onClose}>
      <div className="detail" onClick={(e) => e.stopPropagation()}>
        <button className="detail__close" onClick={onClose}>
          ✕
        </button>

        <div className="detail__images">
          <div className="detail__img-wrap">
            <img src={pair.realUrl} alt="real" />
            <span className="detail__img-label">REAL</span>
            <a className="detail__dl" href={pair.realUrl} download>
              ↓
            </a>
          </div>
          <div className="detail__img-wrap">
            <img src={pair.aiUrl} alt="ai" />
            <span className="detail__img-label">AI</span>
            <a className="detail__dl" href={pair.aiUrl} download>
              ↓
            </a>
          </div>
        </div>

        <div className="detail__info">
          <Row label="Index" value={`#${String(pair.index).padStart(4, '0')}`} />
          <Row label="Difficulty" value={pair.difficulty} color={DIFF_COLOR[pair.difficulty]} />
          <Row label="Category" value={pair.category} />
          {pair.generatedAt && (
            <Row label="Generated" value={new Date(pair.generatedAt).toLocaleString()} />
          )}

          {pair.aiMeta && (
            <>
              <div className="detail__divider">AI settings</div>
              <Row label="Provider" value={pair.aiMeta.provider} />
              <Row label="Model" value={pair.aiMeta.model} />
              <Row label="Denoise" value={String(pair.aiMeta.denoise)} />
              <Row label="Prompt" value={pair.aiMeta.prompt} mono />
            </>
          )}

          {pair.pixabayMeta && (
            <>
              <div className="detail__divider">Photo credit</div>
              <Row label="Photographer" value={pair.pixabayMeta.photographer} />
              <Row label="Tags" value={pair.pixabayMeta.tags} />
              <div className="detail__row">
                <span className="detail__key">Source</span>
                <a
                  href={pair.pixabayMeta.pageURL}
                  target="_blank"
                  rel="noreferrer"
                  className="detail__link"
                >
                  Pixabay #{pair.pixabayMeta.pixabayId}
                </a>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Row({
  label,
  value,
  color,
  mono,
}: {
  label: string;
  value: string;
  color?: string;
  mono?: boolean;
}) {
  return (
    <div className="detail__row">
      <span className="detail__key">{label}</span>
      <span
        className="detail__val"
        style={{ color, fontFamily: mono ? 'var(--font-mono)' : undefined }}
      >
        {value}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const STYLES = `
.admin {
  min-height: 100vh;
  padding: var(--space-8);
  max-width: 1400px;
  margin: 0 auto;
}
.admin__header {
  display: flex;
  align-items: center;
  gap: var(--space-6);
  margin-bottom: var(--space-8);
  padding-bottom: var(--space-4);
  border-bottom: 1px solid var(--color-border);
}
.admin__back {
  font-family: var(--font-mono);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}
.admin__back:hover { color: var(--color-accent); }
.admin__title {
  font-family: var(--font-mono);
  font-size: var(--text-2xl);
  color: var(--color-accent);
  flex: 1;
}
.admin__provider {
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}
.admin__msg {
  background: var(--color-bg-elevated);
  border: 1px solid var(--color-border-active);
  border-radius: var(--radius-md);
  padding: var(--space-3) var(--space-4);
  font-family: var(--font-mono);
  font-size: var(--text-sm);
  color: var(--color-accent);
  margin-bottom: var(--space-6);
}
.admin__section { margin-bottom: var(--space-12); }
.admin__section-title {
  font-family: var(--font-mono);
  font-size: var(--text-base);
  color: var(--color-text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.1em;
  margin-bottom: var(--space-4);
  display: flex;
  align-items: center;
  gap: var(--space-3);
}
.admin__count {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
  font-weight: 400;
}
.admin__cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: var(--space-4);
}

/* Difficulty card */
.diff-card {
  background: var(--color-bg-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  padding: var(--space-5);
  border-top: 2px solid var(--diff-color, var(--color-border));
}
.diff-card__header {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: var(--space-3);
}
.diff-card__name {
  font-family: var(--font-mono);
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--diff-color, var(--color-text-primary));
  letter-spacing: 0.1em;
}
.diff-card__count {
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}
.diff-card__bar-track {
  height: 4px;
  background: var(--color-surface);
  border-radius: 2px;
  overflow: hidden;
  margin-bottom: var(--space-1);
}
.diff-card__bar-fill {
  height: 100%;
  background: var(--diff-color, var(--color-accent));
  border-radius: 2px;
  transition: width 0.4s ease;
}
.diff-card__pct {
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
  text-align: right;
  margin-bottom: var(--space-3);
}
.diff-card__cats {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  margin-bottom: var(--space-3);
}
.diff-card__cat-pill {
  font-family: var(--font-mono);
  font-size: 10px;
  padding: 2px 6px;
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  color: var(--color-text-secondary);
}
.diff-card__cat-pill em { color: var(--diff-color); font-style: normal; }
.diff-card__target-row {
  display: flex;
  gap: var(--space-2);
  align-items: center;
  margin-bottom: var(--space-2);
}
.diff-card__target-input {
  width: 80px;
  background: var(--color-bg-elevated);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  color: var(--color-text-primary);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  padding: var(--space-1) var(--space-2);
}
.diff-card__target-input:focus { outline: 1px solid var(--color-accent); }
.btn--target { color: var(--color-text-muted); background: var(--color-surface); }
.btn--target:not(:disabled):hover { color: var(--color-accent); border-color: var(--color-accent); }
.btn--target:disabled { opacity: 0.35; cursor: default; }
.diff-card__controls {
  display: flex;
  gap: var(--space-2);
  align-items: center;
}
.diff-card__pulse {
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  color: var(--diff-color);
  margin-top: var(--space-2);
  animation: pulse 1.5s ease-in-out infinite;
}
@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.3} }

/* Filters */
.admin__filters {
  display: flex;
  gap: var(--space-4);
  margin-bottom: var(--space-4);
  flex-wrap: wrap;
}
.admin__filter-label {
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}
.admin__select {
  background: var(--color-bg-elevated);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  color: var(--color-text-primary);
  font-family: var(--font-mono);
  font-size: var(--text-sm);
  padding: var(--space-2) var(--space-3);
  cursor: pointer;
}
.admin__select--sm { font-size: var(--text-xs); padding: var(--space-1) var(--space-2); flex: 1; }
.admin__select:focus { outline: 1px solid var(--color-accent); }
.admin__empty {
  color: var(--color-text-muted);
  font-family: var(--font-mono);
  font-size: var(--text-sm);
  padding: var(--space-8);
  text-align: center;
}

/* Buttons */
.btn {
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-sm);
  border: 1px solid currentColor;
  cursor: pointer;
  letter-spacing: 0.05em;
  white-space: nowrap;
}
.btn--start { color: var(--color-accent); background: var(--color-accent-dim); }
.btn--start:hover { background: rgba(184,255,87,0.25); }
.btn--stop { color: var(--color-danger); background: var(--color-danger-dim); }
.btn--stop:hover { background: rgba(255,71,87,0.25); }

/* Grid */
.admin__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: var(--space-3);
}
.pair-thumb {
  background: var(--color-bg-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  overflow: hidden;
  cursor: pointer;
  text-align: left;
  transition: border-color var(--transition-fast), transform var(--transition-fast);
}
.pair-thumb:hover { border-color: var(--color-border-active); transform: translateY(-2px); }
.pair-thumb--selected { border-color: var(--color-accent); }
.pair-thumb__imgs {
  display: grid;
  grid-template-columns: 1fr 1fr;
}
.pair-thumb__imgs img { width: 100%; aspect-ratio: 3/2; object-fit: cover; display: block; }
.pair-thumb__labels {
  display: grid;
  grid-template-columns: 1fr 1fr;
}
.pair-thumb__label {
  font-family: var(--font-mono);
  font-size: 9px;
  text-align: center;
  padding: 2px 0;
  letter-spacing: 0.1em;
}
.pair-thumb__label--real { background: var(--color-success-dim); color: var(--color-success); }
.pair-thumb__label--ai   { background: var(--color-danger-dim);   color: var(--color-danger); }
.pair-thumb__meta {
  padding: var(--space-2) var(--space-3);
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--color-text-muted);
}
.pair-thumb__idx { color: var(--color-text-muted); }

/* Detail overlay */
.detail-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0,0,0,0.8);
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-4);
}
.detail {
  background: var(--color-bg-card);
  border: 1px solid var(--color-border-active);
  border-radius: var(--radius-xl);
  max-width: 900px;
  width: 100%;
  max-height: 90vh;
  overflow-y: auto;
  padding: var(--space-6);
  position: relative;
}
.detail__close {
  position: absolute;
  top: var(--space-4);
  right: var(--space-4);
  font-family: var(--font-mono);
  color: var(--color-text-muted);
  font-size: var(--text-base);
  cursor: pointer;
  background: none;
  border: none;
}
.detail__close:hover { color: var(--color-text-primary); }
.detail__images {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-4);
  margin-bottom: var(--space-6);
}
.detail__img-wrap { position: relative; }
.detail__img-wrap img { width: 100%; border-radius: var(--radius-md); }
.detail__dl {
  position: absolute;
  bottom: var(--space-2);
  right: var(--space-2);
  background: rgba(0,0,0,0.7);
  color: var(--color-text-primary);
  font-family: var(--font-mono);
  font-size: var(--text-sm);
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  text-decoration: none;
}
.detail__dl:hover { background: rgba(0,0,0,0.9); color: var(--color-accent); }
.detail__img-label {
  position: absolute;
  top: var(--space-2);
  left: var(--space-2);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  padding: 2px 6px;
  border-radius: var(--radius-sm);
  background: rgba(0,0,0,0.7);
}
.detail__info { display: flex; flex-direction: column; gap: var(--space-2); }
.detail__row {
  display: grid;
  grid-template-columns: 120px 1fr;
  gap: var(--space-2);
  font-size: var(--text-sm);
}
.detail__key { color: var(--color-text-muted); font-family: var(--font-mono); font-size: var(--text-xs); padding-top: 2px; }
.detail__val { color: var(--color-text-primary); word-break: break-word; }
.detail__link { color: var(--color-accent); }
.detail__divider {
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  border-top: 1px solid var(--color-border);
  padding-top: var(--space-3);
  margin-top: var(--space-2);
}
`;

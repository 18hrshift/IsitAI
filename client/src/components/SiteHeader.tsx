import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../lib/icons';

export function initializeTheme() {
  let theme = 'light';
  try {
    if (localStorage.getItem('isitai-theme') === 'dark') theme = 'dark';
  } catch {
    /* Use the default when storage is unavailable. */
  }
  document.documentElement.dataset.theme = theme;
}

export default function SiteHeader({ playing = false }: { playing?: boolean }) {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme || 'light');
  function toggleTheme() {
    const next = theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    setTheme(next);
    try {
      localStorage.setItem('isitai-theme', next);
    } catch {
      /* Theme still works in this tab. */
    }
  }
  return (
    <header className="site-header">
      <Link to="/" className="site-brand" aria-label="SpotSlop home">
        SpotSlop<span className="brand-period">.</span>
      </Link>

      <nav aria-label="Main navigation">
        {playing ? (
          <Link className="header-link" to="/">
            Back home
          </Link>
        ) : (
          <a className="header-link" href="#how-to-play">
            How to play
          </a>
        )}
        <button
          className="theme-switch"
          aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
          onClick={toggleTheme}
        >
          <Icon name={theme === 'light' ? 'moon' : 'sun'} size={19} />
        </button>
      </nav>
    </header>
  );
}

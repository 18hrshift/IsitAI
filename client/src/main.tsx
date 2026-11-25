import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Home from './pages/Home';
import Game from './pages/Game';
import Puzzle from './pages/Puzzle';
import MinesweeperPage from './pages/MinesweeperPage';
import Results from './pages/Results';
import Admin from './pages/Admin';
import Daily, { DatedDaily } from './pages/Daily';
import PracticeHistory from './pages/PracticeHistory';
import Challenge from './pages/Challenge';
import ChallengeResult from './pages/ChallengeResult';
import { initializeTheme } from './components/SiteHeader';
import './styles/tokens.css';
import './styles/global.css';
import './styles/gameplay.css';
import './styles/daily.css';
import './styles/home.css';

import { firstHomeVisit } from './lib/playMetrics';

initializeTheme();
if (window.location.pathname === '/') firstHomeVisit();

const root = document.getElementById('root');
if (!root) throw new Error('Root element not found');

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/daily/:date" element={<DatedDaily />} />
        <Route path="/daily" element={<Daily />} />
        <Route path="/game/:mode" element={<Game />} />
        <Route path="/puzzle" element={<Puzzle />} />
        <Route path="/minesweeper" element={<MinesweeperPage />} />
        <Route path="/results" element={<Results />} />
        <Route path="/history" element={<PracticeHistory />} />
        <Route path="/challenge/:id" element={<Challenge />} />
        <Route path="/challenge/:id/result/:resultId" element={<ChallengeResult />} />
        <Route path="/admin" element={<Admin />} />
        <Route
          path="*"
          element={
            <main className="game-stage">
              <h1>Page not found</h1>
              <a className="game-action" href="/">
                Back to SpotSlop
              </a>
            </main>
          }
        />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>,
);

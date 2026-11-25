// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { PuzzleResponse } from '@shared/types';
import GameBoard from './GameBoard';
import PuzzleBoard from './PuzzleBoard';
import MinesweeperBoard from './MinesweeperBoard';
import ResultOverlay from './ResultOverlay';

const callbacks = () => ({
  onSingleGuess: vi.fn(),
  onSideBySidePick: vi.fn(),
  onGridSubmit: vi.fn(),
});
const puzzle: PuzzleResponse = {
  rows: 1,
  cols: 2,
  rowCounts: [1],
  colCounts: [0, 1],
  roundNumber: 1,
  images: [
    { id: 'one', url: '/one.jpg', isAi: false, row: 0, col: 0 },
    { id: 'two', url: '/two.jpg', isAi: true, row: 0, col: 1 },
  ],
};
beforeEach(() => {
  vi.stubGlobal(
    'Image',
    class {
      onload: (() => void) | null = null;
      set src(_url: string) {
        queueMicrotask(() => this.onload?.());
      }
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('ordinary player controls', () => {
  it('opens either comparison image without answering and offers an explicit answer inside', async () => {
    const cb = callbacks();
    render(
      <GameBoard
        mode="side-by-side"
        images={puzzle.images}
        phase="playing"
        lastCorrect={null}
        {...cb}
      />,
    );
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Image A is AI' }) as HTMLButtonElement).disabled,
      ).toBe(false),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Inspect Image B' }));
    const dialog = screen.getByRole('dialog');
    expect(cb.onSideBySidePick).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(
      within(dialog).getByRole('button', { name: 'Back to board' }),
    );
    fireEvent.load(within(dialog).getByRole('img'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Image B is AI' }));
    expect(cb.onSideBySidePick).toHaveBeenCalledTimes(1);
  });

  it('lets grid players mark explicitly and resets marks with round identity', async () => {
    const cb = callbacks();
    const props = {
      mode: 'grid-hunt' as const,
      phase: 'playing' as const,
      lastCorrect: null,
      ...cb,
    };
    const { rerender } = render(<GameBoard key="round1" {...props} images={puzzle.images} />);
    const mark = screen.getByRole('button', { name: 'Mark Image 1 as AI' });
    await waitFor(() => expect((mark as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(mark);
    expect(
      screen.getByRole('button', { name: 'Unmark Image 1 as AI' }).getAttribute('aria-pressed'),
    ).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Check 1 marked' }));
    expect(cb.onGridSubmit).toHaveBeenCalledWith(['one']);
    rerender(
      <GameBoard
        key="round2"
        {...props}
        images={puzzle.images.map((i) => ({ ...i, id: i.id + '-next' }))}
      />,
    );
    expect(
      (screen.getByRole('button', { name: 'Check 0 marked' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('marks the photo currently inspected after navigating Puzzle', () => {
    const toggle = vi.fn();
    render(
      <PuzzleBoard
        puzzle={puzzle}
        flagged={new Set()}
        revealed={false}
        phase="playing"
        onToggleFlag={toggle}
        onSubmit={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Inspect row 1, column 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next image' }));
    fireEvent.load(screen.getByRole('img', { name: 'Row 1, column 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mark this image as AI' }));
    expect(toggle).toHaveBeenCalledTimes(1);
    expect(toggle).toHaveBeenCalledWith('two');
  });

  it('clears only the currently inspected Minesweeper photo', () => {
    const reveal = vi.fn();
    const board = {
      ...puzzle,
      mineCount: 1,
      images: puzzle.images.map((i) => ({ ...i, adjacentAi: 1 })),
    };
    render(
      <MinesweeperBoard
        board={board}
        cellStatus={
          new Map([
            ['one', 'unopened'],
            ['two', 'unopened'],
          ])
        }
        phase="playing"
        onReveal={reveal}
        onFlag={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Inspect row 1, column 1, unopened' }));
    expect(reveal).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Next image' }));
    fireEvent.load(screen.getByRole('img', { name: 'Row 1, column 2' }));
    fireEvent.click(screen.getByRole('button', { name: /This is real/ }));
    expect(reveal).toHaveBeenCalledTimes(1);
    expect(reveal).toHaveBeenCalledWith(board.images[1]);
  });

  it('keeps review open and advances once only when Next is chosen', () => {
    vi.useFakeTimers();
    const next = vi.fn();
    render(<ResultOverlay correct={true} breakdown="Correct!" onContinue={next} />);
    vi.advanceTimersByTime(60000);
    expect(next).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Next round' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next round' }));
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('traps inspector focus, restores it, and disables action when an image fails', () => {
    render(
      <PuzzleBoard
        puzzle={puzzle}
        flagged={new Set()}
        revealed={false}
        phase="playing"
        onToggleFlag={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );
    const opener = screen.getByRole('button', { name: 'Inspect row 1, column 1' });
    opener.focus();
    fireEvent.click(opener);
    const close = screen.getByRole('button', { name: 'Back to board' });
    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Next image' }));
    fireEvent.error(screen.getByRole('img'));
    expect(
      (screen.getByRole('button', { name: 'Mark this image as AI' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.click(close);
    expect(document.activeElement).toBe(opener);
  });
});

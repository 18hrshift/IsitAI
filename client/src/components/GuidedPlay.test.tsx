// @vitest-environment jsdom
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import PhotoExample from './PhotoExample';
import { Comparison } from '../pages/Daily';

afterEach(cleanup);
it.each([1, 2])(
  'reveals the pair after choosing photo %i and links to the Daily Five',
  (choice) => {
    render(
      <MemoryRouter>
        <PhotoExample />
      </MemoryRouter>,
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Choose photo ' + choice + ' as the photograph' }),
    );
    expect(screen.getByRole('status').textContent).toContain(
      choice === 1 ? 'You spotted it!' : 'The left one is real.',
    );
    expect(screen.getByRole('link', { name: "Play today's five" }).getAttribute('href')).toBe(
      '/daily',
    );
    expect(screen.getAllByRole('button').every((b) => (b as HTMLButtonElement).disabled)).toBe(
      true,
    );
  },
);
it('opens the same reviewed crop on both photos and can close it', () => {
  render(
    <Comparison
      reveal={{
        index: 0,
        correct: true,
        isAi: false,
        guessedAi: false,
        explanation: '',
        realImageUrl: '/real',
        aiImageUrl: '/ai',
        comparisonNote: {
          title: 'Dog',
          details: ['Look at the rocks'],
          focus: { x: 0.44, y: 0.61 },
        },
      }}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Show me the detail' }));
  const crop = screen.getByAltText('Real photo detail');
  expect(crop.getAttribute('style')).toEqual(
    screen.getByAltText('AI-generated detail').getAttribute('style'),
  );
  expect(crop.getAttribute('src')).toBe('/real');
  fireEvent.click(screen.getByRole('button', { name: 'Hide detail' }));
  expect(screen.queryByAltText('Real photo detail')).toBeNull();
});

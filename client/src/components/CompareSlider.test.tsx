// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import CompareSlider from './CompareSlider';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('reveals more of the AI version as the slider moves left', () => {
  const { container } = render(<CompareSlider realSrc="/real.jpg" aiSrc="/ai.jpg" />);
  const imgs = [...container.querySelectorAll('img')].map((i) => i.getAttribute('src'));
  expect(imgs).toEqual(['/real.jpg', '/ai.jpg']);

  const slider = screen.getByRole('slider', { name: /compare the real photo/i });
  const ai = container.querySelector<HTMLElement>('.compare-ai')!;
  expect(ai.style.clipPath).toBe('inset(0 0 0 50%)');

  fireEvent.change(slider, { target: { value: '20' } });
  expect(ai.style.clipPath).toBe('inset(0 0 0 20%)');
  expect(slider.getAttribute('aria-valuetext')).toBe('80% AI version shown');
});

it('keeps arrow keys for the slider instead of the surrounding inspector', () => {
  let bubbled = false;
  render(
    <div onKeyDown={() => (bubbled = true)}>
      <CompareSlider realSrc="/real.jpg" aiSrc="/ai.jpg" />
    </div>,
  );
  fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowLeft' });
  expect(bubbled).toBe(false);
  fireEvent.keyDown(screen.getByRole('slider'), { key: 'Escape' });
  expect(bubbled).toBe(true);
});

it('lets the player mark what gave it away, by keyboard as well as pointer', async () => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ agreed: 2 })));
  vi.stubGlobal('fetch', fetchMock);
  const { container } = render(
    <CompareSlider realSrc="/real.jpg" aiSrc="/ai.jpg" tellUrl="/api/session/s/round/r/tell/i" />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'What gave it away?' }));
  expect(container.querySelector<HTMLElement>('.compare-ai')!.style.clipPath).toBe(
    'inset(0 0 0 0%)',
  );
  const target = screen.getByRole('button', { name: /mark what gave it away/i });
  expect(document.activeElement).toBe(target);
  fireEvent.keyDown(target, { key: 'ArrowRight' });
  fireEvent.click(target, { detail: 0 });
  await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/2 other players/));
  const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe('/api/session/s/round/r/tell/i');
  expect(JSON.parse(init.body as string)).toEqual({ x: 0.53, y: 0.5 });
  expect(screen.getByRole('button', { name: 'Mark a different spot' })).toBeTruthy();
});

it('has no tell button without a tell URL', () => {
  render(<CompareSlider realSrc="/real.jpg" aiSrc="/ai.jpg" />);
  expect(screen.queryByRole('button', { name: 'What gave it away?' })).toBeNull();
});

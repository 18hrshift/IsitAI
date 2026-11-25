// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ContentReview from './ContentReview';
import DatasetHealth from './DatasetHealth';
import type { DatasetHealth as HealthReport } from '@shared/datasetHealth';

afterEach(cleanup);
const counts = {
  pairs: 5,
  playablePairs: 3,
  sources: 2,
  missingImages: 1,
  placeholders: 0,
  held: 1,
  unreviewedPlayable: 2,
  missingNotesPlayable: 3,
};
const report: HealthReport = {
  generatedAt: '2026-09-28T12:00:00Z',
  totals: counts,
  subjects: [{ ...counts, category: 'nature', difficulties: { easy: 2, medium: 0, hard: 0 } }],
};

it('shows source deficits and routes directly to the matching missing-notes queue', async () => {
  const request = vi.fn(async (url: string) =>
    url === '/api/admin/dataset-health' ? report : { items: [], total: 0, offset: 0 },
  );
  render(
    <ContentReview request={request as React.ComponentProps<typeof ContentReview>['request']} />,
  );
  await screen.findByText('No pairs match these filters.');
  fireEvent.click(screen.getByRole('button', { name: 'Check dataset health' }));
  await screen.findByText(/3 playable pairs from 2 distinct/);
  expect(screen.getByText('Grid Hunt: needs 4 more distinct source photos')).toBeTruthy();
  expect(screen.getByText('6×6 board: needs 34 more distinct source photos')).toBeTruthy();
  fireEvent.click(screen.getByText(/nature: 2 sources/));
  fireEvent.click(screen.getByRole('button', { name: 'Add nature notes' }));
  await waitFor(() =>
    expect(request.mock.calls.at(-1)![0]).toContain(
      'status=all&notes=missing&offset=0&category=nature&eligibility=playable',
    ),
  );
  expect((screen.getByLabelText('Subject') as HTMLSelectElement).value).toBe('nature');
  expect((screen.getByLabelText('Eligibility') as HTMLSelectElement).value).toBe('playable');
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Review collection' }));
});

it('removes the old report on refresh failure and allows retry', async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(report)
    .mockRejectedValueOnce(new Error('Service unavailable'))
    .mockResolvedValueOnce(report);
  const onReview = vi.fn();
  render(<DatasetHealth request={request} onReview={onReview} />);
  fireEvent.click(screen.getByRole('button', { name: 'Check dataset health' }));
  await screen.findByText(/3 playable pairs from 2 distinct/);
  fireEvent.click(screen.getByRole('button', { name: 'Check dataset health' }));
  expect(await screen.findByRole('alert')).toHaveProperty(
    'textContent',
    'Service unavailable Try checking again.',
  );
  expect(screen.queryByText(/3 playable pairs from 2 distinct/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Check dataset health' }));
  await screen.findByText(/3 playable pairs from 2 distinct/);
  fireEvent.click(screen.getByText(/nature: 2 sources/));
  fireEvent.click(screen.getByRole('button', { name: 'Review nature pairs' }));
  expect(onReview).toHaveBeenCalledWith('nature', 'unreviewed');
});

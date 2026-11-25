// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ContentReview from './ContentReview';
import type { ReviewPage } from '@shared/reviews';

afterEach(cleanup);
const page: ReviewPage = {
  total: 1,
  offset: 0,
  items: [
    {
      available: true,
      revision: 0,
      review: null,
      pair: {
        id: 'pair-one',
        realImageUrl: '/api/images/local/real.webp',
        aiImageUrl: '/api/images/local/ai.webp',
        category: 'nature',
        difficulty: 'easy',
        isAiActuallyGenerated: true,
      },
    },
  ],
};

it('synchronizes inspection and retains a draft after failure, then saves using the current revision', async () => {
  const request = vi.fn().mockResolvedValue(page);
  render(<ContentReview request={request} />);
  fireEvent.click(await screen.findByRole('button', { name: /pair-one/ }));
  fireEvent.change(screen.getByRole('slider', { name: /Shared zoom/ }), { target: { value: '2' } });
  const images = [
    screen.getByAltText('Original real photo'),
    screen.getByAltText('AI-generated comparison'),
  ];
  expect(images.every((image) => (image as HTMLElement).style.transform === 'scale(2)')).toBe(true);
  fireEvent.change(screen.getByRole('slider', { name: 'Horizontal position' }), {
    target: { value: '25' },
  });
  expect(images.every((image) => (image as HTMLElement).style.transformOrigin === '25% 50%')).toBe(
    true,
  );
  fireEvent.change(screen.getByLabelText('Review decision'), { target: { value: 'include' } });
  fireEvent.change(screen.getByLabelText('Comparison title'), {
    target: { value: 'Branch changes' },
  });
  fireEvent.change(screen.getByLabelText(/Comparison notes —/), {
    target: { value: 'One observation\nAnother observation' },
  });
  request.mockRejectedValueOnce(new Error('Disk full'));
  fireEvent.click(screen.getByRole('button', { name: 'Save review' }));
  expect(await screen.findByRole('alert')).toHaveProperty(
    'textContent',
    'Disk full Your draft is still here.',
  );
  expect((screen.getByLabelText('Comparison title') as HTMLInputElement).value).toBe(
    'Branch changes',
  );
  request.mockResolvedValueOnce({
    review: {
      status: 'include',
      title: 'Branch changes',
      details: ['One observation', 'Another observation'],
    },
    revision: 1,
  });
  fireEvent.click(screen.getByRole('button', { name: 'Save review' }));
  await screen.findByText('Review saved.');
  expect(screen.queryByText('Unsaved changes')).toBeNull();
  const saved = JSON.parse(request.mock.calls.at(-1)![1].body);
  expect(saved).toMatchObject({
    revision: 0,
    review: { status: 'include', details: ['One observation', 'Another observation'] },
  });
  request.mockResolvedValueOnce({
    review: { status: 'include', title: 'Branch changes', details: [] },
    revision: 2,
  });
  fireEvent.click(screen.getByRole('button', { name: 'Save review' }));
  await waitFor(() => expect(JSON.parse(request.mock.calls.at(-1)![1].body).revision).toBe(1));
});

it('filters unreviewed pairs and missing notes without keeping stale results', async () => {
  const request = vi.fn().mockResolvedValue(page);
  render(<ContentReview request={request} />);
  await screen.findByRole('button', { name: /pair-one/ });
  request.mockResolvedValue({ items: [], total: 0, offset: 0 });
  fireEvent.change(screen.getByLabelText('Review status'), { target: { value: 'unreviewed' } });
  fireEvent.change(screen.getByLabelText('Comparison notes'), { target: { value: 'missing' } });
  await screen.findByText('No pairs match these filters.');
  expect(request.mock.calls.at(-1)![0]).toContain('status=unreviewed&notes=missing&offset=0');
  expect(screen.queryByRole('button', { name: /pair-one/ })).toBeNull();
});

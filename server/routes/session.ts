import type {
  SessionResultRequest,
  GridResultRequest,
  PuzzleResultRequest,
  MinesweeperResultRequest,
} from '../../shared/types';

export function isExactIdMatch(submittedIds: string[], actualIds: string[]): boolean {
  const submitted = new Set(submittedIds);
  const actual = new Set(actualIds);

  return (
    submittedIds.length === submitted.size &&
    actualIds.length === actual.size &&
    submitted.size === actual.size &&
    [...actual].every((id) => submitted.has(id))
  );
}

export function isRoundCorrect(
  body: SessionResultRequest | GridResultRequest | PuzzleResultRequest | MinesweeperResultRequest,
): boolean {
  if ('won' in body && 'cellsRevealed' in body) {
    return body.won;
  }

  if ('flaggedIds' in body && 'actualAiIds' in body) {
    return isExactIdMatch(body.flaggedIds, body.actualAiIds);
  }

  if ('selectedIds' in body && 'actualAiIds' in body) {
    return isExactIdMatch(body.selectedIds, body.actualAiIds);
  }

  if ('correct' in body) {
    return body.correct;
  }

  return false;
}

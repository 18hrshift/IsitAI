import type { DatasetHealth, HealthCounts } from '../../shared/datasetHealth';
import type { ReviewPair } from '../../shared/reviews';
import { SUBJECTS } from '../../shared/subjects';
import type { Difficulty } from '../../shared/types';
import { photoSourceKey } from './dailyChallenge';

// Eligibility comes from the same selector used for gameplay, including source-wide holds.
export function datasetHealth(entries: ReviewPair[], playableIds: Set<string>): DatasetHealth {
  const counts = (items: ReviewPair[]): HealthCounts => {
    const playable = items.filter((e) => playableIds.has(e.pair.id));
    return {
      pairs: items.length,
      playablePairs: playable.length,
      sources: new Set(playable.map((e) => photoSourceKey(e.pair))).size,
      missingImages: items.filter((e) => !e.available).length,
      placeholders: items.filter((e) => !e.pair.isAiActuallyGenerated).length,
      held: items.filter(
        (e) => e.available && e.pair.isAiActuallyGenerated && !playableIds.has(e.pair.id),
      ).length,
      unreviewedPlayable: playable.filter((e) => !e.review).length,
      missingNotesPlayable: playable.filter((e) => !e.review?.details.length).length,
    };
  };
  return {
    generatedAt: new Date().toISOString(),
    totals: counts(entries),
    subjects: SUBJECTS.map((category) => {
      const items = entries.filter((e) => e.pair.category === category);
      return {
        category,
        ...counts(items),
        difficulties: Object.fromEntries(
          (['easy', 'medium', 'hard'] as Difficulty[]).map((difficulty) => [
            difficulty,
            new Set(
              items
                .filter(
                  (e) =>
                    playableIds.has(e.pair.id) &&
                    (e.review?.difficulty ?? e.pair.difficulty) === difficulty,
                )
                .map((e) => photoSourceKey(e.pair)),
            ).size,
          ]),
        ) as Record<Difficulty, number>,
      };
    }),
  };
}

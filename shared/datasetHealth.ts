import type { ImageCategory } from './types';
import type { SubjectAvailability } from './subjects';
export interface HealthCounts {
  pairs: number;
  playablePairs: number;
  sources: number;
  missingImages: number;
  placeholders: number;
  held: number;
  unreviewedPlayable: number;
  missingNotesPlayable: number;
}
export interface SubjectHealth extends HealthCounts, SubjectAvailability {
  category: ImageCategory;
}
export interface DatasetHealth {
  generatedAt: string;
  totals: HealthCounts;
  subjects: SubjectHealth[];
}
export const BOARD_REQUIREMENTS = [
  { label: 'Grid Hunt', sources: 6 },
  { label: '4×4 board', sources: 16 },
  { label: '5×5 board', sources: 25 },
  { label: '6×6 board', sources: 36 },
];

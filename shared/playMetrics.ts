export const PLAY_EVENTS = [
  'home_visit',
  'sample_guess',
  'home_first_answer',
  'home_finish',
  'shared_open',
  'shared_finish',
  'shared_return_7d',
] as const;
export type PlayEvent = (typeof PLAY_EVENTS)[number];

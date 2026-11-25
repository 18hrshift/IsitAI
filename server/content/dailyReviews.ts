import type { PhotoReview } from '../../shared/reviews';
export type DailyPhotoReview = PhotoReview;

// Visually inspected side by side on 2026-09-27. These are comparison observations,
// not proof that any individual visual feature establishes an image's provenance.
// Generation settings alone are not a reliable measure of gameplay difficulty.
export const DAILY_REVIEWS: Record<string, DailyPhotoReview> = {
  'comfy-1776601915260-0': {
    focus: { x: 0.44, y: 0.61 },
    status: 'include',
    difficulty: 'easy',
    title: 'The missing hiking companion',
    details: [
      'The real photo has a dog standing on the rocks near the center. The AI version replaces that area with more rocks and grass.',
      'Compare the foreground grass: the AI version groups it into rounded, spiky clumps. The real photo has more irregular strands.',
    ],
  },
  'comfy-1776745888786-0': {
    focus: { x: 0.53, y: 0.42 },
    status: 'include',
    difficulty: 'easy',
    title: 'A different bouquet',
    details: [
      'The real photo shows glasses and a branch with round orange-red fruit. The AI version removes the glasses and substitutes flowers.',
      'Look at the yellow outfit, too: the floral pattern in the photograph becomes white trim and a different collar in the AI image.',
    ],
  },
  'comfy-1776496394918-0': {
    focus: { x: 0.33, y: 0.57 },
    status: 'include',
    difficulty: 'hard',
    title: 'Look at the cream',
    details: [
      'Compare the white topping below the mint. The AI version has more distinct folded, ribbon-like ridges; the photograph has softer, uneven mounds.',
      'Both versions preserve the two blueberries, mint, and red layer. The overall arrangement alone does not settle the answer.',
    ],
  },
  'comfy-1776508489854-0': {
    focus: { x: 0.28, y: 0.71 },
    status: 'include',
    difficulty: 'medium',
    title: 'Follow the pavement',
    details: [
      'The AI version adds a raised diagonal strip and dark oval shapes to the pavement on the left. These are absent from the photograph.',
      'The person reflected in the window also changes pose and clothing detail. Compare the lower-right section of both images.',
    ],
  },
  'comfy-1776414784445-0': {
    status: 'exclude',
    sourceId: 2610774,
    title: 'Look beyond the lightning',
    reason: 'Heavily stylized source; hold all variants until photographic provenance is checked.',
    details: [
      'The dramatic lightning is present in both versions. An unusual sky is not, by itself, evidence that an image was generated.',
      'Compare the shrubs below the house: the photograph has sharper, scattered leaves; the AI version combines more of them into rounded masses.',
    ],
  },
  'comfy-1776563706459-0': {
    focus: { x: 0.56, y: 0.62 },
    status: 'include',
    difficulty: 'easy',
    title: 'An owl with a redesigned face',
    details: [
      'Look at the beak. The AI version adds a prominent blue-gray shape above a curved yellow lower section.',
      'The photograph has irregular feather markings. The AI version gives the forehead a tidier pattern of bright white spots.',
    ],
  },
  'comfy-1776562571616-0': {
    focus: { x: 0.6, y: 0.62 },
    status: 'include',
    difficulty: 'easy',
    title: 'What is actually in the pan?',
    details: [
      'The photograph contains crayfish with visible claws and thin legs. In the AI version, many of those parts become rounded red shapes.',
      'The garnish changes as well: the photograph has jagged-edged leaves, while the AI version adds broad, smooth leaves.',
    ],
  },
  'comfy-1776565330619-0': {
    focus: { x: 0.67, y: 0.35 },
    status: 'include',
    difficulty: 'medium',
    title: 'Trace the balcony rails',
    details: [
      'Follow the black metalwork across the balconies. The photograph repeats curled motifs; the AI version changes the curls and their connections.',
      'The window panes and the white ledges also shift. Repeating structures make it easier to compare small changes in this pair.',
    ],
  },
  'comfy-1776562287667-0': {
    focus: { x: 0.2, y: 0.63 },
    status: 'include',
    difficulty: 'easy',
    title: 'The insects change',
    details: [
      'The photograph shows ants with distinct bodies and legs on the mushroom stems. The AI version turns several of those insects into branching or dangling shapes.',
      'Look at the small mushroom between the taller ones: its flatter cap becomes a rounded knob in the AI image.',
    ],
  },
  'comfy-1776465656049-0': {
    focus: { x: 0.49, y: 0.47 },
    status: 'include',
    difficulty: 'easy',
    title: 'A face that gives this one away',
    details: [
      'The AI version replaces the chimpanzee’s mouth and nose with stacked, outlined shapes and pale dots near the chin.',
      'The leafy setting stays convincing in both images. In this pair, the face is more useful to inspect than the background.',
    ],
  },
  'comfy-1776488530851-0': {
    focus: { x: 0.5, y: 0.51 },
    status: 'include',
    difficulty: 'medium',
    title: 'Read the back of the phone',
    details: [
      'The photograph has a Samsung wordmark below the camera. The AI version substitutes a different string of letters and adds a small raised piece at the top edge.',
      'Compare the fingers wrapped around the phone: their overlap and the visible knuckle creases change in the AI version.',
    ],
  },
  'comfy-1776464882445-0': {
    focus: { x: 0.52, y: 0.73 },
    status: 'include',
    difficulty: 'medium',
    title: 'A tree replaces a tower',
    details: [
      'On the grassy ridge, the photograph has a small upright structure. The AI version replaces it with a bare tree.',
      'The fog and warm light remain plausible in both. This is a change to the scene, not a rule that foggy photographs are suspicious.',
    ],
  },
  'comfy-1776463656832-0': {
    focus: { x: 0.8, y: 0.2 },
    status: 'include',
    difficulty: 'hard',
    title: 'Check the building and the stairs',
    details: [
      'The AI version adds several bright circular details to the upper-right facade. Those circles are absent from the photograph.',
      'The people and handrails on the steps also change: the AI version adds a central rail and rearranges the figures.',
    ],
  },
  'comfy-1776497915937-0': {
    status: 'include',
    difficulty: 'hard',
    focus: { x: 0.72, y: 0.4 },
    title: 'Trace the dragonfly wings',
    details: [
      'Follow the wing above the striped tail. The photograph has a fine mesh of crossing veins. The AI version fans long, nearly straight lines out from the wing base.',
    ],
  },
  'comfy-1776581500175-0': {
    status: 'include',
    difficulty: 'medium',
    focus: { x: 0.25, y: 0.4 },
    title: 'Beyond the windsurf sail',
    details: [
      'Look across the water to the left of the sail. The photograph shows ripples all the way across. A horizontal structure with a row of supports spans the AI background.',
    ],
  },
  'comfy-1776593982828-0': {
    status: 'include',
    difficulty: 'hard',
    focus: { x: 0.5, y: 0.72 },
    title: 'Above the middle arch',
    details: [
      'Look just above the central arch. The photograph has a plain recessed panel beneath the small dome. The AI version fills the panel with a band of ornamental marks.',
    ],
  },
  'comfy-1776587743054-0': {
    status: 'include',
    difficulty: 'easy',
    focus: { x: 0.2, y: 0.43 },
    title: 'Follow the top of the fence',
    details: [
      'The wooden fence posts come to sharp points in the photograph. The AI version gives the posts flat tops at different heights, including the post beneath the outstretched hand.',
    ],
  },
  'comfy-1776760868493-0': {
    status: 'include',
    difficulty: 'easy',
    focus: { x: 0.6, y: 0.63 },
    title: 'Shapes on the reef',
    details: [
      'The photograph has upright red tubes with openings at their tips. Across the same part of the AI reef are flat, brightly colored discs with lines radiating from their centers.',
    ],
  },
  'comfy-1776509660741-0': {
    status: 'include',
    difficulty: 'easy',
    focus: { x: 0.7, y: 0.46 },
    title: 'Just below the bubbles',
    details: [
      'Look under the surface on the right. The photograph shows open water. The AI version adds a swimmer with two bright green fins.',
    ],
  },
  'comfy-1776580391144-0': {
    status: 'include',
    difficulty: 'medium',
    focus: { x: 0.2, y: 0.8 },
    title: 'Under the grille',
    details: [
      'The front plate in the photograph has a single small round mark. The AI version puts large blue characters on the plate and adds an upright chrome piece where it meets the bumper.',
    ],
  },
  'comfy-1776754802196-0': {
    status: 'include',
    difficulty: 'medium',
    focus: { x: 0.45, y: 0.66 },
    title: 'Look at the throwing arm',
    details: [
      'The sleeve below the white cuff has irregular gray patches in the photograph. The AI version replaces them with a smoother gray sleeve and narrow folds.',
    ],
  },
  'comfy-1776740302423-0': {
    status: 'include',
    difficulty: 'medium',
    focus: { x: 0.51, y: 0.43 },
    title: 'Across the bend in the river',
    details: [
      'Above the bend, the photograph has a dense group of pale rectangular buildings. In the AI version much of that same area becomes open land with scattered trees.',
    ],
  },
  'comfy-1776505716204-0': {
    status: 'include',
    difficulty: 'hard',
    focus: { x: 0.68, y: 0.74 },
    title: 'Inside the scooter basket',
    details: [
      'Look inside the front basket on the right. In the photograph an orange object shows through the mesh. The AI version adds an open hand holding a dark rectangular object over it.',
    ],
  },
  'comfy-1776756873058-0': {
    status: 'include',
    difficulty: 'medium',
    focus: { x: 0.63, y: 0.36 },
    title: "Under the dog's chin",
    details: [
      'The photograph shows a dark collar with small pale markings. On the AI dog the collar is blue, with a large gold-colored rectangular buckle at the front.',
    ],
  },
  'comfy-1776392374750-0': {
    status: 'exclude',
    title: 'Starling',
    details: [],
    reason: 'Near-identical pair at normal play size; weak standalone guessing cues.',
  },
  'comfy-1776392852180-0': {
    status: 'exclude',
    title: 'Tofu bowl',
    details: [],
    reason: 'Near-identical pair at normal play size; weak standalone guessing cues.',
  },
  'comfy-1776393877933-0': {
    status: 'exclude',
    title: 'Studio portrait',
    details: [],
    reason: 'Small cosmetic changes are not a satisfying standalone guessing challenge.',
  },
  'comfy-1776392647742-0': {
    status: 'exclude',
    title: 'White roof',
    details: [],
    reason: 'Near-identical structure at normal play size.',
  },
  'comfy-1776392510316-0': {
    status: 'exclude',
    title: 'Neon portrait',
    details: [],
    reason: 'Small cosmetic changes are not a satisfying standalone guessing challenge.',
  },
  'comfy-1776394556656-0': {
    status: 'exclude',
    title: 'Two people and a phone',
    details: [],
    reason: 'Near-identical scene at normal play size.',
  },
  'comfy-1776392579098-0': {
    status: 'exclude',
    title: 'Mountain village',
    details: [],
    reason: 'Near-identical scene at normal play size.',
  },
};

// Offline demo copies retain the same editorial notes when an unavailable
// full-dataset entry already owns the original ID in a fresh checkout.
for (const [id, review] of Object.entries(DAILY_REVIEWS)) {
  if (review.status === 'include') DAILY_REVIEWS[`demo-${id}`] = review;
}

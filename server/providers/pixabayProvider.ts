import type { ImagePair, ImageCategory, Difficulty } from '../../shared/types';
import type { PairProvider } from './imageProvider';

interface PixabayHit {
  id: number;
  webformatURL: string;
  largeImageURL: string;
  tags: string;
}

interface PixabayResponse {
  totalHits: number;
  hits: PixabayHit[];
}

// Queries matched to the categories used throughout the app
const REAL_QUERIES: Array<{ query: string; category: ImageCategory }> = [
  { query: 'landscape mountain', category: 'landscape' },
  { query: 'street city photography', category: 'urban' },
  { query: 'wildlife animal', category: 'animals' },
  { query: 'architecture building', category: 'architecture' },
  { query: 'portrait person', category: 'portrait' },
  { query: 'forest nature', category: 'nature' },
  { query: 'food gourmet', category: 'food' },
];

export class PixabayProvider implements PairProvider {
  readonly name = 'Pixabay';

  private readonly baseUrl = 'https://pixabay.com/api/';

  constructor(private apiKey: string) {}

  isAvailable(): boolean {
    return this.apiKey.length > 0;
  }

  async getPairs(count: number): Promise<ImagePair[]> {
    const pairs: ImagePair[] = [];

    for (let i = 0; i < count; i++) {
      const { query, category } = REAL_QUERIES[i % REAL_QUERIES.length];

      try {
        // Fetch two distinct random photos for each pair slot.
        // Pixabay returns up to 200 per page; we randomise the page to vary results.
        const page = Math.floor(Math.random() * 5) + 1;
        const photos = await this.fetchPhotos(query, page, 10);

        if (photos.length < 2) {
          console.warn(`[pixabay] Not enough results for query "${query}", skipping pair ${i}`);
          continue;
        }

        // Pick two non-identical photos from the batch
        const shuffled = photos.sort(() => Math.random() - 0.5);
        const realPhoto = shuffled[0];
        const secondPhoto = shuffled[1];

        pairs.push({
          id: `pixabay-${realPhoto.id}-${secondPhoto.id}`,
          realImageUrl: realPhoto.largeImageURL,
          aiImageUrl: secondPhoto.largeImageURL, // placeholder — real AI url comes from Replicate
          category,
          difficulty: this.assignDifficulty(i, count),
          isAiActuallyGenerated: false,
        });
      } catch (err) {
        console.warn(`[pixabay] Failed to fetch pair ${i}:`, err);
      }
    }

    return pairs;
  }

  /**
   * Fetch a single real photo URL for a given category.
   * Used by ReplicateProvider to source the "real" half of each pair.
   */
  async fetchRealPhotoUrl(category: ImageCategory): Promise<string> {
    const queryMap: Record<ImageCategory, string> = {
      landscape: 'mountain landscape',
      portrait: 'portrait photography',
      architecture: 'modern architecture',
      nature: 'forest nature',
      food: 'gourmet food',
      animals: 'wildlife animal',
      urban: 'city street',
      abstract: 'abstract texture',
    };

    const query = queryMap[category];
    const page = Math.floor(Math.random() * 5) + 1;
    const photos = await this.fetchPhotos(query, page, 5);

    if (!photos.length) {
      throw new Error(`[pixabay] No results for category "${category}"`);
    }

    const photo = photos[Math.floor(Math.random() * photos.length)];
    return photo.largeImageURL;
  }

  private async fetchPhotos(query: string, page: number, perPage: number): Promise<PixabayHit[]> {
    const params = new URLSearchParams({
      key: this.apiKey,
      q: query,
      image_type: 'photo',
      orientation: 'horizontal',
      per_page: String(perPage),
      page: String(page),
      safesearch: 'true',
    });

    const res = await fetch(`${this.baseUrl}?${params}`);

    if (!res.ok) {
      throw new Error(`Pixabay API error: ${res.status} ${res.statusText}`);
    }

    const data = (await res.json()) as PixabayResponse;
    return data.hits;
  }

  private assignDifficulty(index: number, total: number): Difficulty {
    const ratio = index / total;
    if (ratio < 0.33) return 'easy';
    if (ratio < 0.66) return 'medium';
    return 'hard';
  }
}

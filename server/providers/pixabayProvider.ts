import type { ImagePair, ImageCategory, Difficulty, PixabayMeta } from '../../shared/types';
import type { PairProvider } from './imageProvider';

interface PixabayHit {
  id: number;
  webformatURL: string;
  largeImageURL: string;
  tags: string;
  user: string;
  user_id: number;
  pageURL: string;
}

interface PixabayResponse {
  totalHits: number;
  hits: PixabayHit[];
}

export interface RealPhotoResult {
  url: string;
  meta: PixabayMeta;
}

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
  private usedIds = new Set<number>();

  constructor(private apiKey: string) {}

  setUsedIds(ids: Set<number>): void {
    this.usedIds = new Set(ids);
  }

  markUsed(id: number): void {
    this.usedIds.add(id);
  }

  isAvailable(): boolean {
    return this.apiKey.length > 0;
  }

  async getPairs(count: number): Promise<ImagePair[]> {
    const pairs: ImagePair[] = [];

    for (let i = 0; i < count; i++) {
      const { query, category } = REAL_QUERIES[i % REAL_QUERIES.length];

      try {
        const page = Math.floor(Math.random() * 5) + 1;
        const photos = await this.fetchPhotos(query, page, 20);
        const unused = photos.filter((p) => !this.usedIds.has(p.id));

        if (unused.length < 2) {
          console.warn(`[pixabay] Not enough unused results for query "${query}", skipping pair ${i}`);
          continue;
        }

        const shuffled = unused.sort(() => Math.random() - 0.5);
        const realPhoto = shuffled[0];
        const secondPhoto = shuffled[1];

        this.usedIds.add(realPhoto.id);

        pairs.push({
          id: `pixabay-${realPhoto.id}-${secondPhoto.id}`,
          realImageUrl: realPhoto.largeImageURL,
          aiImageUrl: secondPhoto.largeImageURL,
          category,
          difficulty: this.assignDifficulty(i, count),
          isAiActuallyGenerated: false,
          pixabayMeta: this.buildMeta(realPhoto),
        });
      } catch (err) {
        console.warn(`[pixabay] Failed to fetch pair ${i}:`, err);
      }
    }

    return pairs;
  }

  async fetchRealPhoto(category: ImageCategory): Promise<RealPhotoResult> {
    const queryMap: Record<ImageCategory, string> = {
      landscape:    'mountain landscape',
      portrait:     'portrait photography',
      architecture: 'modern architecture',
      nature:       'forest nature',
      food:         'gourmet food',
      animals:      'wildlife animal',
      urban:        'city street',
      sports:       'sports athlete action',
      travel:       'travel landmark',
      street:       'street photography candid',
      weather:      'storm lightning weather',
      underwater:   'underwater ocean diving',
      aerial:       'aerial drone view',
      night:        'night city lights',
      fashion:      'fashion model style',
      macro:        'macro close-up detail',
    };

    const query = queryMap[category];

    // Try multiple pages to find an unused photo
    for (let attempt = 0; attempt < 5; attempt++) {
      const page = Math.floor(Math.random() * 10) + 1;
      const photos = await this.fetchPhotos(query, page, 20);
      const unused = photos.filter((p) => !this.usedIds.has(p.id));

      if (unused.length > 0) {
        const photo = unused[Math.floor(Math.random() * unused.length)];
        this.usedIds.add(photo.id);
        return { url: photo.largeImageURL, meta: this.buildMeta(photo) };
      }
    }

    throw new Error(`[pixabay] No unused photos found for category "${category}" after 5 attempts`);
  }

  /** @deprecated Use fetchRealPhoto instead */
  async fetchRealPhotoUrl(category: ImageCategory): Promise<string> {
    const result = await this.fetchRealPhoto(category);
    return result.url;
  }

  private buildMeta(hit: PixabayHit): PixabayMeta {
    return {
      pixabayId: hit.id,
      photographer: hit.user,
      photographerUrl: `https://pixabay.com/users/${hit.user}-${hit.user_id}/`,
      pageURL: hit.pageURL,
      tags: hit.tags,
    };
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

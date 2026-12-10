export type BackgroundAssetKey =
  | 'foyer'
  | 'living'
  | 'kitchen'
  | 'bedroom'
  | 'library'
  | 'bathroom'
  | 'balcony'
  | 'storage'
  | 'boiler'
  | 'ritual'
  | 'graveyard'
  | 'chapel'
  | 'crypt'
  | 'belltower'
  | 'catacombs';

export const BACKGROUND_ASSET_PATHS: Record<BackgroundAssetKey, string> = {
  foyer: '/assets/aistudio/bg_foyer_d8f6fb37.jpg',
  living: '/assets/aistudio/bg_living_8b356ee3.jpg',
  kitchen: '/assets/aistudio/bg_kitchen_ae63ebbe.jpg',
  bedroom: '/assets/aistudio/bg_bedroom_a1ec7e84.jpg',
  library: '/assets/aistudio/bg_library_50d1a834.jpg',
  bathroom: '/assets/aistudio/bg_bathroom_265fc0ea.jpg',
  balcony: '/assets/aistudio/bg_balcony_342c615e.jpg',
  storage: '/assets/aistudio/bg_storage_d347f897.jpg',
  boiler: '/assets/aistudio/bg_boiler_9241a0d5.jpg',
  ritual: '/assets/aistudio/bg_ritual_5a350bb2.jpg',
  graveyard: '/assets/aistudio/bg_graveyard_f07c3298.jpg',
  chapel: '/assets/aistudio/bg_chapel_58012e43.jpg',
  crypt: '/assets/aistudio/bg_crypt_8b1cc780.jpg',
  belltower: '/assets/aistudio/bg_belltower_5c5b7833.jpg',
  catacombs: '/assets/aistudio/bg_catacombs_4e8d27c7.jpg',
};

export const ROOM_BACKGROUND_MAP: Record<string, BackgroundAssetKey> = {
  // Explicit 15 aliases
  foyer: 'foyer',
  living: 'living',
  kitchen: 'kitchen',
  bedroom: 'bedroom',
  library: 'library',
  bathroom: 'bathroom',
  balcony: 'balcony',
  storage: 'storage',
  boiler: 'boiler',
  ritual: 'ritual',
  graveyard: 'graveyard',
  chapel: 'chapel',
  crypt: 'crypt',
  belltower: 'belltower',
  catacombs: 'catacombs',

  // Full 34-room mansion & catacomb mappings
  dining_room: 'living',
  living_room: 'living',
  ground_east_hall: 'foyer',
  parlor_archive: 'library',
  upper_hall: 'foyer',
  upper_west_wing: 'foyer',
  bedroom_1: 'bedroom',
  bedroom_2: 'bedroom',
  bedroom_3: 'bedroom',
  basement_storage: 'storage',
  boiler_room: 'boiler',
  ritual_chamber: 'ritual',
  west_veranda: 'balcony',
  graveyard_entrance: 'graveyard',
  graveyard_path: 'graveyard',
  graveyard_shed: 'storage',
  bell_tower_base: 'belltower',
  bell_tower_top: 'belltower',
  west_crypt_hall: 'crypt',
  catacomb_entry: 'catacombs',
  catacomb_flooded_west: 'catacombs',
  catacomb_spike_vault: 'catacombs',
  catacomb_abyss_bridge: 'catacombs',
  catacomb_crossroads: 'catacombs',
  catacomb_bone_tunnel: 'crypt',
  catacomb_flooded_east: 'catacombs',
  catacomb_rune_hall: 'crypt',
  catacomb_sanctum: 'ritual',
};

export const GHOST_ASSET_PATH = '/assets/aistudio/ghost_8546e740.png';

export class AssetManager {
  public readonly backgrounds: Partial<Record<BackgroundAssetKey, HTMLImageElement>> = {};
  public ghostImage: HTMLImageElement | null = null;
  public readonly totalCount: number;
  public loadedCount = 0;
  public ready = false;
  public hasError = false;
  private destroyed = false;

  constructor(onProgress?: () => void) {
    const entries = Object.entries(BACKGROUND_ASSET_PATHS) as [BackgroundAssetKey, string][];
    this.totalCount = entries.length + 1;

    const recordLoad = (failed: boolean) => {
      if (this.destroyed) return;
      if (failed) {
        this.hasError = true;
      }
      this.loadedCount += 1;
      if (this.loadedCount >= this.totalCount) {
        this.ready = true;
      }
      onProgress?.();
    };

    for (const [key, src] of entries) {
      const img = new Image();
      img.decoding = 'async';

      const markDone = (failed: boolean) => {
        img.onload = null;
        img.onerror = null;
        if (!failed && !this.destroyed) {
          this.backgrounds[key] = img;
        }
        recordLoad(failed);
      };

      img.onload = () => markDone(false);
      img.onerror = () => markDone(true);
      img.src = src;
    }

    const ghostImg = new Image();
    ghostImg.decoding = 'async';
    const markGhostDone = (failed: boolean) => {
      ghostImg.onload = null;
      ghostImg.onerror = null;
      if (!failed && !this.destroyed) {
        this.ghostImage = ghostImg;
      }
      recordLoad(failed);
    };
    ghostImg.onload = () => markGhostDone(false);
    ghostImg.onerror = () => markGhostDone(true);
    ghostImg.src = GHOST_ASSET_PATH;
  }

  public getRoomBackground(roomId: string, fallbackKey?: BackgroundAssetKey): HTMLImageElement | null {
    const mappedKey = ROOM_BACKGROUND_MAP[roomId] ?? fallbackKey;
    if (!mappedKey) return null;
    const img = this.backgrounds[mappedKey];
    if (!img || !img.complete || img.naturalWidth === 0) return null;
    return img;
  }

  public destroy(): void {
    this.destroyed = true;
    for (const key of Object.keys(this.backgrounds) as BackgroundAssetKey[]) {
      const img = this.backgrounds[key];
      if (img) {
        img.onload = null;
        img.onerror = null;
      }
      delete this.backgrounds[key];
    }
    if (this.ghostImage) {
      this.ghostImage.onload = null;
      this.ghostImage.onerror = null;
      this.ghostImage = null;
    }
  }
}

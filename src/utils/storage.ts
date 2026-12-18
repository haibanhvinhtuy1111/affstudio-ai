import type {
  AppSettings,
  BatchJob,
  ChannelItem,
  CharacterPreset,
  ProductItem,
  StudioProject,
} from '../types/studio';
import {
  DEFAULT_SETTINGS,
  DEMO_CHANNELS,
  DEMO_CHARACTERS,
  DEMO_PRODUCTS,
  createProjectFromProduct,
} from '../data/presets';

const STORAGE_KEY = 'affstudio_state_v1';
const DB_NAME = 'AffStudioMediaDB';
const MEDIA_STORE = 'mediaBlobs';

export interface PersistedState {
  products: ProductItem[];
  characters: CharacterPreset[];
  activeProject: StudioProject;
  channels: ChannelItem[];
  settings: AppSettings;
  batchJobs: Omit<BatchJob, 'outputUrl'>[];
}

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(MEDIA_STORE)) {
        db.createObjectStore(MEDIA_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveMediaBlob(key: string, blob: Blob): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, 'readwrite');
      tx.objectStore(MEDIA_STORE).put(blob, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Graceful fallback when IndexedDB is restricted
  }
}

export async function loadMediaBlob(key: string): Promise<Blob | null> {
  try {
    const db = await openMediaDb();
    return await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, 'readonly');
      const req = tx.objectStore(MEDIA_STORE).get(key);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function loadInitialState(): {
  products: ProductItem[];
  characters: CharacterPreset[];
  activeProject: StudioProject;
  channels: ChannelItem[];
  settings: AppSettings;
  batchJobs: BatchJob[];
} {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      const products =
        Array.isArray(parsed.products) && parsed.products.length > 0
          ? parsed.products
          : DEMO_PRODUCTS;
      const characters =
        Array.isArray(parsed.characters) && parsed.characters.length > 0
          ? parsed.characters
          : DEMO_CHARACTERS;
      const channels =
        Array.isArray(parsed.channels) && parsed.channels.length > 0
          ? parsed.channels
          : DEMO_CHANNELS;
      const settings: AppSettings = {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings || {}),
      };
      const activeProject =
        parsed.activeProject && Array.isArray(parsed.activeProject.scenes)
          ? parsed.activeProject
          : createProjectFromProduct(products[0], characters[0], 'taphoa-pip', 0);
      const batchJobs: BatchJob[] = Array.isArray(parsed.batchJobs)
        ? parsed.batchJobs.map((j) => ({
            ...j,
            status: j.status === 'rendering' ? 'queued' : j.status,
          }))
        : [];
      return { products, characters, activeProject, channels, settings, batchJobs };
    }
  } catch {
    // Corrupted cache fallback
  }

  return {
    products: DEMO_PRODUCTS,
    characters: DEMO_CHARACTERS,
    activeProject: createProjectFromProduct(DEMO_PRODUCTS[0], DEMO_CHARACTERS[0], 'taphoa-pip', 0),
    channels: DEMO_CHANNELS,
    settings: DEFAULT_SETTINGS,
    batchJobs: [],
  };
}

export function persistState(state: {
  products: ProductItem[];
  characters: CharacterPreset[];
  activeProject: StudioProject;
  channels: ChannelItem[];
  settings: AppSettings;
  batchJobs: BatchJob[];
}): void {
  try {
    const serializable: PersistedState = {
      products: state.products,
      characters: state.characters,
      activeProject: {
        ...state.activeProject,
        audio: {
          ...state.activeProject.audio,
          // Avoid blowing localStorage quota with giant blob URLs
          generatedAudioUrl: state.activeProject.audio.generatedAudioUrl?.startsWith('blob:')
            ? undefined
            : state.activeProject.audio.generatedAudioUrl,
        },
      },
      channels: state.channels,
      settings: state.settings,
      batchJobs: state.batchJobs.slice(0, 40).map(({ outputUrl: _omit, ...rest }) => rest),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable));
  } catch {
    // Quota guard when user uploads huge inline base64 images
  }
}

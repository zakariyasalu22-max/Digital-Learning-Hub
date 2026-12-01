import { LessonContent, OfflineLessonPackage } from '../types/hub';

const DB_NAME = 'dlh_offline_v1';
const STORE_NAME = 'lessons';
const QUICK_STORE_NAME = 'quick_cache';
const AUDIO_STORE_NAME = 'audio_cache';
const DB_VERSION = 3;

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Offline storage is unavailable in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(QUICK_STORE_NAME)) {
        db.createObjectStore(QUICK_STORE_NAME, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(AUDIO_STORE_NAME)) {
        db.createObjectStore(AUDIO_STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Could not open offline database.'));
  });
}

export function offlinePackageKey(
  courseId: string,
  level: string,
  moduleIndex: number,
  lessonIndex: number,
  uiLang: string
): string {
  return `${courseId}:${level}:${moduleIndex}:${lessonIndex}:${uiLang}`;
}

export async function saveQuickLesson(lesson: LessonContent): Promise<void> {
  if (!lesson.verified) return;
  try {
    const db = await openOfflineDb();
    const key = offlinePackageKey(
      lesson.courseId,
      lesson.level,
      lesson.moduleIndex,
      lesson.lessonIndex,
      lesson.uiLang
    );
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(QUICK_STORE_NAME, 'readwrite');
      tx.objectStore(QUICK_STORE_NAME).put({
        key,
        lesson,
        cachedAt: Date.now(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Best-effort browser cache
  }
}

export async function getQuickLesson(key: string): Promise<LessonContent | null> {
  try {
    const db = await openOfflineDb();
    if (!db.objectStoreNames.contains(QUICK_STORE_NAME)) return null;
    return await new Promise((resolve) => {
      const tx = db.transaction(QUICK_STORE_NAME, 'readonly');
      const req = tx.objectStore(QUICK_STORE_NAME).get(key);
      req.onsuccess = () => {
        const res = req.result as { lesson?: LessonContent } | undefined;
        resolve(res?.lesson?.verified ? res.lesson : null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function saveOfflineLesson(pkg: OfflineLessonPackage): Promise<void> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(pkg);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save lesson offline.'));
  });
}

export async function getOfflineLesson(key: string): Promise<OfflineLessonPackage | null> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as OfflineLessonPackage) || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function listOfflineLessons(): Promise<OfflineLessonPackage[]> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const items = (req.result as OfflineLessonPackage[]) || [];
        items.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
        resolve(items);
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function deleteOfflineLesson(key: string): Promise<void> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to remove offline item.'));
  });
}

export async function clearAllOfflineLessons(): Promise<void> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to clear offline storage.'));
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function audioSegmentCacheKey(
  courseId: string,
  level: string,
  moduleIndex: number,
  lessonIndex: number,
  audioLang: string,
  segmentIdx: number
): string {
  return `${courseId}:${level}:${moduleIndex}:${lessonIndex}:${audioLang}:${segmentIdx}`;
}

export async function isValidAudioBlob(blob?: Blob | null, requireWav = false): Promise<boolean> {
  if (!blob || blob.size <= 256) return false;
  try {
    const header = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
    if (header.length < 12) return false;
    const isRiffWav =
      header[0] === 0x52 && // R
      header[1] === 0x49 && // I
      header[2] === 0x46 && // F
      header[3] === 0x46 && // F
      header[8] === 0x57 && // W
      header[9] === 0x41 && // A
      header[10] === 0x56 && // V
      header[11] === 0x45; // E
    if (isRiffWav) return true;
    if (requireWav) return false;
    const isId3 = header[0] === 0x49 && header[1] === 0x44 && header[2] === 0x33;
    const isMp3Sync = header[0] === 0xff && (header[1] & 0xe0) === 0xe0;
    const isOgg = header[0] === 0x4f && header[1] === 0x67 && header[2] === 0x67 && header[3] === 0x53;
    return isId3 || isMp3Sync || isOgg;
  } catch {
    return false;
  }
}

export async function deleteCachedAudioBlob(key: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    if (!db.objectStoreNames.contains(AUDIO_STORE_NAME)) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite');
      tx.objectStore(AUDIO_STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Best-effort cleanup
  }
}

export async function getCachedAudioBlob(key: string): Promise<Blob | null> {
  try {
    const db = await openOfflineDb();
    if (!db.objectStoreNames.contains(AUDIO_STORE_NAME)) return null;
    const blob = await new Promise<Blob | null>((resolve) => {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readonly');
      const req = tx.objectStore(AUDIO_STORE_NAME).get(key);
      req.onsuccess = () => {
        const res = req.result as { blob?: Blob } | undefined;
        resolve(res?.blob || null);
      };
      req.onerror = () => resolve(null);
    });
    if (!blob) return null;
    const isMalayalamKey = key.includes(':ml:');
    const valid = await isValidAudioBlob(blob, isMalayalamKey);
    if (!valid) {
      await deleteCachedAudioBlob(key);
      return null;
    }
    return blob;
  } catch {
    return null;
  }
}

export async function saveCachedAudioBlob(key: string, blob: Blob): Promise<void> {
  const isMalayalamKey = key.includes(':ml:');
  if (!(await isValidAudioBlob(blob, isMalayalamKey))) return;
  try {
    const db = await openOfflineDb();
    if (!db.objectStoreNames.contains(AUDIO_STORE_NAME)) return;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite');
      tx.objectStore(AUDIO_STORE_NAME).put({
        key,
        blob,
        cachedAt: Date.now(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Best-effort browser cache
  }
}

export async function purgeBrokenMalayalamAudioCache(): Promise<void> {
  try {
    const db = await openOfflineDb();
    if (db.objectStoreNames.contains(AUDIO_STORE_NAME)) {
      const entries = await new Promise<{ key: string; blob?: Blob }[]>((resolve) => {
        const tx = db.transaction(AUDIO_STORE_NAME, 'readonly');
        const req = tx.objectStore(AUDIO_STORE_NAME).getAll();
        req.onsuccess = () => resolve((req.result as { key: string; blob?: Blob }[]) || []);
        req.onerror = () => resolve([]);
      });
      for (const entry of entries) {
        if (!entry?.key?.includes(':ml:')) continue;
        const ok = await isValidAudioBlob(entry.blob, true);
        if (!ok) {
          await deleteCachedAudioBlob(entry.key);
        }
      }
    }
    if (db.objectStoreNames.contains(STORE_NAME)) {
      const pkgs = await new Promise<OfflineLessonPackage[]>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).getAll();
        req.onsuccess = () => resolve((req.result as OfflineLessonPackage[]) || []);
        req.onerror = () => resolve([]);
      });
      for (const pkg of pkgs) {
        if (pkg?.uiLang === 'ml' && pkg.audioBlob) {
          const ok = await isValidAudioBlob(pkg.audioBlob, true);
          if (!ok) {
            await saveOfflineLesson({ ...pkg, audioBlob: null }).catch(() => {});
          }
        }
      }
    }
  } catch {
    // Best-effort cleanup
  }
}


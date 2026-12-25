import { TOTAL_NUTS } from './Economy.js';

export const SAVE_KEY = 'findik_dagi_save_v1';
const IDB_NAME = 'findik_dagi_audio_db';
const IDB_STORE = 'custom_audio';
const IDB_KEY = 'shout_clip';

export function createDefaultState() {
  return {
    version: 1,
    money: 0,
    bagRaw: 0,
    bagLevel: 0,
    kernels: 0,
    mountainRemaining: TOTAL_NUTS,
    totalCracked: 0,
    totalEarned: 0,
    playTimeSec: 0,
    ownedTools: ['wood_hammer'],
    activeTool: 'wood_hammer',
    upgrades: {},
    machines: [],
    nextMachineId: 1,
    milestonesReached: [],
    onboardingDone: false,
    onboardingStep: 0,
    victoryShown: false,
    settings: {
      quality: 'high', // 'high' | 'medium' | 'mobile'
      masterVol: 0.85,
      sfxVol: 0.85,
      voiceVol: 0.9,
      shoutEnabled: true
    }
  };
}

export function hasSavedGame() {
  try {
    return Boolean(localStorage.getItem(SAVE_KEY));
  } catch {
    return false;
  }
}

export function sanitizeState(raw) {
  const def = createDefaultState();
  if (!raw || typeof raw !== 'object') return def;

  const s = {
    ...def,
    ...raw,
    upgrades: raw.upgrades && typeof raw.upgrades === 'object' ? { ...raw.upgrades } : {},
    ownedTools: Array.isArray(raw.ownedTools) && raw.ownedTools.length ? [...new Set(['wood_hammer', ...raw.ownedTools])] : ['wood_hammer'],
    milestonesReached: Array.isArray(raw.milestonesReached) ? [...new Set(raw.milestonesReached)] : [],
    settings: {
      ...def.settings,
      ...(raw.settings && typeof raw.settings === 'object' ? raw.settings : {})
    },
    machines: Array.isArray(raw.machines)
      ? raw.machines
          .filter(m => m && typeof m.type === 'string')
          .map((m, idx) => ({
            id: Number.isFinite(m.id) ? m.id : idx + 1,
            type: m.type,
            x: Number.isFinite(m.x) ? m.x : 0,
            z: Number.isFinite(m.z) ? m.z : 10,
            rotation: Number.isFinite(m.rotation) ? m.rotation : 0,
            hopperRaw: Math.max(0, Math.floor(Number(m.hopperRaw) || 0)),
            tableRaw: Math.max(0, Math.floor(Number(m.tableRaw) || 0)),
            workerCount: Math.max(0, Math.floor(Number(m.workerCount) || 0)),
            totalCracked: Math.max(0, Math.floor(Number(m.totalCracked) || 0))
          }))
      : []
  };

  s.money = Math.max(0, Math.floor(Number(s.money) || 0));
  s.bagRaw = Math.max(0, Math.floor(Number(s.bagRaw) || 0));
  s.bagLevel = Math.max(0, Math.min(6, Math.floor(Number(s.bagLevel) || 0)));
  s.kernels = Math.max(0, Math.floor(Number(s.kernels) || 0));
  s.totalCracked = Math.max(0, Math.min(TOTAL_NUTS, Math.floor(Number(s.totalCracked) || 0)));
  s.totalEarned = Math.max(0, Math.floor(Number(s.totalEarned) || 0));
  s.playTimeSec = Math.max(0, Number(s.playTimeSec) || 0);
  s.nextMachineId = Math.max(
    s.machines.reduce((acc, m) => Math.max(acc, m.id), 0) + 1,
    Math.floor(Number(s.nextMachineId) || 1)
  );

  // Enforce exact hazelnut conservation invariant
  const inMachines = s.machines.reduce((acc, m) => acc + (m.type === 'apprentice' ? m.tableRaw : m.hopperRaw), 0);
  s.mountainRemaining = Math.max(0, TOTAL_NUTS - s.bagRaw - inMachines - s.totalCracked);

  if (!s.ownedTools.includes(s.activeTool)) {
    s.activeTool = s.ownedTools[s.ownedTools.length - 1] || 'wood_hammer';
  }
  return s;
}

export function loadState() {
  try {
    const str = localStorage.getItem(SAVE_KEY);
    if (!str) return null;
    const parsed = JSON.parse(str);
    return sanitizeState(parsed);
  } catch {
    return null;
  }
}

export function saveState(state, extraWorkerRaw = 0) {
  try {
    const payload = {
      version: 1,
      money: Math.floor(state.money),
      bagRaw: Math.floor(state.bagRaw + Math.max(0, Math.floor(extraWorkerRaw))),
      bagLevel: state.bagLevel,
      kernels: Math.floor(state.kernels),
      mountainRemaining: Math.floor(state.mountainRemaining),
      totalCracked: Math.floor(state.totalCracked),
      totalEarned: Math.floor(state.totalEarned),
      playTimeSec: Math.floor(state.playTimeSec),
      ownedTools: state.ownedTools,
      activeTool: state.activeTool,
      upgrades: state.upgrades,
      machines: state.machines.map(m => ({
        id: m.id,
        type: m.type,
        x: Number(m.x.toFixed(2)),
        z: Number(m.z.toFixed(2)),
        rotation: Number((m.rotation || 0).toFixed(3)),
        hopperRaw: Math.floor(m.hopperRaw || 0),
        tableRaw: Math.floor(m.tableRaw || 0),
        workerCount: Math.floor(m.workerCount || 0),
        totalCracked: Math.floor(m.totalCracked || 0)
      })),
      nextMachineId: state.nextMachineId,
      milestonesReached: state.milestonesReached,
      onboardingDone: Boolean(state.onboardingDone),
      onboardingStep: state.onboardingStep || 0,
      victoryShown: Boolean(state.victoryShown),
      settings: state.settings
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function resetSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // ignore
  }
}

export function exportSaveString(state, extraWorkerRaw = 0) {
  const payload = {
    ...state,
    bagRaw: Math.floor(state.bagRaw + Math.max(0, Math.floor(extraWorkerRaw)))
  };
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

export function importSaveString(encoded) {
  try {
    const clean = String(encoded || '').trim();
    if (!clean) return null;
    const bin = atob(clean);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json);
    return sanitizeState(parsed);
  } catch {
    return null;
  }
}

// IndexedDB storage for custom "Haydin yöğmiyiciler!" voice clip
function openAudioDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveCustomShoutBlob(blob) {
  try {
    const db = await openAudioDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(blob, IDB_KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return false;
  }
}

export async function loadCustomShoutBlob() {
  try {
    const db = await openAudioDB();
    return new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function clearCustomShoutBlob() {
  try {
    const db = await openAudioDB();
    return new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(IDB_KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

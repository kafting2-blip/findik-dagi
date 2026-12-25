export const TOTAL_HAZELNUTS = 1_000_000_000;
export const SAVE_KEY = 'findik_dagi_save_v1';

export type ToolId =
  | 'tokmak'
  | 'demir_cekic'
  | 'balyoz'
  | 'el_degirmeni'
  | 'havali_cekic'
  | 'sirt_patozu'
  | 'plazma_kirici';

export interface HandheldToolDef {
  id: ToolId;
  name: string;
  shortName: string;
  price: number;
  crackPower: number; // per hit (for swing tools)
  ratePerSec: number; // hits/sec or continuous crack/sec
  directMountain: boolean; // if true, primary action cracks mountain directly!
  twoHanded: boolean;
  isContinuous: boolean;
  badge: string;
  description: string;
  color: string;
}

export const HANDHELD_TOOLS: HandheldToolDef[] = [
  {
    id: 'tokmak',
    name: 'Taş & Gürgen Tokmak',
    shortName: 'Tokmak',
    price: 0,
    crackPower: 1,
    ratePerSec: 2.6,
    directMountain: false,
    twoHanded: false,
    isContinuous: false,
    badge: 'Başlangıç',
    description: 'Dağdan çuvala fındık doldur, kütük örse gelip tek tek kır. Karadeniz usulü başlangıç!',
    color: '#9e754a',
  },
  {
    id: 'demir_cekic',
    name: 'Demir Çekiç',
    shortName: 'Çekiç',
    price: 25,
    crackPower: 3,
    ratePerSec: 3.1,
    directMountain: false,
    twoHanded: false,
    isContinuous: false,
    badge: 'Hızlı',
    description: 'Dövme demir başlıklı sağlam çekiç. Her vuruşta 3 fındığı birden kütük örste parçalar.',
    color: '#6e7b8b',
  },
  {
    id: 'balyoz',
    name: 'Çift Başlı Balyoz',
    shortName: 'Balyoz',
    price: 180,
    crackPower: 12,
    ratePerSec: 2.4,
    directMountain: false,
    twoHanded: true,
    isContinuous: false,
    badge: 'Güçlü',
    description: 'İki elle savrulan ağır balyoz! Örse her indiğinde 12 fındık birden açılır.',
    color: '#525b66',
  },
  {
    id: 'el_degirmeni',
    name: 'Kollu El Değirmeni',
    shortName: 'Değirmen',
    price: 950,
    crackPower: 1,
    ratePerSec: 45,
    directMountain: true,
    twoHanded: true,
    isContinuous: true,
    badge: 'Doğrudan Kırma',
    description: 'Kolu çevirerek hem örste hem doğrudan fındık dağında saniyede 45 fındık kır!',
    color: '#c97b2c',
  },
  {
    id: 'havali_cekic',
    name: 'Havalı Çekiç (Pnömatik)',
    shortName: 'Havalı Çekiç',
    price: 4_500,
    crackPower: 1,
    ratePerSec: 250,
    directMountain: true,
    twoHanded: true,
    isContinuous: true,
    badge: 'Pnömatik',
    description: 'Basınçlı hava gücüyle dağı titrete titrete doğrudan saniyede 250 fındık kırar!',
    color: '#d9483b',
  },
  {
    id: 'sirt_patozu',
    name: 'Motorlu Sırt Patozu',
    shortName: 'Sırt Patozu',
    price: 28_000,
    crackPower: 1,
    ratePerSec: 1_800,
    directMountain: true,
    twoHanded: true,
    isContinuous: true,
    badge: 'Motorlu',
    description: 'Elde taşınan vakumlu dizel patoz. Fındık dağına daya, saniyede 1.800 fındığı yut!',
    color: '#2e8b57',
  },
  {
    id: 'plazma_kirici',
    name: 'Karadeniz Plazma Kırıcı',
    shortName: 'Plazma Kırıcı',
    price: 250_000,
    crackPower: 1,
    ratePerSec: 18_000,
    directMountain: true,
    twoHanded: true,
    isContinuous: true,
    badge: 'Efsanevi',
    description: 'Harman yerinin mühendislik harikası! Tek dokunuşla kabukları ayırıp saniyede 18.000 iç çıkarır.',
    color: '#00c4d4',
  },
];

export type AutomationType =
  | 'cirak'
  | 'kirma_makinesi'
  | 'harman_patozu'
  | 'kavurma_unitesi'
  | 'findik_fabrikasi'
  | 'cikolata_tesisi';

export interface AutomationDef {
  type: AutomationType;
  name: string;
  price: number;
  costScaling: number;
  crackPerSec: number;
  hopperCapacity: number; // for cirak: table pile capacity
  workerCost: number; // 0 for cirak (already walks itself!)
  workerCarryCap: number; // how many raw nuts carrier brings per trip
  workerSpeed: number; // m/s
  valueBonus: number; // multiplier bonus applied to kernels cracked by this unit
  footprintRadius: number;
  isApprentice: boolean;
  description: string;
  accentColor: string;
}

export const AUTOMATION_DEFS: AutomationDef[] = [
  {
    type: 'cirak',
    name: 'Çırak ve Masası',
    price: 120,
    costScaling: 1.22,
    crackPerSec: 8,
    hopperCapacity: 60,
    workerCost: 0,
    workerCarryCap: 60,
    workerSpeed: 3.6,
    valueBonus: 1.0,
    footprintRadius: 1.45,
    isApprentice: true,
    description: 'Kendi masasıyla yerleşir. Dağa yürür, çuvala fındık doldurur, masasına dönüp kırar!',
    accentColor: '#d9903d',
  },
  {
    type: 'kirma_makinesi',
    name: 'Mekanik Kırma Makinesi',
    price: 650,
    costScaling: 1.18,
    crackPerSec: 55,
    hopperCapacity: 400,
    workerCost: 350,
    workerCarryCap: 150,
    workerSpeed: 3.8,
    valueBonus: 1.15,
    footprintRadius: 1.65,
    isApprentice: false,
    description: 'Deposuna fındık koyunca çalışır, bitince durur! Başındaki işçiyi tutarsan dağdan taşır.',
    accentColor: '#4e7ea8',
  },
  {
    type: 'harman_patozu',
    name: 'Harman Patozu',
    price: 4_200,
    costScaling: 1.18,
    crackPerSec: 420,
    hopperCapacity: 2_800,
    workerCost: 1_800,
    workerCarryCap: 950,
    workerSpeed: 4.1,
    valueBonus: 1.35,
    footprintRadius: 2.05,
    isApprentice: false,
    description: 'Dev dizel patoz. El arabasıyla taşıyıcı işçi tutarak harman yerini şenlendir!',
    accentColor: '#3a8c57',
  },
  {
    type: 'kavurma_unitesi',
    name: 'Otomatik Kavurma Ünitesi',
    price: 26_000,
    costScaling: 1.18,
    crackPerSec: 2_600,
    hopperCapacity: 18_000,
    workerCost: 9_500,
    workerCarryCap: 5_500,
    workerSpeed: 4.4,
    valueBonus: 1.85,
    footprintRadius: 2.35,
    isApprentice: false,
    description: 'Kırıp taze kavurur! İç fındıkları 1.85x daha değerli hale getirir.',
    accentColor: '#c95c2d',
  },
  {
    type: 'findik_fabrikasi',
    name: 'Entegre Fındık Fabrikası',
    price: 180_000,
    costScaling: 1.18,
    crackPerSec: 18_500,
    hopperCapacity: 140_000,
    workerCost: 65_000,
    workerCarryCap: 42_000,
    workerSpeed: 4.8,
    valueBonus: 2.6,
    footprintRadius: 3.1,
    isApprentice: false,
    description: 'Bantlı, bacalı gerçek fabrika hattı. Depo doluysa durmadan 1 milyarlık dağı eritir.',
    accentColor: '#6d5e87',
  },
  {
    type: 'cikolata_tesisi',
    name: 'Karadeniz Çikolata Tesisi',
    price: 1_600_000,
    costScaling: 1.19,
    crackPerSec: 165_000,
    hopperCapacity: 1_400_000,
    workerCost: 450_000,
    workerCarryCap: 380_000,
    workerSpeed: 5.3,
    valueBonus: 4.2,
    footprintRadius: 3.4,
    isApprentice: false,
    description: 'Fındığı kakaoyla buluşturup kremaya çevirir! Devasa 4.2x kazanç ve süper hız.',
    accentColor: '#8c4b27',
  },
];

export const SACK_CAPACITIES = [25, 120, 600, 3_500, 20_000, 150_000, 1_000_000];
export const SACK_PRICES = [0, 60, 420, 2_800, 18_000, 120_000, 850_000];

export const QUALITY_MULTIPLIERS = [1.0, 1.6, 2.8, 5.0, 9.5, 18.0];
export const QUALITY_NAMES = [
  'Ham Giresun Fındığı',
  'Seçme Tombi Fındık',
  'Güneşte Kurutulmuş İç',
  'Çifte Kavrulmuş Özel',
  'Krokanlık Kalite İç',
  'Altın Seri Karadeniz İçi',
];
export const QUALITY_PRICES = [0, 140, 1_100, 8_500, 68_000, 520_000];

export const MACHINE_SPEED_MULTIPLIERS = [1.0, 1.35, 1.8, 2.4, 3.2, 4.5];
export const MACHINE_SPEED_PRICES = [0, 900, 6_500, 45_000, 320_000, 2_200_000];

export const WORKER_SPEED_MULTIPLIERS = [1.0, 1.4, 1.9, 2.6, 3.6];
export const WORKER_SPEED_PRICES = [0, 450, 3_200, 22_000, 160_000];

export const AUTO_SELL_PRICE = 1_500;

export interface PlacedUnitState {
  id: string;
  type: AutomationType;
  x: number;
  z: number;
  rotation: number;
  hopperCount: number; // raw hazelnuts currently inside hopper/table
  hasWorker: boolean; // hired carrier worker for this machine (always false for cirak)
  workerCarrying: number; // saved carrying count for conservation on reload
}

export interface AchievementDef {
  id: string;
  title: string;
  desc: string;
  icon: string;
  check: (s: GameState) => boolean;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_crack', title: 'İlk Çıtırtı', desc: 'İlk fındığını kütük örste kır.', icon: '🔨', check: (s) => s.totalCracked >= 1 },
  { id: 'crack_100', title: 'Harman Çırağı', desc: 'Toplam 100 fındık kır.', icon: '🌰', check: (s) => s.totalCracked >= 100 },
  { id: 'first_sell', title: 'İlk Yevmiye', desc: 'İlk fındık içini kırmızı tezgâhta sat.', icon: '₺', check: (s) => s.totalEarned >= 1 },
  { id: 'first_cirak', title: 'Usta Olduk', desc: 'İlk çırağını masasıyla yerleştir.', icon: '👷', check: (s) => s.placedUnits.some((u) => u.type === 'cirak') },
  { id: 'first_machine', title: 'Otomasyon Başladı', desc: 'İlk kırma makinesini yerleştir.', icon: '⚙️', check: (s) => s.placedUnits.some((u) => !getAutoDef(u.type).isApprentice) },
  { id: 'first_worker', title: 'İşveren Dayı', desc: 'Bir makinenin başına taşıyıcı işçi tut.', icon: '🧺', check: (s) => s.placedUnits.some((u) => u.hasWorker) },
  { id: 'auto_sell', title: 'Tüccar Kamyoneti', desc: 'Otomatik satış kamyonetini aç.', icon: '🚚', check: (s) => s.autoSellUnlocked },
  { id: 'crack_10k', title: '10 Bin Fındık', desc: '10.000 fındık kır.', icon: '🔥', check: (s) => s.totalCracked >= 10_000 },
  { id: 'crack_1m', title: 'Milyoner Harman', desc: '1.000.000 fındık kır.', icon: '💎', check: (s) => s.totalCracked >= 1_000_000 },
  { id: 'crack_100m', title: 'Binde Yüz', desc: '100.000.000 fındık kır (%10).', icon: '🏭', check: (s) => s.totalCracked >= 100_000_000 },
  { id: 'chocolate', title: 'Çikolata Baronu', desc: 'Karadeniz Çikolata Tesisi kur.', icon: '🍫', check: (s) => s.placedUnits.some((u) => u.type === 'cikolata_tesisi') },
  { id: 'billion', title: 'DAĞ ERİDİ!', desc: '1.000.000.000 fındığın tamamını kır!', icon: '👑', check: (s) => s.totalCracked >= TOTAL_HAZELNUTS },
];

export interface SettingsState {
  graphicsQuality: 'low' | 'medium' | 'high';
  sfxVolume: number; // 0..1
  voiceEnabled: boolean;
  mouseSensitivity: number; // 0.5..2.0
}

export interface GameState {
  mountainRemaining: number;
  totalCracked: number;
  rawInSack: number;
  kernelsInSack: number;
  kernelsInWarehouse: number;
  warehouseWeightedValue: number; // sum of valueBonus-weighted kernels awaiting sale
  money: number;
  totalEarned: number;
  ownedTools: ToolId[];
  equippedTool: ToolId;
  sackLevel: number;
  qualityLevel: number;
  machineSpeedLevel: number;
  workerSpeedLevel: number;
  autoSellUnlocked: boolean;
  placedUnits: PlacedUnitState[];
  unlockedAchievements: string[];
  playTimeSec: number;
  foremanShoutCount: number;
  settings: SettingsState;
}

export function getToolDef(id: ToolId): HandheldToolDef {
  return HANDHELD_TOOLS.find((t) => t.id === id) ?? HANDHELD_TOOLS[0];
}

export function getAutoDef(type: AutomationType): AutomationDef {
  return AUTOMATION_DEFS.find((a) => a.type === type) ?? AUTOMATION_DEFS[0];
}

export function getAutomationPrice(type: AutomationType, ownedCount: number): number {
  const def = getAutoDef(type);
  return Math.round(def.price * Math.pow(def.costScaling, ownedCount));
}

export function createDefaultState(): GameState {
  return {
    mountainRemaining: TOTAL_HAZELNUTS,
    totalCracked: 0,
    rawInSack: 0,
    kernelsInSack: 0,
    kernelsInWarehouse: 0,
    warehouseWeightedValue: 0,
    money: 0,
    totalEarned: 0,
    ownedTools: ['tokmak'],
    equippedTool: 'tokmak',
    sackLevel: 0,
    qualityLevel: 0,
    machineSpeedLevel: 0,
    workerSpeedLevel: 0,
    autoSellUnlocked: false,
    placedUnits: [],
    unlockedAchievements: [],
    playTimeSec: 0,
    foremanShoutCount: 0,
    settings: {
      graphicsQuality: 'high',
      sfxVolume: 0.75,
      voiceEnabled: true,
      mouseSensitivity: 1.0,
    },
  };
}

export function formatTR(n: number): string {
  return Math.floor(Math.max(0, n)).toLocaleString('tr-TR');
}

export function formatCompactTR(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000_000) return `${(n / 1_000_000_000).toLocaleString('tr-TR', { maximumFractionDigits: 3 })} Mr`;
  if (abs >= 1_000_000) return `${(n / 1_000_000).toLocaleString('tr-TR', { maximumFractionDigits: 2 })} Mn`;
  if (abs >= 10_000) return `${(n / 1_000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} B`;
  return formatTR(n);
}

export function formatMoney(n: number): string {
  if (n >= 1_000_000_000) return `₺${(n / 1_000_000_000).toLocaleString('tr-TR', { maximumFractionDigits: 2 })} Mr`;
  if (n >= 1_000_000) return `₺${(n / 1_000_000).toLocaleString('tr-TR', { maximumFractionDigits: 2 })} Mn`;
  return `₺${Math.floor(Math.max(0, n)).toLocaleString('tr-TR')}`;
}

export const TOTAL_NUTS = 1_000_000_000;

export const TOOLS = [
  {
    id: 'wood_hammer',
    name: 'Ahşap Çekiç',
    cost: 0,
    power: 2,
    cooldown: 0.36,
    directMountain: false,
    desc: 'Örste fındık kırar. Başlangıç aleti.'
  },
  {
    id: 'iron_hammer',
    name: 'Demir Çekiç',
    cost: 75,
    power: 8,
    cooldown: 0.30,
    directMountain: false,
    desc: 'Daha ağır ve hızlı. Örste 8 fındık kırar.'
  },
  {
    id: 'heavy_mallet',
    name: 'Ağır Tokmak',
    cost: 350,
    power: 28,
    cooldown: 0.34,
    directMountain: false,
    desc: 'Geniş yüzeyiyle örste tek vuruşta 28 fındık kırar.'
  },
  {
    id: 'pneumatic',
    name: 'Havalı Çekiç',
    cost: 2_200,
    power: 140,
    cooldown: 0.18,
    directMountain: true,
    desc: 'Dağı doğrudan kırar! Fındığı çuvala atmadan ezer.'
  },
  {
    id: 'electric_breaker',
    name: 'Elektrikli Kırıcı',
    cost: 28_000,
    power: 1_400,
    cooldown: 0.14,
    directMountain: true,
    desc: 'Yüksek devirli motor. Dağda seri kırım yapar.'
  },
  {
    id: 'ultrasonic',
    name: 'Ultrasonik Kırıcı',
    cost: 450_000,
    power: 24_000,
    cooldown: 0.12,
    directMountain: true,
    desc: 'Ses dalgalarıyla kabukları anında parçalar!'
  }
];

export const BAG_TIERS = [
  { level: 0, name: 'Küçük Bez Torba', capacity: 40, scoopRate: 14, cost: 0 },
  { level: 1, name: 'Jüt Çuval', capacity: 160, scoopRate: 55, cost: 50 },
  { level: 2, name: 'Büyük Harar', capacity: 650, scoopRate: 220, cost: 320 },
  { level: 3, name: 'Çelik Kova Seti', capacity: 3_000, scoopRate: 1_000, cost: 2_000 },
  { level: 4, name: 'El Arabası Haznesi', capacity: 18_000, scoopRate: 6_000, cost: 15_000 },
  { level: 5, name: 'Mega Yük Çuvalı', capacity: 120_000, scoopRate: 40_000, cost: 140_000 },
  { level: 6, name: 'Endüstriyel Silo Sırtlık', capacity: 1_500_000, scoopRate: 500_000, cost: 1_500_000 }
];

export const MACHINE_TYPES = {
  apprentice: {
    id: 'apprentice',
    name: 'Çırak & Masası',
    shortName: 'Çırak',
    baseCost: 220,
    radius: 1.5,
    hopperMax: 35,
    tableMax: 35,
    crackRate: 14,
    maxWorkers: 0,
    workerCost: 0,
    workerCarry: 35,
    workerSpeed: 3.8,
    workerVehicle: 'sack',
    desc: 'Kendi masası vardır. Dağa yürür, çuvalını doldurur ve masasında kırar.',
    color: 0xd9a05b
  },
  roller_cracker: {
    id: 'roller_cracker',
    name: 'Merdaneli Kırma Makinesi',
    shortName: 'Merdaneli',
    baseCost: 600,
    radius: 2.0,
    hopperMax: 600,
    crackRate: 55,
    maxWorkers: 1,
    workerCost: 850,
    workerCarry: 400,
    workerSpeed: 4.2,
    workerVehicle: 'sack',
    desc: 'Kendi kendine fındık almaz! Sen doldur ya da başına taşıyıcı işçi tut.',
    color: 0x3b7a57
  },
  sorter_unit: {
    id: 'sorter_unit',
    name: 'Kırma & Eleme Ünitesi',
    shortName: 'Eleme Ünitesi',
    baseCost: 4_200,
    radius: 2.6,
    hopperMax: 8_000,
    crackRate: 620,
    maxWorkers: 2,
    workerCost: 5_200,
    workerCarry: 4_500,
    workerSpeed: 5.0,
    workerVehicle: 'wheelbarrow',
    desc: 'Yüksek kapasiteli eleme ünitesi. İşçiler el arabasıyla fındık taşır.',
    color: 0x2c6496
  },
  factory: {
    id: 'factory',
    name: 'Fındık Fabrikası',
    shortName: 'Fabrika',
    baseCost: 60_000,
    radius: 4.4,
    hopperMax: 250_000,
    crackRate: 16_000,
    maxWorkers: 2,
    workerCost: 75_000,
    workerCarry: 135_000,
    workerSpeed: 6.2,
    workerVehicle: 'cart',
    desc: 'Bantlı büyük kırma tesisi. İşçiler yük arabasıyla besler.',
    color: 0x7c858e
  },
  chocolate_plant: {
    id: 'chocolate_plant',
    name: 'Çikolata & Ezme Tesisi',
    shortName: 'Çikolata Tesisi',
    baseCost: 950_000,
    radius: 5.4,
    hopperMax: 8_000_000,
    crackRate: 480_000,
    maxWorkers: 3,
    workerCost: 1_150_000,
    workerCarry: 4_000_000,
    workerSpeed: 7.5,
    workerVehicle: 'tractor',
    priceBonusPerUnit: 0.5,
    desc: 'Devasa tesis! İç fiyatına +%50 ekler. İşçiler mini traktörle taşır.',
    color: 0xb5673b
  }
};

export const MACHINE_ORDER = [
  'apprentice',
  'roller_cracker',
  'sorter_unit',
  'factory',
  'chocolate_plant'
];

export const UPGRADES = [
  {
    id: 'roaster_1',
    name: 'Kavurma Ocağı',
    cost: 1_200,
    desc: 'Fındık içi satış fiyatı ×1,5 artar.'
  },
  {
    id: 'worker_boots',
    name: 'İşçi Çizmeleri & Çay Molası',
    cost: 3_500,
    desc: 'Tüm işçi & çıraklar %45 daha hızlı yürür, %50 daha fazla taşır.'
  },
  {
    id: 'auto_merchant',
    name: 'Otomatik Tüccar & Kamyonet',
    cost: 6_500,
    desc: 'Tezgâha tüccar ve kamyonet gelir. 3 sn’de bir otomatik satar. Elle satış +%10 bonus verir!'
  },
  {
    id: 'quality_sort',
    name: 'Giresun Kalite Eleği',
    cost: 18_000,
    desc: 'Fındık içi satış fiyatı ×2 artar.'
  },
  {
    id: 'overclock_gears',
    name: 'Çelik Dişli Revizyonu',
    cost: 45_000,
    desc: 'Tüm makine ve çırak kırma hızı ×2 artar.'
  },
  {
    id: 'logistics_fleet',
    name: 'Lojistik Filo Optimizasyonu',
    cost: 220_000,
    desc: 'İşçiler %50 daha hızlı yürür, ×2,5 daha fazla fındık taşır.'
  },
  {
    id: 'export_license',
    name: 'Avrupa İhracat Belgesi',
    cost: 400_000,
    desc: 'Fındık içi satış fiyatı ×2,5 artar.'
  },
  {
    id: 'quantum_cracker',
    name: 'Hiper Kırma Hattı',
    cost: 4_500_000,
    desc: 'Makine kırma hızı ×4 ve işçi taşıma kapasitesi ×4 artar.'
  },
  {
    id: 'mega_industrial',
    name: 'Karadeniz Fındık İmparatorluğu',
    cost: 35_000_000,
    desc: 'Makine kırma hızı ×6 ve işçi taşıma kapasitesi ×6 artar.'
  }
];

export const MILESTONES = [
  { count: 100, label: 'İlk 100 fındık kırıldı! İyi başlangıç.' },
  { count: 1_000, label: '1.000 fındık! Artık bir çırak alabilirsin.' },
  { count: 10_000, label: '10.000 fındık! Avlu canlanmaya başladı.' },
  { count: 100_000, label: '100.000 fındık! Makine parkuru büyüyor.' },
  { count: 1_000_000, label: '1 Milyon fındık! Karadeniz seni konuşuyor!' },
  { count: 10_000_000, label: '10 Milyon fındık! Fındık fabrikası devri.' },
  { count: 100_000_000, label: '100 Milyon fındık! Dağda dev gedik açıldı!' },
  { count: 500_000_000, label: '500 Milyon fındık! Yarı yolu geçtin!' },
  { count: 1_000_000_000, label: '1 MİLYAR FINDIK TAMAMLANDI! EFSANESİN!' }
];

export function formatNum(n) {
  const val = Math.max(0, Math.floor(Number(n) || 0));
  return val.toLocaleString('tr-TR');
}

export function formatCompact(n) {
  const v = Math.max(0, Number(n) || 0);
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2).replace('.', ',')} Mr`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2).replace('.', ',')} Mn`;
  if (v >= 10_000) return `${(v / 1_000).toFixed(1).replace('.', ',')} B`;
  return Math.floor(v).toLocaleString('tr-TR');
}

export function getMachineCost(typeId, ownedCount) {
  const spec = MACHINE_TYPES[typeId];
  if (!spec) return 0;
  return Math.round(spec.baseCost * Math.pow(1.28, ownedCount));
}

export function getWorkerCost(typeId, currentWorkerCount) {
  const spec = MACHINE_TYPES[typeId];
  if (!spec) return 0;
  return Math.round(spec.workerCost * Math.pow(1.32, currentWorkerCount));
}

export function getKernelPrice(upgradesObj, machinesArr) {
  let mult = 1;
  if (upgradesObj?.roaster_1) mult *= 1.5;
  if (upgradesObj?.quality_sort) mult *= 2;
  if (upgradesObj?.export_license) mult *= 2.5;
  let chocoCount = 0;
  if (Array.isArray(machinesArr)) {
    for (const m of machinesArr) {
      if (m.type === 'chocolate_plant') chocoCount++;
    }
  }
  mult *= (1 + chocoCount * 0.5);
  return 2 * mult;
}

export function getMachineRateMultiplier(upgradesObj) {
  let mult = 1;
  if (upgradesObj?.overclock_gears) mult *= 2;
  if (upgradesObj?.quantum_cracker) mult *= 4;
  if (upgradesObj?.mega_industrial) mult *= 6;
  return mult;
}

export function getWorkerSpeedMultiplier(upgradesObj) {
  let mult = 1;
  if (upgradesObj?.worker_boots) mult *= 1.45;
  if (upgradesObj?.logistics_fleet) mult *= 1.5;
  return mult;
}

export function getWorkerCarryMultiplier(upgradesObj) {
  let mult = 1;
  if (upgradesObj?.worker_boots) mult *= 1.5;
  if (upgradesObj?.logistics_fleet) mult *= 2.5;
  if (upgradesObj?.quantum_cracker) mult *= 4;
  if (upgradesObj?.mega_industrial) mult *= 6;
  return mult;
}

export function getMountainVisualRatio(remaining) {
  const clamped = Math.max(0, Math.min(TOTAL_NUTS, remaining));
  if (clamped <= 0) return 0;
  const progress = 1 - clamped / TOTAL_NUTS;
  return Math.max(0.06, 1 - Math.pow(progress, 0.35) * 0.92 - progress * 0.08);
}

export function getToolById(id) {
  return TOOLS.find(t => t.id === id) || TOOLS[0];
}

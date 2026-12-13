export const ramSlots = ['ramA1', 'ramA2', 'ramB1', 'ramB2'] as const
export type RamSlot = typeof ramSlots[number]

export const slots = [
  'case',
  'board',
  'cpu',
  'ramA1',
  'ramA2',
  'ramB1',
  'ramB2',
  'gpu',
  'cooler',
  'ssd',
  'psu',
] as const
export type Slot = typeof slots[number]

export const categories = ['case', 'board', 'cpu', 'ram', 'gpu', 'cooler', 'ssd', 'psu'] as const
export type PartCategory = typeof categories[number]

export function slotCategory(slot: Slot): PartCategory {
  return slot.startsWith('ram') ? 'ram' : (slot as PartCategory)
}

export const labels: Record<Slot, string> = {
  case: 'Kasa',
  board: 'Anakart',
  cpu: 'İşlemci',
  ramA1: 'DIMM A1',
  ramA2: 'DIMM A2 ★',
  ramB1: 'DIMM B1',
  ramB2: 'DIMM B2 ★',
  gpu: 'Ekran kartı',
  cooler: 'Soğutucu',
  ssd: 'Depolama',
  psu: 'Güç kaynağı',
}

export const categoryLabels: Record<PartCategory, string> = {
  case: 'Kasa',
  board: 'Anakart',
  cpu: 'İşlemci',
  ram: 'Bellek (RAM)',
  gpu: 'Ekran kartı',
  cooler: 'Soğutucu',
  ssd: 'Depolama',
  psu: 'Güç kaynağı',
}

export const sockets: Record<Slot, string> = {
  case: 'Tezgâh',
  board: 'Anakart tablası',
  cpu: 'İşlemci soketi',
  ramA1: 'DIMM A1 (Kanal A)',
  ramA2: 'DIMM A2 (Kanal A ★)',
  ramB1: 'DIMM B1 (Kanal B)',
  ramB2: 'DIMM B2 (Kanal B ★)',
  gpu: 'PCIe x16 yuvası',
  cooler: 'İşlemci üstü',
  ssd: 'M.2 NVMe yuvası',
  psu: 'PSU bölmesi',
}

export interface Part {
  id: string
  slot: PartCategory
  name: string
  brand: string
  spec: string
  price: number
  points: number
  tdp: number
  tier: 1 | 2 | 3 | 4
  socket?: 'AM4' | 'LGA1700' | 'AM5'
  ddr?: 'DDR4' | 'DDR5'
  ramGb?: number
  storageGb?: number
  gpuBrand?: 'AMD' | 'NVIDIA'
  coolingWatt?: number
  isLiquid?: boolean
  wattage?: number
  airflow?: number
}

export const catalog: Part[] = [
  // Kasalar (3)
  {
    id: 's2',
    slot: 'case',
    name: 'Zalman S2',
    brand: 'Zalman',
    spec: 'ATX • Açık yan kapak • 3 fan',
    price: 1300,
    points: 0,
    tdp: 10,
    airflow: 0,
    tier: 1,
  },
  {
    id: 'h5',
    slot: 'case',
    name: 'NZXT H5 Flow',
    brand: 'NZXT',
    spec: 'ATX • Örgü ön panel • Yüksek akış',
    price: 2300,
    points: 120,
    tdp: 15,
    airflow: 5,
    tier: 2,
  },
  {
    id: 'o11',
    slot: 'case',
    name: 'Lian Li O11 Vision',
    brand: 'Lian Li',
    spec: 'ATX • Çift bölme panoramik',
    price: 3600,
    points: 260,
    tdp: 20,
    airflow: 8,
    tier: 3,
  },

  // Anakartlar (3)
  {
    id: 'b550',
    slot: 'board',
    name: 'MSI B550M PRO',
    brand: 'MSI',
    spec: 'AM4 • DDR4 • 4 DIMM • M.2',
    socket: 'AM4',
    ddr: 'DDR4',
    price: 2400,
    points: 0,
    tdp: 40,
    tier: 1,
  },
  {
    id: 'b760',
    slot: 'board',
    name: 'MSI PRO B760M-A',
    brand: 'MSI',
    spec: 'LGA1700 • DDR5 • 4 DIMM • PCIe 4.0',
    socket: 'LGA1700',
    ddr: 'DDR5',
    price: 3450,
    points: 120,
    tdp: 45,
    tier: 2,
  },
  {
    id: 'b650',
    slot: 'board',
    name: 'ASUS ROG Strix B650-A',
    brand: 'ASUS',
    spec: 'AM5 • DDR5 • 4 DIMM • VRM Soğutmalı',
    socket: 'AM5',
    ddr: 'DDR5',
    price: 4900,
    points: 260,
    tdp: 50,
    tier: 3,
  },

  // İşlemciler (4)
  {
    id: 'r5',
    slot: 'cpu',
    name: 'AMD Ryzen 5 5600',
    brand: 'AMD',
    spec: 'AM4 • 6 çekirdek • 65 W',
    socket: 'AM4',
    price: 3100,
    points: 1700,
    tdp: 65,
    tier: 1,
  },
  {
    id: 'r7x3d',
    slot: 'cpu',
    name: 'AMD Ryzen 7 5800X3D',
    brand: 'AMD',
    spec: 'AM4 • 8 çekirdek • 142 W tepe',
    socket: 'AM4',
    price: 5200,
    points: 2650,
    tdp: 142,
    tier: 3,
  },
  {
    id: 'i5',
    slot: 'cpu',
    name: 'Intel Core i5-12400F',
    brand: 'Intel',
    spec: 'LGA1700 • 6 çekirdek • 65 W',
    socket: 'LGA1700',
    price: 3950,
    points: 2250,
    tdp: 65,
    tier: 2,
  },
  {
    id: 'r7800',
    slot: 'cpu',
    name: 'AMD Ryzen 7 7800X3D',
    brand: 'AMD',
    spec: 'AM5 • 8 çekirdek • 162 W tepe',
    socket: 'AM5',
    price: 7400,
    points: 3550,
    tdp: 162,
    tier: 4,
  },

  // Bellekler — Tek Modül (4)
  {
    id: 'd4_8',
    slot: 'ram',
    name: 'Kingston FURY 8 GB',
    brand: 'Kingston',
    spec: '8 GB Tek Modül • DDR4 3200',
    ddr: 'DDR4',
    ramGb: 8,
    price: 650,
    points: 280,
    tdp: 5,
    tier: 1,
  },
  {
    id: 'd4_16',
    slot: 'ram',
    name: 'Kingston FURY 16 GB',
    brand: 'Kingston',
    spec: '16 GB Tek Modül • DDR4 3600',
    ddr: 'DDR4',
    ramGb: 16,
    price: 1150,
    points: 460,
    tdp: 6,
    tier: 2,
  },
  {
    id: 'd5_16',
    slot: 'ram',
    name: 'Kingston FURY RGB 16 GB',
    brand: 'Kingston',
    spec: '16 GB Tek Modül • DDR5 5600',
    ddr: 'DDR5',
    ramGb: 16,
    price: 1450,
    points: 620,
    tdp: 6,
    tier: 3,
  },
  {
    id: 'd5_32',
    slot: 'ram',
    name: 'Corsair Dominator RGB 32 GB',
    brand: 'Corsair',
    spec: '32 GB Tek Modül • DDR5 6000',
    ddr: 'DDR5',
    ramGb: 32,
    price: 2450,
    points: 960,
    tdp: 8,
    tier: 4,
  },

  // Ekran Kartları (4)
  {
    id: 'rx6600',
    slot: 'gpu',
    name: 'AMD Radeon RX 6600',
    brand: 'AMD',
    gpuBrand: 'AMD',
    spec: '8 GB • PCIe • 132 W',
    price: 5100,
    points: 2350,
    tdp: 132,
    tier: 1,
  },
  {
    id: 'rtx4060',
    slot: 'gpu',
    name: 'NVIDIA GeForce RTX 4060',
    brand: 'NVIDIA',
    gpuBrand: 'NVIDIA',
    spec: '8 GB • DLSS 3 • 115 W',
    price: 7200,
    points: 3450,
    tdp: 115,
    tier: 2,
  },
  {
    id: 'rx7800',
    slot: 'gpu',
    name: 'AMD Radeon RX 7800 XT',
    brand: 'AMD',
    gpuBrand: 'AMD',
    spec: '16 GB • 1440p Ultra • 320 W tepe',
    price: 10800,
    points: 4700,
    tdp: 320,
    tier: 3,
  },
  {
    id: 'rtx4070ti',
    slot: 'gpu',
    name: 'NVIDIA GeForce RTX 4070 Ti',
    brand: 'NVIDIA',
    gpuBrand: 'NVIDIA',
    spec: '12 GB • 4K Ray Tracing • 350 W tepe',
    price: 14500,
    points: 5900,
    tdp: 350,
    tier: 4,
  },

  // Soğutucular (3)
  {
    id: 'h212',
    slot: 'cooler',
    name: 'Cooler Master Hyper 212',
    brand: 'Cooler Master',
    spec: 'Hava Soğutma • 150 W TDP',
    coolingWatt: 150,
    isLiquid: false,
    price: 900,
    points: 80,
    tdp: 5,
    tier: 1,
  },
  {
    id: 'ak620',
    slot: 'cooler',
    name: 'DeepCool AK620',
    brand: 'DeepCool',
    spec: 'Çift Kule Hava • 220 W TDP',
    coolingWatt: 220,
    isLiquid: false,
    price: 1750,
    points: 220,
    tdp: 8,
    tier: 2,
  },
  {
    id: 'aio240',
    slot: 'cooler',
    name: 'Arctic Liquid Freezer 240',
    brand: 'Arctic',
    spec: '240 mm Sıvı Soğutma • 300 W',
    coolingWatt: 300,
    isLiquid: true,
    price: 3100,
    points: 420,
    tdp: 18,
    tier: 3,
  },

  // Depolama (3)
  {
    id: 's970',
    slot: 'ssd',
    name: 'Samsung 970 EVO Plus',
    brand: 'Samsung',
    spec: '500 GB • M.2 NVMe',
    storageGb: 500,
    price: 1300,
    points: 350,
    tdp: 6,
    tier: 1,
  },
  {
    id: 'sn850',
    slot: 'ssd',
    name: 'WD Black SN850X',
    brand: 'WD Black',
    spec: '1 TB • M.2 NVMe Gen4',
    storageGb: 1000,
    price: 2250,
    points: 620,
    tdp: 8,
    tier: 2,
  },
  {
    id: 's990',
    slot: 'ssd',
    name: 'Samsung 990 PRO',
    brand: 'Samsung',
    spec: '2 TB • M.2 NVMe Gen4',
    storageGb: 2000,
    price: 3900,
    points: 960,
    tdp: 10,
    tier: 3,
  },

  // Güç Kaynakları (3)
  {
    id: 'fsp600',
    slot: 'psu',
    name: 'FSP Hydro K 600W',
    brand: 'FSP',
    spec: '600 W • 80+ Bronze ATX',
    wattage: 600,
    price: 1250,
    points: 0,
    tdp: 0,
    tier: 1,
  },
  {
    id: 'rm750',
    slot: 'psu',
    name: 'Corsair RM750e 750W',
    brand: 'Corsair',
    spec: '750 W • 80+ Gold Modüler',
    wattage: 750,
    price: 2450,
    points: 120,
    tdp: 0,
    tier: 2,
  },
  {
    id: 'vx1000',
    slot: 'psu',
    name: 'Seasonic Vertex 1000W',
    brand: 'Seasonic',
    spec: '1000 W • 80+ Gold ATX 3.0',
    wattage: 1000,
    price: 4100,
    points: 240,
    tdp: 0,
    tier: 3,
  },
]

export const parts = Object.fromEntries(catalog.map((p) => [p.id, p])) as Record<string, Part>

export const fmt = (n: number) => Math.round(n).toLocaleString('tr-TR')
export const money = (n: number) => fmt(n) + ' ₺'

export type XYZ = [number, number, number]

export type TrainingPartId =
  | 'board'
  | 'cpu'
  | 'ram_a2'
  | 'ram_b2'
  | 'cooler'
  | 'ssd'
  | 'hdd'
  | 'gpu'
  | 'psu'

export type ScrewId =
  | 'mb_1'
  | 'mb_2'
  | 'mb_3'
  | 'mb_4'
  | 'mb_5'
  | 'mb_6'
  | 'cooler_1'
  | 'cooler_2'
  | 'cooler_3'
  | 'cooler_4'
  | 'ssd_1'
  | 'ssd_2'
  | 'hdd_1'
  | 'hdd_2'
  | 'hdd_3'
  | 'hdd_4'
  | 'gpu_1'
  | 'psu_1'
  | 'psu_2'
  | 'psu_3'
  | 'psu_4'

export type CableId =
  | 'power_sw'
  | 'reset_sw'
  | 'hdd_led'
  | 'power_led'
  | 'usb3'
  | 'hd_audio'
  | 'atx_24'
  | 'cpu_eps'
  | 'gpu_pcie'
  | 'ssd_sata_data'
  | 'ssd_sata_pwr'
  | 'hdd_sata_data'
  | 'hdd_sata_pwr'
  | 'cpu_fan'
  | 'sys_fan'

export type HeaderId =
  | 'JFP1_PWR_SW'
  | 'JFP1_RST_SW'
  | 'JFP1_HDD_LED'
  | 'JFP1_PWR_LED'
  | 'JUSB3'
  | 'HD_AUDIO'
  | 'ATX_PWR1'
  | 'CPU_PWR1'
  | 'GPU_PWR'
  | 'SATA1'
  | 'SSD_PWR'
  | 'SATA2'
  | 'HDD_PWR'
  | 'CPU_FAN1'
  | 'SYS_FAN1'

export interface ScrewDef {
  id: ScrewId
  part: TrainingPartId
  label: string
  location: string
  pos: XYZ
  normal: XYZ
  order?: number
}

export interface HeaderDef {
  id: HeaderId
  label: string
  location: string
  pos: XYZ
  color: string
  category: 'front' | 'case' | 'power' | 'drive' | 'fan'
  requiresPart?: TrainingPartId
}

export interface CableDef {
  id: CableId
  label: string
  shortLabel: string
  targetHeaderId: HeaderId
  requiresPolarity: boolean
  color: string
  waypoints: XYZ[]
  sourceDesc: string
  targetDesc: string
  requiresPart?: TrainingPartId
  category: 'front' | 'case' | 'power' | 'drive' | 'fan'
}

export interface CameraPreset {
  pos: XYZ
  target: XYZ
}

export type DiagramType =
  | 'side_panel'
  | 'motherboard'
  | 'cpu'
  | 'ram'
  | 'cooler'
  | 'drives'
  | 'gpu'
  | 'psu'
  | 'front_panel'
  | 'case_io'
  | 'power_cables'
  | 'drive_fan_cables'

export interface ManualPageDef {
  index: number
  title: string
  partName: string
  whereText: string
  checkText: string
  camera: CameraPreset
  diagram: DiagramType
}

export const TRAINING_PARTS: Array<{
  id: TrainingPartId
  name: string
  spec: string
  tablePos: XYZ
  mountPos: XYZ
  dropZone: { pos: XYZ; size: XYZ }
}> = [
  {
    id: 'board',
    name: 'MSI B550M PRO Anakart',
    spec: 'AM4 • DDR4 • 6 Vida Deliği',
    tablePos: [4.2, -1.65, -0.78],
    mountPos: [-0.30, 0.38, -0.41],
    dropZone: { pos: [-0.30, 0.38, -0.34], size: [2.20, 2.02, 0.42] },
  },
  {
    id: 'cpu',
    name: 'AMD Ryzen 5 5600 İşlemci',
    spec: 'AM4 • Altın Yön Üçgeni',
    tablePos: [3.2, -1.66, -0.05],
    mountPos: [-0.54, 0.76, -0.31],
    dropZone: { pos: [-0.54, 0.76, -0.26], size: [0.68, 0.68, 0.28] },
  },
  {
    id: 'ram_a2',
    name: 'Kingston FURY 8 GB (1. Modül)',
    spec: 'DDR4 • DIMM A2 Kanalı',
    tablePos: [3.85, -1.65, 0.05],
    mountPos: [0.16, 0.67, -0.31],
    dropZone: { pos: [0.16, 0.67, -0.25], size: [0.16, 1.08, 0.36] },
  },
  {
    id: 'ram_b2',
    name: 'Kingston FURY 8 GB (2. Modül)',
    spec: 'DDR4 • DIMM B2 Kanalı',
    tablePos: [4.25, -1.65, 0.05],
    mountPos: [0.40, 0.67, -0.31],
    dropZone: { pos: [0.40, 0.67, -0.25], size: [0.16, 1.08, 0.36] },
  },
  {
    id: 'cooler',
    name: '4 Vidalı Kule Soğutucu',
    spec: 'AM4 Yaylı Vida • Çapraz Sıkma',
    tablePos: [4.95, -1.46, -0.2],
    mountPos: [-0.54, 0.76, -0.17],
    dropZone: { pos: [-0.54, 0.76, -0.02], size: [0.92, 0.92, 0.72] },
  },
  {
    id: 'ssd',
    name: 'Samsung 870 EVO 2.5" SATA SSD',
    spec: '500 GB • Yan Bölme (2 Vida)',
    tablePos: [3.25, -1.66, 0.45],
    mountPos: [1.06, 0.25, -0.35],
    dropZone: { pos: [1.06, 0.25, -0.30], size: [0.58, 0.76, 0.24] },
  },
  {
    id: 'hdd',
    name: 'Seagate 1 TB 3.5" SATA HDD',
    spec: '7200 RPM • Alt Disk Kızağı (4 Vida)',
    tablePos: [3.95, -1.62, 0.55],
    mountPos: [1.02, -0.82, -0.15],
    dropZone: { pos: [1.02, -0.82, -0.10], size: [0.84, 0.54, 0.60] },
  },
  {
    id: 'gpu',
    name: 'AMD Radeon RX 6600 Ekran Kartı',
    spec: '8 GB • PCIe x16 • 8-pin Güç',
    tablePos: [4.85, -1.55, 0.62],
    mountPos: [-0.41, -0.27, -0.18],
    dropZone: { pos: [-0.41, -0.27, 0.16], size: [2.10, 0.54, 0.90] },
  },
  {
    id: 'psu',
    name: 'FSP Hydro K 600W Güç Kaynağı',
    spec: '600 W • Fan Aşağı • 4 Arka Vida',
    tablePos: [5.05, -1.46, -0.95],
    mountPos: [-0.72, -1.16, 0],
    dropZone: { pos: [-0.72, -1.16, 0], size: [1.48, 0.78, 1.02] },
  },
]

export const SCREWS: ScrewDef[] = [
  // Anakart (6 vida)
  { id: 'mb_1', part: 'board', label: 'Anakart Vidası #1', location: 'Anakart sol üst yükseltici', pos: [-1.21, 1.22, -0.36], normal: [0, 0, 1] },
  { id: 'mb_2', part: 'board', label: 'Anakart Vidası #2', location: 'Anakart orta üst yükseltici', pos: [-0.30, 1.22, -0.36], normal: [0, 0, 1] },
  { id: 'mb_3', part: 'board', label: 'Anakart Vidası #3', location: 'Anakart sağ üst yükseltici', pos: [0.61, 1.22, -0.36], normal: [0, 0, 1] },
  { id: 'mb_4', part: 'board', label: 'Anakart Vidası #4', location: 'Anakart sol alt yükseltici', pos: [-1.21, -0.46, -0.36], normal: [0, 0, 1] },
  { id: 'mb_5', part: 'board', label: 'Anakart Vidası #5', location: 'Anakart orta alt yükseltici', pos: [-0.30, -0.46, -0.36], normal: [0, 0, 1] },
  { id: 'mb_6', part: 'board', label: 'Anakart Vidası #6', location: 'Anakart sağ alt yükseltici', pos: [0.61, -0.46, -0.36], normal: [0, 0, 1] },

  // Soğutucu (4 vida - soğutucu gövdesinin dışında kalan 4 metal braket kulağında, çapraz sıra: 1 → 2 → 3 → 4)
  { id: 'cooler_1', part: 'cooler', label: 'Soğutucu Vidası #1 (Sol Üst)', location: 'Soğutucu sol üst braket kulağı', pos: [-0.86, 1.08, -0.20], normal: [0, 0, 1], order: 1 },
  { id: 'cooler_2', part: 'cooler', label: 'Soğutucu Vidası #2 (Sağ Alt)', location: 'Soğutucu sağ alt braket kulağı', pos: [-0.22, 0.44, -0.20], normal: [0, 0, 1], order: 2 },
  { id: 'cooler_3', part: 'cooler', label: 'Soğutucu Vidası #3 (Sağ Üst)', location: 'Soğutucu sağ üst braket kulağı', pos: [-0.22, 1.08, -0.20], normal: [0, 0, 1], order: 3 },
  { id: 'cooler_4', part: 'cooler', label: 'Soğutucu Vidası #4 (Sol Alt)', location: 'Soğutucu sol alt braket kulağı', pos: [-0.86, 0.44, -0.20], normal: [0, 0, 1], order: 4 },

  // SATA SSD (2 vida)
  { id: 'ssd_1', part: 'ssd', label: 'SSD Vidası #1', location: '2.5" SSD bölmesi üst deliği', pos: [0.92, 0.48, -0.305], normal: [0, 0, 1] },
  { id: 'ssd_2', part: 'ssd', label: 'SSD Vidası #2', location: '2.5" SSD bölmesi alt deliği', pos: [1.20, 0.02, -0.305], normal: [0, 0, 1] },

  // 3.5" HDD (4 vida — kızağın 4 köşesi)
  { id: 'hdd_1', part: 'hdd', label: 'HDD Vidası #1 (Sol Üst)', location: '3.5" HDD kızağı sol üst deliği', pos: [0.74, -0.68, 0.095], normal: [0, 0, 1] },
  { id: 'hdd_2', part: 'hdd', label: 'HDD Vidası #2 (Sağ Üst)', location: '3.5" HDD kızağı sağ üst deliği', pos: [1.30, -0.68, 0.095], normal: [0, 0, 1] },
  { id: 'hdd_3', part: 'hdd', label: 'HDD Vidası #3 (Sol Alt)', location: '3.5" HDD kızağı sol alt deliği', pos: [0.74, -0.96, 0.095], normal: [0, 0, 1] },
  { id: 'hdd_4', part: 'hdd', label: 'HDD Vidası #4 (Sağ Alt)', location: '3.5" HDD kızağı sağ alt deliği', pos: [1.30, -0.96, 0.095], normal: [0, 0, 1] },

  // GPU Braketi (1 vida)
  { id: 'gpu_1', part: 'gpu', label: 'Ekran Kartı Braket Vidası', location: 'Kasa sol arka PCIe bağlantı ayağı', pos: [-1.37, -0.18, 0.211], normal: [0, 0, 1] },

  // PSU Arka Vidaları (4 vida - kasa arka duvarı)
  { id: 'psu_1', part: 'psu', label: 'PSU Arka Vidası #1', location: 'Kasa arka PSU çerçevesi sol üst', pos: [-1.54, -0.96, -0.32], normal: [-1, 0, 0] },
  { id: 'psu_2', part: 'psu', label: 'PSU Arka Vidası #2', location: 'Kasa arka PSU çerçevesi sağ üst', pos: [-1.54, -0.96, 0.32], normal: [-1, 0, 0] },
  { id: 'psu_3', part: 'psu', label: 'PSU Arka Vidası #3', location: 'Kasa arka PSU çerçevesi sol alt', pos: [-1.54, -1.36, -0.32], normal: [-1, 0, 0] },
  { id: 'psu_4', part: 'psu', label: 'PSU Arka Vidası #4', location: 'Kasa arka PSU çerçevesi sağ alt', pos: [-1.54, -1.36, 0.32], normal: [-1, 0, 0] },
]

export const HEADERS: HeaderDef[] = [
  // Ön panel JFP1 (2x2 ayrık düzen)
  { id: 'JFP1_PWR_SW', label: 'JFP1 · Pin 6-8 (POWER SW)', location: 'Anakart sağ alt köşe (JFP1 üst sağ)', pos: [0.22, -0.43, -0.30], color: '#53ebdc', category: 'front', requiresPart: 'board' },
  { id: 'JFP1_RST_SW', label: 'JFP1 · Pin 5-7 (RESET SW)', location: 'Anakart sağ alt köşe (JFP1 alt sağ)', pos: [0.22, -0.56, -0.30], color: '#82b8ff', category: 'front', requiresPart: 'board' },
  { id: 'JFP1_HDD_LED', label: 'JFP1 · Pin 1+/3− (HDD LED)', location: 'Anakart sağ alt köşe (JFP1 alt sol)', pos: [-0.04, -0.56, -0.30], color: '#ff9e64', category: 'front', requiresPart: 'board' },
  { id: 'JFP1_PWR_LED', label: 'JFP1 · Pin 2+/4− (POWER LED)', location: 'Anakart sağ alt köşe (JFP1 üst sol)', pos: [-0.04, -0.43, -0.30], color: '#5ef0b4', category: 'front', requiresPart: 'board' },

  // Kasa bağlantıları
  { id: 'JUSB3', label: 'JUSB3 (Ön USB 3.0)', location: 'Anakart sağ kenar alt bölümü', pos: [0.64, -0.18, -0.29], color: '#4c9aff', category: 'case', requiresPart: 'board' },
  { id: 'HD_AUDIO', label: 'JAUD1 / HD_AUDIO', location: 'Anakart alt kenarı, sol vida deliğinin sağı', pos: [-0.99, -0.50, -0.32], color: '#c49eff', category: 'case', requiresPart: 'board' },

  // Güç kabloları
  { id: 'ATX_PWR1', label: 'ATX_PWR1 (24-Pin)', location: 'Anakart sağ orta kenar', pos: [0.65, 0.34, -0.27], color: '#ffd166', category: 'power', requiresPart: 'board' },
  { id: 'CPU_PWR1', label: 'CPU_PWR1 (8-Pin EPS)', location: 'Anakart sol üst köşe', pos: [-1.04, 1.18, -0.28], color: '#ffba52', category: 'power', requiresPart: 'board' },
  { id: 'GPU_PWR', label: 'GPU 8-Pin PCIe Güç', location: 'Ekran kartı sağ üst kenarı', pos: [0.23, -0.01, 0.32], color: '#a6df75', category: 'power', requiresPart: 'gpu' },

  // Diskler ve fanlar
  { id: 'SATA1', label: 'SATA1 (SSD Veri)', location: 'Anakart sağ alt SATA yuvası', pos: [0.64, -0.40, -0.29], color: '#53ebdc', category: 'drive', requiresPart: 'board' },
  { id: 'SSD_PWR', label: '2.5" SSD Güç Girişi', location: 'Kasa sağ bölmedeki SATA SSD alt 15-pin güç yuvası', pos: [1.12, -0.075, -0.345], color: '#ffd166', category: 'drive', requiresPart: 'ssd' },
  { id: 'SATA2', label: 'SATA2 (HDD Veri)', location: 'Anakart sağ alt ikinci SATA yuvası', pos: [0.50, -0.40, -0.29], color: '#6fd3ff', category: 'drive', requiresPart: 'board' },
  { id: 'HDD_PWR', label: '3.5" HDD Güç Girişi', location: 'Kasa alt kızaktaki 3.5" HDD sol 15-pin güç yuvası', pos: [0.655, -0.935, -0.065], color: '#ffd166', category: 'drive', requiresPart: 'hdd' },
  { id: 'CPU_FAN1', label: 'CPU_FAN1 (4-Pin)', location: 'Anakart üst kenar (işlemci üstü)', pos: [-0.52, 1.24, -0.30], color: '#64f0c8', category: 'fan', requiresPart: 'board' },
  { id: 'SYS_FAN1', label: 'SYS_FAN1 (4-Pin)', location: 'Anakart sağ üst kenar (RAM yanı)', pos: [0.64, 0.92, -0.30], color: '#9bbcff', category: 'fan', requiresPart: 'board' },
]

// Power branches leave the fixed harness before splitting into the chassis channels.
export const PSU_HARNESS_SPLIT: XYZ = [0.115, -1.10, -0.12]
export const CABLES: CableDef[] = [
  {
    id: 'power_sw',
    label: 'POWER SW (Açma Anahtarı)',
    shortLabel: 'PWR SW',
    targetHeaderId: 'JFP1_PWR_SW',
    requiresPolarity: false,
    color: '#53ebdc',
    waypoints: [
      [0.24, -0.78, -0.44],
      [0.25, -0.66, -0.34],
      [0.24, -0.52, -0.31],
      [0.22, -0.43, -0.30],
    ],
    sourceDesc: 'Alt kablo kanalından çıkan ön panel anahtar kablosu',
    targetDesc: 'Anakart sağ alt köşedeki JFP1 (Pin 6-8)',
    requiresPart: 'board',
    category: 'front',
  },
  {
    id: 'reset_sw',
    label: 'RESET SW (Yeniden Başlat)',
    shortLabel: 'RST SW',
    targetHeaderId: 'JFP1_RST_SW',
    requiresPolarity: false,
    color: '#82b8ff',
    waypoints: [
      [0.20, -0.78, -0.41],
      [0.21, -0.68, -0.32],
      [0.22, -0.56, -0.30],
    ],
    sourceDesc: 'Alt kablo kanalından çıkan ön panel reset kablosu',
    targetDesc: 'Anakart sağ alt köşedeki JFP1 (Pin 5-7)',
    requiresPart: 'board',
    category: 'front',
  },
  {
    id: 'hdd_led',
    label: 'HDD LED (+ / − Polariteli)',
    shortLabel: 'HDD LED',
    targetHeaderId: 'JFP1_HDD_LED',
    requiresPolarity: true,
    color: '#ff9e64',
    waypoints: [
      [-0.04, -0.78, -0.41],
      [-0.04, -0.68, -0.32],
      [-0.04, -0.56, -0.30],
    ],
    sourceDesc: 'Alt kablo kanalından çıkan disk LED kablosu',
    targetDesc: 'Anakart sağ alt köşedeki JFP1 (Pin 1+ / Pin 3−)',
    requiresPart: 'board',
    category: 'front',
  },
  {
    id: 'power_led',
    label: 'POWER LED (+ / − Polariteli)',
    shortLabel: 'PWR LED',
    targetHeaderId: 'JFP1_PWR_LED',
    requiresPolarity: true,
    color: '#5ef0b4',
    waypoints: [
      [-0.08, -0.78, -0.44],
      [-0.08, -0.64, -0.35],
      [-0.06, -0.51, -0.32],
      [-0.04, -0.43, -0.30],
    ],
    sourceDesc: 'Alt kablo kanalından çıkan güç LED kablosu',
    targetDesc: 'Anakart sağ alt köşedeki JFP1 (Pin 2+ / Pin 4−)',
    requiresPart: 'board',
    category: 'front',
  },
  {
    id: 'usb3',
    label: 'Ön USB 3.0 (19-Pin)',
    shortLabel: 'USB 3.0',
    targetHeaderId: 'JUSB3',
    requiresPolarity: false,
    color: '#4c9aff',
    waypoints: [
      [0.86, -0.18, -0.48],
      [0.84, -0.18, -0.31],
      [0.74, -0.18, -0.26],
      [0.64, -0.18, -0.29],
    ],
    sourceDesc: 'Sağ alt kauçuk kablo kanalından çıkan USB 3.0 kablosu',
    targetDesc: 'Anakart sağ kenarındaki JUSB3 başlığı',
    requiresPart: 'board',
    category: 'case',
  },
  {
    id: 'hd_audio',
    label: 'HD_AUDIO (Ön Ses)',
    shortLabel: 'HD AUDIO',
    targetHeaderId: 'HD_AUDIO',
    requiresPolarity: false,
    color: '#c49eff',
    waypoints: [
      [-1.14, -0.78, -0.44],
      [-1.05, -0.66, -0.29],
      [-0.99, -0.57, -0.26],
      [-0.99, -0.50, -0.32],
    ],
    sourceDesc: 'Sol alt kablo kanalından çıkan HD Audio kablosu',
    targetDesc: 'Anakart sol alt köşesindeki JAUD1 / HD_AUDIO başlığı',
    requiresPart: 'board',
    category: 'case',
  },
  {
    id: 'atx_24',
    label: '24-Pin ATX Anakart Güç',
    shortLabel: '24-Pin ATX',
    targetHeaderId: 'ATX_PWR1',
    requiresPolarity: false,
    color: '#ffd166',
    waypoints: [
      PSU_HARNESS_SPLIT,
      [0.28, -1.13, -0.24],
      [0.36, -1.13, -0.53],
      [0.41, -1.13, -0.68],
      [0.79, -0.86, -0.69],
      [0.79, 0.14, -0.69],
      [0.79, 0.31, -0.58],
      [0.79, 0.34, -0.28],
      [0.77, 0.34, -0.14],
      [0.69, 0.34, -0.14],
      [0.65, 0.34, -0.218],
    ],
    sourceDesc: 'Sağ orta kauçuk kanaldan çıkan 24-pin ATX güç demeti',
    targetDesc: 'Anakart sağ kenarındaki ATX_PWR1 başlığı',
    requiresPart: 'board',
    category: 'power',
  },
  {
    id: 'cpu_eps',
    label: '8-Pin CPU / EPS Güç',
    shortLabel: '8-Pin CPU',
    targetHeaderId: 'CPU_PWR1',
    requiresPolarity: false,
    color: '#ffba52',
    waypoints: [
      PSU_HARNESS_SPLIT,
      [0.28, -1.09, -0.25],
      [0.30, -1.09, -0.55],
      [0.24, -1.08, -0.70],
      [-1.10, -0.84, -0.70],
      [-1.12, 1.26, -0.70],
      [-1.12, 1.44, -0.58],
      [-1.12, 1.44, -0.25],
      [-1.06, 1.34, -0.16],
      [-1.04, 1.22, -0.16],
      [-1.04, 1.18, -0.228],
    ],
    sourceDesc: 'Sol üst kablo geçişinden çıkan 4+4 pin işlemci güç kablosu',
    targetDesc: 'Anakart sol üst köşesindeki CPU_PWR1 başlığı',
    requiresPart: 'board',
    category: 'power',
  },
  {
    id: 'gpu_pcie',
    label: '8-Pin PCIe Ekran Kartı Güç',
    shortLabel: '8-Pin GPU',
    targetHeaderId: 'GPU_PWR',
    requiresPolarity: false,
    color: '#a6df75',
    waypoints: [
      PSU_HARNESS_SPLIT,
      [0.31, -1.04, 0.20],
      [0.32, -0.81, 0.34],
      [0.39, -0.70, 0.34],
      [0.64, -0.56, 0.32],
      [0.66, -0.13, 0.32],
      [0.54, 0.13, 0.32],
      [0.29, 0.14, 0.32],
      [0.23, 0.064, 0.32],
    ],
    sourceDesc: 'PSU bölmesi ön kanalından ekran kartı önünden dolanan 8-pin PCIe kablosu',
    targetDesc: 'Ekran kartının sağ üst kenarındaki 8-pin güç girişi',
    requiresPart: 'gpu',
    category: 'power',
  },
  {
    id: 'ssd_sata_data',
    label: 'SATA Veri Kablosu (SSD)',
    shortLabel: 'SSD SATA',
    targetHeaderId: 'SATA1',
    requiresPolarity: false,
    color: '#53ebdc',
    waypoints: [
      [0.96, -0.085, -0.345],
      [0.95, -0.34, -0.36],
      [0.80, -0.40, -0.33],
      [0.64, -0.40, -0.29],
    ],
    sourceDesc: '2.5" SATA SSD alt 7-pin veri çıkışı (arka tabla boyunca düzenli rota)',
    targetDesc: 'Anakart sağ alt köşesindeki SATA1 yuvası',
    requiresPart: 'ssd',
    category: 'drive',
  },
  {
    id: 'ssd_sata_pwr',
    label: 'SATA Güç Kablosu (SSD)',
    shortLabel: 'SSD Güç',
    targetHeaderId: 'SSD_PWR',
    requiresPolarity: false,
    color: '#ffd166',
    waypoints: [
      PSU_HARNESS_SPLIT,
      [0.39, -1.01, -0.15],
      [0.55, -1.01, -0.16],
      [0.62, -1.04, -0.16],
      [0.68, -1.16, -0.14],
      [0.84, -1.18, -0.08],
      [1.15, -1.17, 0.15],
      [1.17, -0.94, 0.16],
      [1.17, -0.51, 0.13],
      [1.17, -0.37, -0.08],
      [1.12, -0.31, -0.36],
      [1.12, -0.22, -0.38],
      [1.12, -0.085, -0.345],
    ],
    sourceDesc: 'Sağ alt kanaldan doğrudan SSD alt 15-pin güç yuvasına çıkan SATA güç kablosu',
    targetDesc: 'Sağ bölmedeki 2.5" SATA SSD alt 15-pin güç girişi',
    requiresPart: 'ssd',
    category: 'drive',
  },
  {
    id: 'hdd_sata_data',
    label: 'SATA Veri Kablosu (HDD)',
    shortLabel: 'HDD SATA',
    targetHeaderId: 'SATA2',
    requiresPolarity: false,
    color: '#6fd3ff',
    waypoints: [
      [0.655, -0.935, -0.24],
      [0.56, -0.91, -0.26],
      [0.54, -0.64, -0.33],
      [0.50, -0.40, -0.29],
    ],
    sourceDesc: '3.5" HDD sol 7-pin SATA veri çıkışından anakart SATA2’ye uzanan veri kablosu',
    targetDesc: 'Anakart sağ alt köşesindeki SATA2 yuvası',
    requiresPart: 'hdd',
    category: 'drive',
  },
  {
    id: 'hdd_sata_pwr',
    label: 'SATA Güç Kablosu (HDD)',
    shortLabel: 'HDD Güç',
    targetHeaderId: 'HDD_PWR',
    requiresPolarity: false,
    color: '#ffd166',
    waypoints: [
      PSU_HARNESS_SPLIT,
      [0.26, -1.02, -0.06],
      [0.49, -0.96, -0.065],
      [0.61, -0.935, -0.065],
    ],
    sourceDesc: 'PSU bölmesi kablo geçidinden doğrudan HDD 15-pin güç yuvasına uzanan SATA güç kablosu',
    targetDesc: 'Alt kızaktaki 3.5" HDD sol 15-pin güç girişi',
    requiresPart: 'hdd',
    category: 'drive',
  },
  {
    id: 'cpu_fan',
    label: 'İşlemci Fanı PWM (4-Pin)',
    shortLabel: 'CPU_FAN',
    targetHeaderId: 'CPU_FAN1',
    requiresPolarity: false,
    color: '#64f0c8',
    waypoints: [
      [-0.54, 1.00, -0.10],
      [-0.53, 1.12, -0.22],
      [-0.52, 1.24, -0.30],
    ],
    sourceDesc: 'Kule soğutucu üst kenarından çıkan PWM fan kablosu',
    targetDesc: 'Anakart üst kenarındaki CPU_FAN1 başlığı',
    requiresPart: 'cooler',
    category: 'fan',
  },
  {
    id: 'sys_fan',
    label: 'Kasa Fanı PWM (SYS_FAN)',
    shortLabel: 'SYS_FAN',
    targetHeaderId: 'SYS_FAN1',
    requiresPolarity: false,
    color: '#9bbcff',
    waypoints: [
      [0.86, 0.92, -0.47],
      [0.82, 0.92, -0.34],
      [0.72, 0.92, -0.28],
      [0.64, 0.92, -0.30],
    ],
    sourceDesc: 'Sağ üst kablo kanalından çıkan kasa ön fanı PWM kablosu',
    targetDesc: 'Anakart sağ üst kenarındaki SYS_FAN1 başlığı',
    requiresPart: 'board',
    category: 'fan',
  },
]

export const MANUAL_PAGES: ManualPageDef[] = [
  {
    index: 0,
    title: '1. Kasa Yan Kapağını Açma',
    partName: 'Zalman S2 Eğitim Kasası (Tezgâhta)',
    whereText: 'Montaj tezgâhındaki kasanın yan cam kapağını açarak anakart ve disk bölmelerine erişim sağla.',
    checkText: 'Yan kapak tamamen açılmalı ki anakart ve yükselticiler erişilebilir olsun.',
    camera: { pos: [2.6, 1.5, 6.2], target: [0.3, -0.1, 0] },
    diagram: 'side_panel',
  },
  {
    index: 1,
    title: '2. Anakart Montajı & 6 Vida',
    partName: 'MSI B550M PRO Anakart + 6× Anakart Vidası',
    whereText: 'Önce anakart deliklerini kasa yükselticileriyle hizala, anakartı kasaya sürükleyip bırak veya tak, ardından 6 vidayı tek tek deliklere koyup tornavidayla sonuna kadar sık.',
    checkText: '6 vidanın tamamı yüzeye oturmalı (%100). Eksik veya gevşek vida kısa devre ve temassızlık riski yaratır.',
    camera: { pos: [-0.2, 0.55, 3.6], target: [-0.30, 0.38, -0.35] },
    diagram: 'motherboard',
  },
  {
    index: 2,
    title: '3. İşlemci (CPU) & Soket Mandalı',
    partName: 'AMD Ryzen 5 5600 İşlemci',
    whereText: 'AM4 soket mandalını yukarı kaldır. İşlemci sol üst köşesindeki altın üçgeni soket üçgeniyle (0°) hizala, sokete sürükleyip oturt ve mandalı kapat.',
    checkText: 'İşlemci zorlamadan yerleşmeli ve soket mandalı kilitlenmiş olmalıdır.',
    camera: { pos: [-0.45, 0.85, 1.75], target: [-0.54, 0.76, -0.32] },
    diagram: 'cpu',
  },
  {
    index: 3,
    title: '4. Çift Kanal Bellek (RAM) & Çentikler',
    partName: '2× Kingston FURY 8 GB DDR4',
    whereText: 'MSI B550M PRO anakartta çift kanal için A2 ★ ve B2 ★ yuvaları kullanılır. Önce iki yuvanın yan çentiklerini (mandallarını) aç, bellek çentiğini hizala, ardından iki modülü yuvalarına sürükleyip tak.',
    checkText: 'A2 ve B2 çentikleri açılıp modüller oturtulduğunda mandallar otomatik kapanarak kilitlenir.',
    camera: { pos: [0.22, 0.80, 1.85], target: [0.22, 0.67, -0.30] },
    diagram: 'ram',
  },
  {
    index: 4,
    title: '5. Termal Macun (Tam Orta · İdeal) & Soğutucu',
    partName: 'Termal Macun Şırıngası + 4 Vidalı Kule Soğutucu',
    whereText: 'Şırıngayı alıp işlemcinin tam ortasına hedefle ve sol tuşu basılı tutarak bezelye boyutunda (%45–%85) macun sık. Az sürersen ısınır, fazla sürersen taşar! Ardından soğutucuyu oturtup dış braket kulaklarındaki 4 vidayı 1 → 2 → 3 → 4 çapraz sırayla sık.',
    checkText: 'Macun tam ortada ve ideal miktarda (%45–%85) olmalı; 4 soğutucu vidası çapraz sırayla sıkılmalıdır.',
    camera: { pos: [-0.35, 0.90, 2.0], target: [-0.54, 0.76, -0.18] },
    diagram: 'cooler',
  },
  {
    index: 5,
    title: '6. SSD ve HDD Montajı (4 HDD Vidası)',
    partName: 'Samsung 870 EVO 2.5" SSD + Seagate 3.5" HDD',
    whereText: '2.5" SATA SSD’yi kasanın sağ yan bölmesine (2 vida), 3.5" HDD’yi alt sağ disk kızağına yerleştirip 4 köşe vidasının tamamını sık.',
    checkText: 'SSD’nin 2 ve 3.5" HDD’nin 4 sabitleme vidası (toplam 6 vida) tamamen sıkılmış olmalıdır.',
    camera: { pos: [1.55, -0.15, 2.7], target: [1.0, -0.25, -0.2] },
    diagram: 'drives',
  },
  {
    index: 6,
    title: '7. Ekran Kartı (PCIe Çentiği & Arka Braket)',
    partName: 'AMD Radeon RX 6600',
    whereText: 'Önce kasa sol arka PCIe yuvası kapağını sök ve anakarttaki PCIe x16 yuvasının sağ ucundaki kilitleme çentiğini aç. Ardından kartı PCIe x16 yuvasına sürükleyip oturt (çentik otomatik kilitlenir) ve sol bağlantı ayağı vidasını sık.',
    checkText: 'PCIe arka kapağı sökülmüş, PCIe x16 çentiği açılıp kart oturtulunca kilitlenmiş ve 1 braket vidası sıkılmış olmalıdır.',
    camera: { pos: [-0.55, -0.20, 2.55], target: [-0.65, -0.25, -0.05] },
    diagram: 'gpu',
  },
  {
    index: 7,
    title: '8. Güç Kaynağı (Fan Yönü & 4 Arka Vida)',
    partName: 'FSP Hydro K 600W PSU',
    whereText: 'PSU fanının soğuk hava için AŞAĞI baktığından emin ol. Bölmesine yerleştir ve kasa arkasından 4 vidayı tek tek sık.',
    checkText: 'Fan yönü aşağı bakmalı ve arka duvardaki 4 PSU vidası tamamen sıkılmalıdır.',
    camera: { pos: [-3.4, -0.95, 1.3], target: [-1.1, -1.16, 0] },
    diagram: 'psu',
  },
  {
    index: 8,
    title: '9. Ön Panel Kabloları (JFP1 Şeması)',
    partName: 'POWER SW, RESET SW, HDD LED, POWER LED',
    whereText: 'Kabloyu doğrudan 3D başlıktaki hedefine sürükle veya seç→hedefle. LED kablolarında (+ sol / − sağ) polaritesi zorunludur; POWER SW ve RESET SW anahtar kablolarında polarite aranmaz.',
    checkText: 'Üst sıra: Pin 2+/4− POWER LED, Pin 6-8 POWER SW. Alt sıra: Pin 1+/3− HDD LED, Pin 5-7 RESET SW.',
    camera: { pos: [0.10, -0.46, 1.48], target: [0.10, -0.49, -0.30] },
    diagram: 'front_panel',
  },
  {
    index: 9,
    title: '10. Kasa Ön USB 3.0 & HD_AUDIO',
    partName: 'Ön USB 3.0 + HD_AUDIO Kabloları',
    whereText: 'Mavi 19-pin USB 3.0 kablosunu anakart sağ kenarındaki JUSB3 başlığına, ön ses kablosunu sol alt köşedeki HD_AUDIO (JAUD1) başlığına sürükleyip bağla.',
    checkText: 'Her iki ön kasa kablosu da kendi yuvasına eksiksiz takılmalıdır.',
    camera: { pos: [-0.25, -0.25, 2.95], target: [-0.25, -0.30, -0.28] },
    diagram: 'case_io',
  },
  {
    index: 10,
    title: '11. Ana Güç Kabloları (24-Pin, CPU, GPU)',
    partName: '24-Pin ATX, 8-Pin CPU/EPS, 8-Pin PCIe',
    whereText: '24-pin ATX kablosunu sağ kenar ATX_PWR1’e, 8-pin CPU/EPS kablosunu sol üst CPU_PWR1’e ve 8-pin PCIe kablosunu ekran kartına sürükleyip bağla.',
    checkText: 'Sol üst köşedeki CPU_PWR1 kablosu unutulursa sistem görüntü vermez!',
    camera: { pos: [-0.25, 0.35, 3.65], target: [-0.25, 0.30, -0.2] },
    diagram: 'power_cables',
  },
  {
    index: 11,
    title: '12. Disk & Fan Kabloları ve İlk Açılış',
    partName: 'SATA Veri/Güç + CPU_FAN1 + SYS_FAN1',
    whereText: 'SSD ve HDD’ye hem SATA veri (SATA1/SATA2) hem SATA güç kablolarını bağla. Soğutucu fanını CPU_FAN1’e, kasa fanını SYS_FAN1’e tak ve güç düğmesine bas!',
    checkText: 'Tüm vidalar, soğutucu, fanlar ve kablolar tamamsa BIOS / POST açılış ekranı gelecektir.',
    camera: { pos: [0.4, 0.25, 3.8], target: [0.3, 0.0, -0.15] },
    diagram: 'drive_fan_cables',
  },
]

export function getPartDef(id: TrainingPartId) {
  return TRAINING_PARTS.find((p) => p.id === id)!
}

export function getScrewDef(id: ScrewId) {
  return SCREWS.find((s) => s.id === id)!
}

export function getCableDef(id: CableId) {
  return CABLES.find((c) => c.id === id)!
}

export function getHeaderDef(id: HeaderId) {
  return HEADERS.find((h) => h.id === id)!
}

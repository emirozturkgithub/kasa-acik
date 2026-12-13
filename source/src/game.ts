import {
  catalog,
  categoryLabels,
  fmt,
  labels,
  parts,
  ramSlots,
  slotCategory,
  slots,
  sockets,
  type Part,
  type PartCategory,
  type RamSlot,
  type Slot,
} from './catalog'

export type Build = Partial<Record<Slot, string>>
export type GameMode = 'career' | 'sandbox'

export type RamMode =
  | 'none'
  | 'single'
  | 'single-misplaced'
  | 'dual-asym'
  | 'dual'
  | 'dual-optimal'
  | 'flex'
  | 'dual-quad-mixed'
  | 'dual-quad'

export interface RamAnalysis {
  mode: RamMode
  label: string
  detail: string
  totalGb: number
  stickCount: number
  isDualChannel: boolean
  isOptimal: boolean
  ramMultiplier: number
  cpuBonusRatio: number
  occupiedSlots: RamSlot[]
  recommendedSlots: RamSlot[]
}

export interface OrderRequirements {
  requireDualChannel?: boolean
  minGpu?: string
  minCpu?: string
  minRamGb?: number
  gpuBrand?: 'AMD' | 'NVIDIA'
  minStorageGb?: number
  requireLiquidCooling?: boolean
}

export interface Order {
  id: number
  templateId?: string
  customer: string
  purpose: string
  budget: number
  minimum: number
  note: string
  requirements: OrderRequirements
}

export interface BenchmarkBreakdownItem {
  label: string
  points: number
  detail: string
}

export interface BottleneckInfo {
  side: 'balanced' | 'cpu' | 'gpu'
  pct: number
  label: string
  detail: string
}

export interface PowerState {
  stage: 'off' | 'no_power' | 'power_no_post' | 'post_ok'
  hasElectricalPower: boolean
  postOk: boolean
  label: string
  detail: string
  missingForPost: string[]
}

export interface BenchmarkResult {
  score: number
  ram: RamAnalysis
  totalTdp: number
  psuWattage: number
  psuOk: boolean
  cpuTemp: number
  thermalThrottled: boolean
  bottleneck: BottleneckInfo
  warnings: string[]
  breakdown: BenchmarkBreakdownItem[]
}

export interface Sold {
  order: Order
  build: Build
  score: number
  cost: number
  profit: number
  ramMode: RamMode
  thermalPaste: boolean
  status: 'satıldı'
}

export interface Game {
  version: 2
  mode: GameMode
  balance: number
  reputation: number
  inventory: Record<string, number>
  build: Build
  thermalPaste: boolean
  poweredOn: boolean
  offers: Order[]
  activeOrderId: number
  nextOrderSeq: number
  benchmark: BenchmarkResult | null
  sales: Sold[]
}

const firstNames = ['Ece', 'Arda', 'Selin', 'Deniz', 'Alper', 'İpek', 'Baran', 'Duru', 'Kerem', 'Defne', 'Emre', 'Merve']
const lastNames = ['Aydın', 'Yıldız', 'Öztürk', 'Kaya', 'Demir', 'Aksoy', 'Eren', 'Şahin', 'Çelik', 'Koç', 'Arslan', 'Yılmaz']

interface OfferTemplate {
  id: string
  purpose: string
  budget: number
  minimum: number
  note: string
  requirements: OrderRequirements
  minReputation: number
}

const offerTemplates: OfferTemplate[] = [
  {
    id: 'gaming_1080p',
    purpose: '1080p Oyun Bilgisayarı',
    budget: 21000,
    minimum: 4900,
    note: '1080p çözünürlükte oyun oynuyorum. En az RX 6600 seviyesinde bir ekran kartı ve 16 GB bellek istiyorum.',
    requirements: { minGpu: 'rx6600', minRamGb: 16 },
    minReputation: 0,
  },
  {
    id: 'esports_dual',
    purpose: 'E-Spor Rekabetçi Sistem',
    budget: 23500,
    minimum: 5250,
    note: 'Rekabetçi oyunlarda akıcı görüntü istiyorum. İki belleği A2 ve B2 yuvalarına takabilir misin?',
    requirements: { minCpu: 'r5', minGpu: 'rx6600', requireDualChannel: true, minRamGb: 16 },
    minReputation: 0,
  },
  {
    id: 'video_editing_4k',
    purpose: 'Video Kurgu İstasyonu',
    budget: 27500,
    minimum: 6100,
    note: '4K videolar düzenliyorum. Kurgu için güçlü bir işlemci ve en az 1 TB depolama gerekiyor.',
    requirements: { minCpu: 'i5', requireDualChannel: true, minRamGb: 32, minStorageGb: 1000 },
    minReputation: 0,
  },
  {
    id: 'stream_design_nv',
    purpose: 'Yayın & Tasarım Bilgisayarı',
    budget: 29500,
    minimum: 6400,
    note: 'Oyun oynarken yayın yapacağım. NVIDIA ekran kartıyla görüntüyü kodlamak istiyorum.',
    requirements: { minGpu: 'rtx4060', requireDualChannel: true, minRamGb: 32, gpuBrand: 'NVIDIA' },
    minReputation: 1,
  },
  {
    id: 'quiet_1440p',
    purpose: 'Sessiz 1440p Oyun Kulesi',
    budget: 35000,
    minimum: 8200,
    note: '1440p oyunlar için en az RX 7800 XT seviyesinde bir ekran kartı istiyorum.',
    requirements: { minGpu: 'rx7800', requireDualChannel: true, minRamGb: 32, minStorageGb: 1000 },
    minReputation: 2,
  },
  {
    id: 'render_ai_3d',
    purpose: '3D Render & Yapay Zekâ İstasyonu',
    budget: 43500,
    minimum: 9800,
    note: '3D sahneler ve yapay zekâ projeleri için güçlü bir NVIDIA kartına ve sıvı soğutmaya ihtiyacım var.',
    requirements: { minGpu: 'rtx4070ti', minCpu: 'r7x3d',
      requireDualChannel: true,
      minRamGb: 32,
      gpuBrand: 'NVIDIA',
      minStorageGb: 1000,
      requireLiquidCooling: true,
    },
    minReputation: 3,
  },
  {
    id: 'flagship_4k',
    purpose: 'Amiral Gemisi 4K Sistem',
    budget: 49000,
    minimum: 11200,
    note: '4K oyunlar için RTX 4070 Ti seviyesinde grafik gücü ve 2 TB depolama istiyorum.',
    requirements: { minGpu: 'rtx4070ti', minCpu: 'r7800',
      requireDualChannel: true,
      minRamGb: 64,
      minStorageGb: 2000,
      requireLiquidCooling: true,
    },
    minReputation: 4,
  },
  {
    id: 'photo_studio', purpose: 'Fotoğraf stüdyosu', budget: 26800, minimum: 5900,
    note: 'Yüksek çözünürlüklü fotoğraflarımı saklayacağım. Arşivim için 2 TB SSD istiyorum.',
    requirements: { minCpu: 'i5', minStorageGb: 2000, minRamGb: 32 },
    minReputation: 1,
  },
  {
    id: 'simulation', purpose: 'Simülasyon bilgisayarı', budget: 34300, minimum: 8100,
    note: 'Aynı anda birden fazla simülasyon çalıştırıyorum. İşlemci gücü ve bellek benim için öncelikli.',
    requirements: { minCpu: 'r7800', requireDualChannel: true, minRamGb: 64, minStorageGb: 1000 },
    minReputation: 2,
  },
]

const pickWith = <T,>(list: T[], rng: () => number): T =>
  list[Math.min(list.length - 1, Math.floor(rng() * list.length))]

export function getOrderTemplateId(order: Order): string | undefined {
  if (order.templateId && offerTemplates.some((t) => t.id === order.templateId)) {
    return order.templateId
  }
  return offerTemplates.find((t) => t.purpose === order.purpose)?.id
}

export function orderNeedsA2B2(order: Order): boolean {
  return getOrderTemplateId(order) === 'esports_dual'
}

export function meetsOrderRamPlacement(build: Build, order: Order, ram = analyzeRam(build)): boolean {
  return ram.isDualChannel && (!orderNeedsA2B2(order) || Boolean(build.ramA2 && build.ramB2))
}

export function createOrder(
  id: number,
  reputation: number,
  templateIndex?: number,
  excludeTemplateIds?: Iterable<string>,
  rng: () => number = Math.random
): Order {
  const eligible = offerTemplates.filter((t) => t.minReputation <= reputation)
  const basePool = eligible.length ? eligible : [offerTemplates[0]]
  let pool = basePool
  if (excludeTemplateIds) {
    const excluded = new Set(excludeTemplateIds)
    const uniquePool = basePool.filter((t) => !excluded.has(t.id))
    if (uniquePool.length > 0) {
      pool = uniquePool
    }
  }
  const tpl =
    templateIndex !== undefined
      ? offerTemplates[templateIndex % offerTemplates.length]
      : pickWith(pool, rng)
  const variance = id === 1 ? 0 : Math.round(((rng() * 2 - 1) * 400) / 100) * 100
  return {
    id,
    templateId: tpl.id,
    customer: `${pickWith(firstNames, rng)} ${pickWith(lastNames, rng)}`,
    purpose: tpl.purpose,
    budget: tpl.budget + variance,
    minimum: tpl.minimum,
    note: tpl.note,
    requirements: { ...tpl.requirements },
  }
}

export function generateOffers(
  startId: number,
  reputation: number,
  isInitial = false,
  rng: () => number = Math.random
): { offers: Order[]; nextOrderSeq: number } {
  if (isInitial) {
    const o1 = createOrder(startId, 0, 0, undefined, rng)
    const o2 = createOrder(startId + 1, 0, 1, undefined, rng)
    const o3 = createOrder(startId + 2, 0, 2, undefined, rng)
    return { offers: [o1, o2, o3], nextOrderSeq: startId + 3 }
  }
  const eligible = offerTemplates
    .map((tpl, idx) => ({ tpl, idx }))
    .filter((x) => x.tpl.minReputation <= reputation)
  const chosenIndices: number[] = []
  const pool = [...eligible]
  while (chosenIndices.length < 3 && pool.length > 0) {
    const pickIdx = Math.min(pool.length - 1, Math.floor(rng() * pool.length))
    chosenIndices.push(pool.splice(pickIdx, 1)[0].idx)
  }
  while (chosenIndices.length < 3) {
    chosenIndices.push(chosenIndices.length % eligible.length)
  }
  const offers = chosenIndices.map((tplIdx, offset) =>
    createOrder(startId + offset, reputation, tplIdx, undefined, rng)
  )
  return { offers, nextOrderSeq: startId + 3 }
}

export function newGame(mode: GameMode = 'career'): Game {
  const { offers, nextOrderSeq } = generateOffers(1, 0, true)
  return {
    version: 2,
    mode,
    balance: mode === 'sandbox' ? 9999999 : 25000,
    reputation: 0,
    inventory: {},
    build: {},
    thermalPaste: false,
    poweredOn: false,
    offers,
    activeOrderId: offers[0].id,
    nextOrderSeq,
    benchmark: null,
    sales: [],
  }
}

export function activeOrder(game: Game): Order {
  return game.offers.find((o) => o.id === game.activeOrderId) ?? game.offers[0]
}

export function getShopLevel(reputation: number): { name: string; level: number; nextAt: number | null } {
  if (reputation >= 8) return { name: 'Efsane Atölye', level: 5, nextAt: null }
  if (reputation >= 5) return { name: 'Baş Usta', level: 4, nextAt: 8 }
  if (reputation >= 3) return { name: 'Usta', level: 3, nextAt: 5 }
  if (reputation >= 1) return { name: 'Kalfa', level: 2, nextAt: 3 }
  return { name: 'Çırak', level: 1, nextAt: 1 }
}

// CRITICAL FIX: PSU only requires 'case' (matches 3D pin visibility and real PC building)
export const parents: Record<Slot, Slot[]> = {
  case: [],
  board: ['case'],
  psu: ['case'],
  cpu: ['board'],
  ramA1: ['board'],
  ramA2: ['board'],
  ramB1: ['board'],
  ramB2: ['board'],
  gpu: ['board'],
  ssd: ['board'],
  cooler: ['cpu'],
}

export const requiredBaseSlots: Slot[] = ['case', 'board', 'cpu', 'gpu', 'cooler', 'ssd', 'psu']

export function analyzeRam(build: Build): RamAnalysis {
  const occupiedSlots = ramSlots.filter((s) => Boolean(build[s]))
  const sticks = occupiedSlots.map((s) => parts[build[s]!]).filter(Boolean)
  const stickCount = sticks.length
  const totalGb = sticks.reduce((sum, p) => sum + (p.ramGb ?? 0), 0)

  const chA = (['ramA1', 'ramA2'] as RamSlot[]).filter((s) => Boolean(build[s])).length
  const chB = (['ramB1', 'ramB2'] as RamSlot[]).filter((s) => Boolean(build[s])).length
  const allMatch = sticks.length > 0 && sticks.every((p) => p.id === sticks[0].id)

  if (stickCount === 0) {
    return {
      mode: 'none',
      label: 'Bellek Takılı Değil',
      detail: 'En iyi çift kanal performansı için eşleşen iki belleği A2 ve B2 yuvalarına tak.',
      totalGb: 0,
      stickCount: 0,
      isDualChannel: false,
      isOptimal: false,
      ramMultiplier: 1,
      cpuBonusRatio: 0,
      occupiedSlots,
      recommendedSlots: ['ramA2', 'ramB2'],
    }
  }

  if (stickCount === 1) {
    return {
      mode: 'single',
      label: 'Tek Kanal (1 Modül)',
      detail: 'Tek modül yarı bellek bant genişliğiyle çalışır. Karşı kanala (A2+B2) ikinci bir eş modül takarak +%25 RAM ve +%6 CPU performansı kazanabilirsin.',
      totalGb,
      stickCount,
      isDualChannel: false,
      isOptimal: false,
      ramMultiplier: 1,
      cpuBonusRatio: 0,
      occupiedSlots,
      recommendedSlots: occupiedSlots[0].startsWith('ramA') ? ['ramB2'] : ['ramA2'],
    }
  }

  if (stickCount === 2) {
    if (chA === 2 || chB === 2) {
      return {
        mode: 'single-misplaced',
        label: 'Tek Kanal (Yanlış Yerleşim!)',
        detail: 'İki modül de aynı bellek kanalında! Bir modülü söküp karşı kanala (A2 + B2) takarsan Çift Kanal aktif olur.',
        totalGb,
        stickCount,
        isDualChannel: false,
        isOptimal: false,
        ramMultiplier: 1,
        cpuBonusRatio: 0,
        occupiedSlots,
        recommendedSlots: ['ramA2', 'ramB2'],
      }
    }

    if (build.ramA2 && build.ramB2 && allMatch) {
      return {
        mode: 'dual-optimal',
        label: 'Çift Kanal Optimal (A2 + B2)',
        detail: 'A2 + B2 birincil yuvalarında tam uyumlu Çift Kanal! +%25 RAM ve +%6 CPU bellek bant genişliği kazancı.',
        totalGb,
        stickCount,
        isDualChannel: true,
        isOptimal: true,
        ramMultiplier: 1.25,
        cpuBonusRatio: 0.06,
        occupiedSlots,
        recommendedSlots: [],
      }
    }

    if (build.ramA1 && build.ramB1 && allMatch) {
      return {
        mode: 'dual',
        label: 'Çift Kanal (A1 + B1)',
        detail: 'Çift Kanal etkin (+%20 RAM, +%4 CPU). A2 + B2 yuvaları tercih edilirse sinyal kararlılığıyla +%25’e çıkar.',
        totalGb,
        stickCount,
        isDualChannel: true,
        isOptimal: false,
        ramMultiplier: 1.2,
        cpuBonusRatio: 0.04,
        occupiedSlots,
        recommendedSlots: ['ramA2', 'ramB2'],
      }
    }

    return {
      mode: 'dual-asym',
      label: allMatch ? 'Çift Kanal (Çapraz Yuva)' : 'Çift Kanal (Karma Modül)',
      detail: allMatch
        ? 'Çapraz yuvalarda Çift Kanal (+%12 RAM, +%2 CPU). Aynı eşleşen yuvalar (A2 + B2) daha hızlıdır.'
        : 'Farklı kapasite/hızda modüller asimetrik Çift Kanal modunda çalışıyor (+%12 RAM, +%2 CPU).',
      totalGb,
      stickCount,
      isDualChannel: true,
      isOptimal: false,
      ramMultiplier: 1.12,
      cpuBonusRatio: 0.02,
      occupiedSlots,
      recommendedSlots: ['ramA2', 'ramB2'],
    }
  }

  if (stickCount === 3) {
    return {
      mode: 'flex',
      label: 'Flex Mod (3 Modül)',
      detail: '3 modülle karma Flex bellek erişimi (+%10 RAM, +%2 CPU). 2 veya 4 eşleşen modül daha verimlidir.',
      totalGb,
      stickCount,
      isDualChannel: true,
      isOptimal: false,
      ramMultiplier: 1.1,
      cpuBonusRatio: 0.02,
      occupiedSlots,
      recommendedSlots: ramSlots.filter((s) => !build[s]),
    }
  }

  if (allMatch) {
    return {
      mode: 'dual-quad',
      label: 'Tam Dolu Çift Kanal (4 DIMM)',
      detail: 'Tüm 4 yuva eşleşen modüllerle dolu! Maksimum Çift Kanal bant genişliği (+%30 RAM, +%8 CPU).',
      totalGb,
      stickCount,
      isDualChannel: true,
      isOptimal: true,
      ramMultiplier: 1.3,
      cpuBonusRatio: 0.08,
      occupiedSlots,
      recommendedSlots: [],
    }
  }

  return {
    mode: 'dual-quad-mixed',
    label: '4 DIMM Karma Çift Kanal',
    detail: '4 yuva dolu ancak modüller farklı kapasite/seride (+%20 RAM, +%5 CPU).',
    totalGb,
    stickCount,
    isDualChannel: true,
    isOptimal: false,
    ramMultiplier: 1.2,
    cpuBonusRatio: 0.05,
    occupiedSlots,
    recommendedSlots: [],
  }
}

export function missingSlots(build: Build): string[] {
  const missing: string[] = []
  for (const s of requiredBaseSlots) {
    if (!build[s]) missing.push(labels[s])
  }
  if (!ramSlots.some((s) => Boolean(build[s]))) {
    missing.push('Bellek (en az 1 DIMM)')
  }
  return missing
}

export function canTest(build: Build): boolean {
  return missingSlots(build).length === 0
}

export function evaluateBuild(build: Build, thermalPaste: boolean): BenchmarkResult {
  const ram = analyzeRam(build)
  const breakdown: BenchmarkBreakdownItem[] = []
  const warnings: string[] = []

  const casePart = parts[build.case ?? '']
  const boardPart = parts[build.board ?? '']
  const cpuPart = parts[build.cpu ?? '']
  const gpuPart = parts[build.gpu ?? '']
  const coolerPart = parts[build.cooler ?? '']
  const ssdPart = parts[build.ssd ?? '']
  const psuPart = parts[build.psu ?? '']

  let totalTdp = 15 // kasa ön fanları & sistem taban çekişi
  for (const s of slots) {
    const p = parts[build[s] ?? '']
    if (p) totalTdp += p.tdp
  }
  const psuWattage = psuPart?.wattage ?? 0
  const psuOk = psuWattage >= totalTdp
  if (psuPart && !psuOk) {
    warnings.push(`Güç kaynağı yetersiz: sistem ${totalTdp} W çekiyor, PSU ${psuWattage} W.`)
  }

  // Thermal calculation
  const cpuBaseTdp = cpuPart?.tdp ?? 65
  const coolingCap = coolerPart?.coolingWatt ?? 150
  const caseAirflow = casePart?.airflow ?? 0
  const pastePenalty = cpuPart && !thermalPaste ? 22 : 0
  const tdpRatio = cpuBaseTdp / Math.max(80, coolingCap)
  const cpuTemp = Math.round(38 + tdpRatio * 44 - caseAirflow + pastePenalty)
  const thermalThrottled = Boolean(cpuPart && coolerPart && (!thermalPaste || cpuTemp >= 88))

  if (cpuPart && coolerPart && !thermalPaste) {
    warnings.push('Termal macun sürülmedi! İşlemci +22 °C daha sıcak çalışıyor ve %12 termal kısılmaya uğradı.')
  } else if (cpuPart && coolerPart && cpuTemp >= 88) {
    warnings.push(`Yüksek işlemci sıcaklığı (${cpuTemp} °C)! Daha güçlü bir soğutucu veya daha iyi hava akışlı kasa önerilir.`)
  }

  if (ram.mode === 'single-misplaced') {
    warnings.push('İki RAM modülü de aynı kanala takılmış! Çift kanal için modülleri A2 ve B2 yuvalarına yerleştir.')
  } else if (ram.mode === 'single') {
    warnings.push('Tek kanal bellek kurulumu performansı sınırlıyor.')
  }

  // Score breakdown
  let cpuPoints = cpuPart?.points ?? 0
  if (cpuPart) {
    const dualBonus = Math.round(cpuPart.points * ram.cpuBonusRatio)
    const throttlePenalty = thermalThrottled ? Math.round(cpuPart.points * 0.12) : 0
    cpuPoints = Math.max(0, cpuPart.points + dualBonus - throttlePenalty)
    const noteParts = [`Temel ${cpuPart.points}`]
    if (dualBonus > 0) noteParts.push(`+${dualBonus} Çift Kanal`)
    if (throttlePenalty > 0) noteParts.push(`-${throttlePenalty} Isı Kısma`)
    breakdown.push({ label: cpuPart.name, points: cpuPoints, detail: noteParts.join(' · ') })
  }

  let ramRaw = 0
  for (const rs of ramSlots) {
    const rp = parts[build[rs] ?? '']
    if (rp) ramRaw += rp.points
  }
  const ramPoints = Math.round(ramRaw * ram.ramMultiplier)
  if (ramRaw > 0) {
    breakdown.push({
      label: `Bellek (${ram.totalGb} GB · ${ram.stickCount} modül)`,
      points: ramPoints,
      detail: `${ram.label} (×${ram.ramMultiplier.toFixed(2)})`,
    })
  }

  const gpuPoints = gpuPart?.points ?? 0
  if (gpuPart) {
    breakdown.push({ label: gpuPart.name, points: gpuPoints, detail: `${gpuPart.tdp} W` })
  }

  const coolerPoints = coolerPart?.points ?? 0
  if (coolerPart) {
    breakdown.push({
      label: coolerPart.name,
      points: coolerPoints,
      detail: `${coolerPart.coolingWatt} W kapasite`,
    })
  }

  const ssdPoints = ssdPart?.points ?? 0
  if (ssdPart) {
    breakdown.push({ label: ssdPart.name, points: ssdPoints, detail: ssdPart.spec })
  }

  const platformPoints = (casePart?.points ?? 0) + (boardPart?.points ?? 0) + (psuPart?.points ?? 0)
  if (platformPoints > 0) {
    breakdown.push({
      label: 'Kasa / Anakart / PSU Kalite Bonusu',
      points: platformPoints,
      detail: 'Hava akışı, VRM ve güç verimliliği',
    })
  }

  const score = cpuPoints + ramPoints + gpuPoints + coolerPoints + ssdPoints + platformPoints

  // Deterministic CPU / GPU balance (bottleneck) analysis — telemetry only, preserves exact score formula
  let bottleneck: BottleneckInfo = {
    side: 'balanced',
    pct: 0,
    label: 'Dengeli',
    detail: 'CPU ve GPU birlikte dengeli çalışıyor.',
  }
  if (cpuPart && gpuPart && cpuPoints > 0 && gpuPoints > 0) {
    // Expected healthy GPU:CPU points ratio in this catalog is ~1.50
    const expectedGpu = cpuPoints * 1.5
    const ratio = gpuPoints / expectedGpu
    if (ratio > 1.32) {
      const pct = Math.min(48, Math.round(((ratio - 1.15) / ratio) * 100))
      bottleneck = {
        side: 'cpu',
        pct,
        label: `CPU Darboğazı (~%${pct})`,
        detail: `${cpuPart.name}, ${gpuPart.name} ekran kartının tam potansiyelini sınırlıyor.`,
      }
      if (pct >= 20) {
        warnings.push(`İşlemci darboğazı (~%${pct}): ${gpuPart.name} için daha güçlü bir işlemci önerilir.`)
      }
    } else if (ratio < 0.72) {
      const pct = Math.min(48, Math.round(((0.88 - ratio) / 0.88) * 100))
      bottleneck = {
        side: 'gpu',
        pct,
        label: `GPU Darboğazı (~%${pct})`,
        detail: `${gpuPart.name}, ${cpuPart.name} işlemcisine göre grafik tarafında daha zayıf kalıyor.`,
      }
      if (pct >= 20) {
        warnings.push(`Ekran kartı darboğazı (~%${pct}): Oyun performansı için daha güçlü bir ekran kartı önerilir.`)
      }
    }
  }

  return {
    score,
    ram,
    totalTdp,
    psuWattage,
    psuOk,
    cpuTemp,
    thermalThrottled,
    bottleneck,
    warnings,
    breakdown,
  }
}

export function evaluatePowerState(build: Build, thermalPaste: boolean, poweredOn: boolean): PowerState {
  const evalInfo = evaluateBuild(build, thermalPaste)
  const missing = missingSlots(build)

  if (!build.psu || !build.board) {
    return {
      stage: 'no_power',
      hasElectricalPower: false,
      postOk: false,
      label: 'Güç Yok',
      detail: !build.psu
        ? 'Güç kaynağı (PSU) takılmadı.'
        : 'Ön panel güç anahtarı için anakart takılmalı.',
      missingForPost: missing,
    }
  }

  if (!evalInfo.psuOk) {
    return {
      stage: 'no_power',
      hasElectricalPower: false,
      postOk: false,
      label: 'PSU Yetersiz',
      detail: `Sistem ${evalInfo.totalTdp} W çekiyor, PSU yalnızca ${evalInfo.psuWattage} W.`,
      missingForPost: missing,
    }
  }

  if (!poweredOn) {
    return {
      stage: 'off',
      hasElectricalPower: false,
      postOk: false,
      label: 'Beklemede',
      detail: 'Güç düğmesine basarak sistemi açabilirsin.',
      missingForPost: missing,
    }
  }

  if (missing.length > 0) {
    return {
      stage: 'power_no_post',
      hasElectricalPower: true,
      postOk: false,
      label: 'Güç Var · POST Başarısız',
      detail: `Fanlar ve güç hattı aktif ancak POST için eksik donanım var: ${missing.join(', ')}.`,
      missingForPost: missing,
    }
  }

  return {
    stage: 'post_ok',
    hasElectricalPower: true,
    postOk: true,
    label: 'POST Başarılı',
    detail: evalInfo.thermalThrottled
      ? `Sistem açıldı ve UstaBench’e hazır, ancak yüksek CPU sıcaklığı (${evalInfo.cpuTemp} °C) tespit edildi.`
      : `Tüm bileşenler POST kontrolünü geçti (${evalInfo.cpuTemp} °C). UstaBench testine hazır.`,
    missingForPost: [],
  }
}

export function points(build: Build, thermalPaste = true): number {
  return evaluateBuild(build, thermalPaste).score
}

export function isBuildCompatibleWithPart(build: Build, part: Part): { ok: boolean; reason: string } {
  const board = parts[build.board ?? '']
  const cpu = parts[build.cpu ?? '']

  if (part.slot === 'cpu' && board && board.socket !== part.socket) {
    return { ok: false, reason: `${board.socket} anakart ile uyumsuz (${part.socket})` }
  }
  if (part.slot === 'ram' && board && board.ddr !== part.ddr) {
    return { ok: false, reason: `${board.ddr} anakart ile uyumsuz (${part.ddr})` }
  }
  if (part.slot === 'board') {
    if (cpu && cpu.socket !== part.socket) {
      return { ok: false, reason: `Takılı ${cpu.name} (${cpu.socket}) ile uyumsuz` }
    }
    const ram = ramSlots.map((s) => parts[build[s] ?? '']).find(Boolean)
    if (ram && ram.ddr !== part.ddr) {
      return { ok: false, reason: `Takılı ${ram.ddr} bellek ile uyumsuz` }
    }
  }
  return { ok: true, reason: 'Sistemle uyumlu' }
}

export interface CompatibilityResult {
  ok: boolean
  reason: string
  source?: 'build' | 'inventory'
}

export function getEffectiveCompatibility(
  build: Build,
  inventory: Record<string, number>,
  part: Part
): CompatibilityResult {
  const base = isBuildCompatibleWithPart(build, part)
  if (!base.ok) return { ...base, source: 'build' }

  const invParts = Object.entries(inventory)
    .filter(([, qty]) => qty > 0)
    .map(([id]) => parts[id])
    .filter((p): p is Part => Boolean(p))

  const invBoards = !build.board ? invParts.filter((p) => p.slot === 'board') : []
  const invCpus = !build.cpu ? invParts.filter((p) => p.slot === 'cpu') : []
  const hasMountedRam = ramSlots.some((s) => Boolean(build[s]))
  const invRams = !hasMountedRam ? invParts.filter((p) => p.slot === 'ram') : []

  const boardSockets = Array.from(new Set(invBoards.map((b) => b.socket).filter(Boolean)))
  const boardDdrs = Array.from(new Set(invBoards.map((b) => b.ddr).filter(Boolean)))
  const cpuSockets = Array.from(new Set(invCpus.map((c) => c.socket).filter(Boolean)))
  const ramDdrs = Array.from(new Set(invRams.map((r) => r.ddr).filter(Boolean)))

  if (part.slot === 'cpu' && boardSockets.length === 1 && part.socket && part.socket !== boardSockets[0]) {
    return {
      ok: false,
      reason: `Envanterdeki anakart (${boardSockets[0]}) ile uyumsuz — ${part.socket} soket.`,
      source: 'inventory',
    }
  }

  if (part.slot === 'ram' && boardDdrs.length === 1 && part.ddr && part.ddr !== boardDdrs[0]) {
    return {
      ok: false,
      reason: `Envanterdeki anakart ${boardDdrs[0]} destekliyor — bu modül ${part.ddr}.`,
      source: 'inventory',
    }
  }

  if (part.slot === 'board') {
    if (cpuSockets.length === 1 && part.socket && part.socket !== cpuSockets[0]) {
      return {
        ok: false,
        reason: `Envanterdeki işlemci (${cpuSockets[0]}) ile uyumsuz — ${part.socket} anakart.`,
        source: 'inventory',
      }
    }
    if (ramDdrs.length === 1 && part.ddr && part.ddr !== ramDdrs[0]) {
      const invCpuRequiresThisDdr =
        cpuSockets.length === 1 &&
        part.socket === cpuSockets[0] &&
        !catalog.some((c) => c.slot === 'board' && c.socket === cpuSockets[0] && c.ddr === ramDdrs[0])
      if (!invCpuRequiresThisDdr) {
        return {
          ok: false,
          reason: `Envanterdeki bellek (${ramDdrs[0]}) ile uyumsuz — ${part.ddr} anakart.`,
          source: 'inventory',
        }
      }
    }
  }

  return { ok: true, reason: base.reason }
}

// Compare the game's part scores, never model names or real-world rankings.
export function performanceRules(req: OrderRequirements) {
  const rules = []
  if (req.minGpu || req.gpuBrand) {
    const min = req.minGpu ? parts[req.minGpu] : undefined
    rules.push({
      cat: 'gpu' as const,
      label: min ? (req.gpuBrand ? req.gpuBrand + ' · ' : '') + min.name.replace(/^(AMD Radeon |NVIDIA GeForce )/, '') + ' veya üstü' : req.gpuBrand + ' ekran kartı',
      accepts: (p?: Part) => p?.slot === 'gpu' && (!req.gpuBrand || p.gpuBrand === req.gpuBrand) && p.points >= (min?.points ?? 0),
    })
  }
  if (req.minCpu) {
    const min = parts[req.minCpu]
    rules.push({
      cat: 'cpu' as const,
      label: min.name + ' veya üstü',
      accepts: (p?: Part) => p?.slot === 'cpu' && p.points >= min.points,
    })
  }
  return rules
}

export interface OrderChecklistItem {
  label: string
  state: 'ok' | 'inv' | 'pending'
  cat?: PartCategory
}

export function evaluateOrderChecklist(game: Game, order: Order = activeOrder(game)): OrderChecklistItem[] {
  const req = order.requirements
  const ramInfo = analyzeRam(game.build)

  const invEntries = Object.entries(game.inventory)
    .filter(([, q]) => q > 0)
    .map(([id, qty]) => ({ part: parts[id], qty }))
    .filter((x): x is { part: Part; qty: number } => Boolean(x.part))

  const items: OrderChecklistItem[] = [
    {
      label: `UstaBench ≥ ${fmt(order.minimum)}`,
      state: game.benchmark && game.benchmark.psuOk && game.benchmark.score >= order.minimum ? 'ok' : 'pending',
    },
  ]

  const mountedBoard = game.build.board ? parts[game.build.board] : null
  const mountedRamParts = ramSlots.map((s) => parts[game.build[s] ?? '']).filter((p): p is Part => Boolean(p))
  const invBoardDdrs = !mountedBoard
    ? Array.from(
        new Set(
          invEntries
            .filter((x) => x.part.slot === 'board')
            .map((x) => x.part.ddr)
            .filter((d): d is 'DDR4' | 'DDR5' => Boolean(d))
        )
      )
    : []
  const targetDdrs: Array<'DDR4' | 'DDR5'> = mountedBoard?.ddr
    ? [mountedBoard.ddr]
    : invBoardDdrs.length > 0
    ? invBoardDdrs
    : ['DDR4', 'DDR5']

  const maxSticksAndGbForDdr = (ddr: 'DDR4' | 'DDR5') => {
    const stickCapacities: number[] = []
    for (const p of mountedRamParts) {
      if (p.ddr === ddr) stickCapacities.push(p.ramGb ?? 0)
    }
    for (const entry of invEntries) {
      if (entry.part.slot === 'ram' && entry.part.ddr === ddr) {
        const cap = entry.part.ramGb ?? 0
        for (let i = 0; i < entry.qty; i++) {
          stickCapacities.push(cap)
        }
      }
    }
    stickCapacities.sort((a, b) => b - a)
    const installable = stickCapacities.slice(0, ramSlots.length)
    return {
      stickCount: installable.length,
      maxGb: installable.reduce((sum, gb) => sum + gb, 0),
    }
  }

  if (req.requireDualChannel || orderNeedsA2B2(order)) {
    const hasCompatibleDualInInv = targetDdrs.some((ddr) => maxSticksAndGbForDdr(ddr).stickCount >= 2)
    items.push({
      label: orderNeedsA2B2(order) ? 'Çift Kanal RAM (A2+B2)' : 'Çift Kanal RAM',
      state: meetsOrderRamPlacement(game.build, order, ramInfo) ? 'ok' : hasCompatibleDualInInv ? 'inv' : 'pending',
      cat: 'ram',
    })
  }

  if (req.minRamGb) {
    const hasCompatibleRamGbInInv = targetDdrs.some((ddr) => maxSticksAndGbForDdr(ddr).maxGb >= req.minRamGb!)
    items.push({
      label: `Min ${req.minRamGb} GB RAM`,
      state: ramInfo.totalGb >= req.minRamGb ? 'ok' : hasCompatibleRamGbInInv ? 'inv' : 'pending',
      cat: 'ram',
    })
  }

  for (const rule of performanceRules(req)) {
    const installed = parts[game.build[rule.cat] ?? '']
    items.push({
      label: rule.label,
      state: rule.accepts(installed) ? 'ok' : invEntries.some(x => rule.accepts(x.part)) ? 'inv' : 'pending',
      cat: rule.cat,
    })
  }

  if (req.minStorageGb) {
    const mountedSsd = game.build.ssd ? parts[game.build.ssd] : null
    const invSsd = invEntries.some((x) => x.part.slot === 'ssd' && (x.part.storageGb ?? 0) >= req.minStorageGb!)
    const capLabel = req.minStorageGb >= 1000 ? `${req.minStorageGb / 1000} TB SSD` : `${req.minStorageGb} GB SSD`
    items.push({
      label: `Min ${capLabel}`,
      state: (mountedSsd?.storageGb ?? 0) >= req.minStorageGb ? 'ok' : invSsd ? 'inv' : 'pending',
      cat: 'ssd',
    })
  }

  if (req.requireLiquidCooling) {
    const mountedCooler = game.build.cooler ? parts[game.build.cooler] : null
    const invLiquid = invEntries.some((x) => x.part.slot === 'cooler' && Boolean(x.part.isLiquid))
    items.push({
      label: 'Sıvı Soğutma',
      state: mountedCooler?.isLiquid ? 'ok' : invLiquid ? 'inv' : 'pending',
      cat: 'cooler',
    })
  }

  return items
}

export function issue(game: Game, id: string, target: Slot): string {
  const part = parts[id]
  const build = game.build
  if (!part || !(game.inventory[id] > 0)) {
    return 'Bu parça envanterde yok.'
  }
  const targetCat = slotCategory(target)
  if (part.slot !== targetCat) {
    return `Yanlış yuva. ${part.name} için ${categoryLabels[part.slot]} yuvası seç.`
  }
  if (build[target]) {
    return 'Bu yuva dolu. Önce takılı parçayı sök.'
  }
  const missing = parents[target].find((slot) => !build[slot])
  if (missing) {
    return `Önce ${labels[missing].toLocaleLowerCase('tr')} parçasını tak.`
  }
  const board = parts[build.board ?? '']
  if (targetCat === 'cpu' && board && board.socket !== part.socket) {
    return `Soket uyumsuz. İşlemci ${part.socket}, anakart ${board.socket} kullanıyor.`
  }
  if (targetCat === 'ram' && board && board.ddr !== part.ddr) {
    return `Bellek uyumsuz. Bu anakart ${board.ddr}, seçtiğin RAM ${part.ddr} kullanıyor.`
  }
  return ''
}

export function checkOrderRequirements(
  game: Game,
  bench: BenchmarkResult | null = game.benchmark
): { met: boolean; checks: Array<{ label: string; ok: boolean; detail: string }> } {
  const order = activeOrder(game)
  const build = game.build
  const ram = analyzeRam(build)
  const ssd = parts[build.ssd ?? '']
  const cooler = parts[build.cooler ?? '']

  const checks: Array<{ label: string; ok: boolean; detail: string }> = []
  const complete = canTest(build)
  checks.push({
    label: 'Tamamlanmış montaj',
    ok: complete,
    detail: complete ? 'Tüm gerekli bileşenler takılı' : `Eksik: ${missingSlots(build).join(', ')}`,
  })

  const tested = bench !== null
  checks.push({
    label: `UstaBench en az ${order.minimum.toLocaleString('tr-TR')} puan`,
    ok: tested && bench!.psuOk && bench!.score >= order.minimum,
    detail: tested
      ? !bench!.psuOk
        ? 'PSU yetersiz'
        : `${bench!.score.toLocaleString('tr-TR')} puan`
      : 'Henüz test edilmedi',
  })

  if (order.requirements.requireDualChannel || orderNeedsA2B2(order)) {
    checks.push({
      label: orderNeedsA2B2(order) ? 'Çift Kanal RAM yerleşimi (A2+B2)' : 'Çift Kanal RAM yerleşimi',
      ok: meetsOrderRamPlacement(build, order, ram),
      detail: ram.label,
    })
  }
  if (order.requirements.minRamGb) {
    checks.push({
      label: `En az ${order.requirements.minRamGb} GB RAM`,
      ok: ram.totalGb >= order.requirements.minRamGb,
      detail: `${ram.totalGb} GB takılı`,
    })
  }
  for (const rule of performanceRules(order.requirements)) {
    const installed = parts[build[rule.cat] ?? '']
    checks.push({ label: rule.label, ok: rule.accepts(installed), detail: installed?.name ?? 'Takılı değil' })
  }
  if (order.requirements.minStorageGb) {
    const gb = ssd?.storageGb ?? 0
    checks.push({
      label: `En az ${order.requirements.minStorageGb >= 1000 ? order.requirements.minStorageGb / 1000 + ' TB' : order.requirements.minStorageGb + ' GB'} SSD`,
      ok: gb >= order.requirements.minStorageGb,
      detail: ssd ? ssd.spec : 'Takılı değil',
    })
  }
  if (order.requirements.requireLiquidCooling) {
    checks.push({
      label: 'Sıvı soğutma (AIO)',
      ok: Boolean(cooler?.isLiquid),
      detail: cooler ? cooler.name : 'Takılı değil',
    })
  }

  return {
    met: checks.every((c) => c.ok),
    checks,
  }
}

export function buildCost(build: Build): number {
  return slots.reduce((sum, s) => sum + (parts[build[s] ?? '']?.price ?? 0), 0)
}

export function inventoryValue(inventory: Record<string, number>): number {
  return Object.entries(inventory).reduce((sum, [id, qty]) => {
    if (!Number.isFinite(qty) || qty <= 0) return sum
    return sum + (parts[id]?.price ?? 0) * qty
  }, 0)
}

export function totalAssets(game: Game): number {
  return game.balance + inventoryValue(game.inventory) + buildCost(game.build)
}

export function canRescue(game: Game): boolean {
  return game.mode === 'career' && totalAssets(game) < 16500
}

export type Action =
  | { type: 'checkout'; items: Record<string, number> }
  | { type: 'buy'; id: string; quantity?: number }
  | { type: 'return'; id: string }
  | { type: 'install'; id: string; slot: Slot }
  | { type: 'remove'; slot: Slot }
  | { type: 'paste' }
  | { type: 'togglePower' }
  | { type: 'clearBuild' }
  | { type: 'selectOffer'; orderId: number }
  | { type: 'refreshOffers' }
  | { type: 'test' }
  | { type: 'sell' }
  | { type: 'rescue' }

export function apply(game: Game, action: Action): Game {
  const inventory = { ...game.inventory }
  const build = { ...game.build }

  function take(id: string) {
    const cur = inventory[id]
    if (typeof cur !== 'number' || !Number.isInteger(cur) || cur <= 0) {
      throw Error('Bu parça envanterde yok.')
    }
    if (cur - 1 <= 0) delete inventory[id]
    else inventory[id] = cur - 1
  }

  switch (action.type) {
    case 'checkout': {
      // Each buy returns a new game. Publish only the final state if every line succeeds.
      const lines = Object.entries(action.items)
      if (!lines.length) throw Error('Sepet boş.')
      return lines.reduce((next, [id, quantity]) => {
        if (!Object.hasOwn(parts, id) || !Number.isInteger(quantity)) throw Error('Geçersiz sepet.')
        return apply(next, { type: 'buy', id, quantity })
      }, game)
    }
    case 'buy': {
      const p = parts[action.id]
      if (!p) throw Error('Parça bulunamadı.')
      const rawQty = action.quantity ?? 1
      if (typeof rawQty !== 'number' || !Number.isInteger(rawQty) || rawQty < 1 || rawQty > 4) {
        throw Error('Geçersiz parça adedi (1 ile 4 arasında tam sayı olmalı).')
      }
      const totalPrice = game.mode === 'sandbox' ? 0 : p.price * rawQty
      if (!Number.isFinite(game.balance) || !Number.isFinite(totalPrice)) {
        throw Error('Geçersiz bakiye işlemi.')
      }
      if (game.mode === 'career' && game.balance < totalPrice) {
        throw Error('Bakiye yetersiz. Envanterdeki kullanılmayan parçaları mağazaya iade edebilirsin.')
      }
      const prevQty = Number.isInteger(inventory[p.id]) && inventory[p.id] > 0 ? inventory[p.id] : 0
      inventory[p.id] = prevQty + rawQty
      return {
        ...game,
        inventory,
        balance: game.mode === 'sandbox' ? game.balance : game.balance - totalPrice,
      }
    }

    case 'return': {
      const p = parts[action.id]
      if (!p) throw Error('Parça bulunamadı.')
      if (!Number.isInteger(inventory[p.id]) || inventory[p.id] <= 0) {
        throw Error('İade için önce parçayı sök.')
      }
      if (!Number.isFinite(game.balance)) throw Error('Geçersiz bakiye durumu.')
      take(p.id)
      return {
        ...game,
        inventory,
        balance: game.mode === 'sandbox' ? game.balance : game.balance + p.price,
      }
    }

    case 'install': {
      const problem = issue(game, action.id, action.slot)
      if (problem) throw Error(problem)
      take(action.id)
      build[action.slot] = action.id
      return {
        ...game,
        inventory,
        build,
        poweredOn: false,
        benchmark: null,
      }
    }

    case 'remove': {
      const s = action.slot
      const id = build[s]
      if (!id) throw Error('Bu yuva boş.')
      const child = slots.find((k) => build[k] && parents[k].includes(s))
      if (child) throw Error(`Önce ${labels[child].toLocaleLowerCase('tr')} parçasını sök.`)
      inventory[id] = (inventory[id] ?? 0) + 1
      delete build[s]
      return {
        ...game,
        inventory,
        build,
        thermalPaste: s === 'cpu' ? false : game.thermalPaste,
        poweredOn: false,
        benchmark: null,
      }
    }

    case 'paste': {
      if (!build.cpu) throw Error('Termal macun sürmek için önce işlemciyi tak.')
      if (build.cooler) throw Error('Soğutucu zaten takılı. Macun için önce soğutucuyu sök.')
      if (game.thermalPaste) throw Error('İşlemcide zaten taze termal macun var.')
      return {
        ...game,
        thermalPaste: true,
        benchmark: null,
      }
    }

    case 'togglePower': {
      if (game.poweredOn) {
        return { ...game, poweredOn: false }
      }
      if (!build.psu) throw Error('Gücü açmak için önce güç kaynağı (PSU) tak.')
      if (!build.board) throw Error('Güç düğmesinin çalışması için önce anakartı kasaya tak.')
      const evalInfo = evaluateBuild(build, game.thermalPaste)
      if (!evalInfo.psuOk) {
        throw Error(`Güç kaynağı yetersiz (${evalInfo.totalTdp} W yük, ${evalInfo.psuWattage} W PSU).`)
      }
      return { ...game, poweredOn: true }
    }

    case 'clearBuild': {
      for (const s of slots) {
        const id = build[s]
        if (id) {
          inventory[id] = (inventory[id] ?? 0) + 1
          delete build[s]
        }
      }
      return {
        ...game,
        inventory,
        build,
        thermalPaste: false,
        poweredOn: false,
        benchmark: null,
      }
    }

    case 'selectOffer': {
      if (!game.offers.some((o) => o.id === action.orderId)) {
        throw Error('Seçilen müşteri siparişi bulunamadı.')
      }
      return {
        ...game,
        activeOrderId: action.orderId,
      }
    }

    case 'refreshOffers': {
      const { offers, nextOrderSeq } = generateOffers(game.nextOrderSeq, game.reputation, false)
      return {
        ...game,
        offers,
        activeOrderId: offers[0].id,
        nextOrderSeq,
      }
    }

    case 'test': {
      const missing = missingSlots(build)
      if (missing.length > 0) {
        throw Error(`Test için eksik parçaları tamamla: ${missing.join(', ')}.`)
      }
      const result = evaluateBuild(build, game.thermalPaste)
      if (!result.psuOk) {
        throw Error(
          `Güç kaynağı yetersiz (${result.totalTdp} W gerekli, ${result.psuWattage} W takılı). Daha yüksek watt değerine sahip PSU tak.`
        )
      }
      return {
        ...game,
        poweredOn: true,
        benchmark: result,
      }
    }

    case 'sell': {
      if (game.mode === 'sandbox') {
        throw Error('Sandbox (Sınırsız Mod) içinde satış yapılmaz; özgürce sistem kurup test edebilirsin.')
      }
      const missing = missingSlots(build)
      if (game.benchmark === null || missing.length > 0) {
        throw Error('Satıştan önce tamamlanmış sistemi UstaBench ile test et.')
      }
      const liveEval = evaluateBuild(build, game.thermalPaste)
      if (!liveEval.psuOk) {
        throw Error(
          `Güç kaynağı yetersiz (${liveEval.totalTdp} W gerekli, ${liveEval.psuWattage} W takılı). Satış yapılamaz.`
        )
      }
      if (game.benchmark.score !== liveEval.score || !game.benchmark.psuOk) {
        throw Error('Mevcut kurulum için UstaBench sonucu güncel değil. Satıştan önce testi yenile.')
      }
      const order = activeOrder(game)
      if (!order) throw Error('Aktif müşteri siparişi bulunamadı.')
      const reqCheck = checkOrderRequirements(game, liveEval)
      if (!reqCheck.met) {
        const failed = reqCheck.checks.filter((c) => !c.ok).map((c) => c.label)
        throw Error(`Müşteri şartları karşılanmadı: ${failed.join(', ')}.`)
      }

      const cost = buildCost(build)
      const profit = order.budget - cost
      const newRep = game.reputation + 1
      const remainingOffers = game.offers.filter((o) => o.id !== order.id)
      const activeTemplateIds = remainingOffers
        .map((o) => getOrderTemplateId(o))
        .filter((x): x is string => Boolean(x))
      const replacement = createOrder(game.nextOrderSeq, newRep, undefined, activeTemplateIds)
      const nextOffers = [...remainingOffers, replacement]

      return {
        ...game,
        balance: game.balance + order.budget,
        reputation: newRep,
        build: {},
        thermalPaste: false,
        poweredOn: false,
        benchmark: null,
        offers: nextOffers,
        activeOrderId: nextOffers[0].id,
        nextOrderSeq: game.nextOrderSeq + 1,
        sales: [
          {
            order,
            build,
            score: liveEval.score,
            cost,
            profit,
            ramMode: liveEval.ram.mode,
            thermalPaste: game.thermalPaste,
            status: 'satıldı',
          },
          ...game.sales,
        ],
      }
    }

    case 'rescue': {
      if (!canRescue(game)) {
        throw Error('Toplam varlığın yeterli, kurtarma desteğine gerek yok.')
      }
      return {
        ...game,
        balance: game.balance + 18000,
      }
    }
  }
}

export function suggestSocketText(slot: Slot): string {
  return sockets[slot]
}

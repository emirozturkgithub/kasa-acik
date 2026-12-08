import {
  catalog,
  categoryLabels,
  labels,
  parts,
  ramSlots,
  slotCategory,
  slots,
  sockets,
  type Part,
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
  minRamGb?: number
  gpuBrand?: 'AMD' | 'NVIDIA'
  minStorageGb?: number
  requireLiquidCooling?: boolean
}

export interface Order {
  id: number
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
  purpose: string
  budget: number
  minimum: number
  note: string
  requirements: OrderRequirements
  minReputation: number
}

const offerTemplates: OfferTemplate[] = [
  {
    purpose: '1080p Oyun Bilgisayarı',
    budget: 21000,
    minimum: 4900,
    note: 'İlk müşterimiz dengeli ve uygun fiyatlı bir oyun sistemi istiyor.',
    requirements: {},
    minReputation: 0,
  },
  {
    purpose: 'E-Spor Rekabetçi Sistem',
    budget: 23500,
    minimum: 5250,
    note: 'Yüksek kare hızı için Çift Kanal (A2+B2) bellek yerleşimi şart.',
    requirements: { requireDualChannel: true, minRamGb: 16 },
    minReputation: 0,
  },
  {
    purpose: 'Video Kurgu İstasyonu',
    budget: 27500,
    minimum: 6100,
    note: '4K kurgu projeleri için en az 32 GB bellek ve 1 TB NVMe depolama gerekiyor.',
    requirements: { requireDualChannel: true, minRamGb: 32, minStorageGb: 1000 },
    minReputation: 0,
  },
  {
    purpose: 'Yayın & Tasarım Bilgisayarı',
    budget: 29500,
    minimum: 6400,
    note: 'NVENC yayın kodlayıcı için NVIDIA ekran kartı ve çift kanal bellek istiyor.',
    requirements: { requireDualChannel: true, minRamGb: 32, gpuBrand: 'NVIDIA' },
    minReputation: 1,
  },
  {
    purpose: 'Sessiz 1440p Oyun Kulesi',
    budget: 35000,
    minimum: 8200,
    note: 'Uzun oyun seansları için çift kanal 32 GB RAM ve 1 TB SSD talep ediyor.',
    requirements: { requireDualChannel: true, minRamGb: 32, minStorageGb: 1000 },
    minReputation: 2,
  },
  {
    purpose: '3D Render & Yapay Zekâ İstasyonu',
    budget: 43500,
    minimum: 9800,
    note: 'NVIDIA CUDA, sıvı soğutma ve çift kanal yüksek kapasiteli bellek şart.',
    requirements: {
      requireDualChannel: true,
      minRamGb: 32,
      gpuBrand: 'NVIDIA',
      minStorageGb: 1000,
      requireLiquidCooling: true,
    },
    minReputation: 3,
  },
  {
    purpose: 'Amiral Gemisi 4K Sistem',
    budget: 49000,
    minimum: 11200,
    note: 'En yüksek kararlılık: Sıvı soğutma, 2 TB NVMe depolama ve çift kanal 64 GB RAM.',
    requirements: {
      requireDualChannel: true,
      minRamGb: 64,
      minStorageGb: 2000,
      requireLiquidCooling: true,
    },
    minReputation: 4,
  },
]

const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)]

function createOrder(id: number, reputation: number, templateIndex?: number): Order {
  const eligible = offerTemplates.filter((t) => t.minReputation <= reputation)
  const pool = eligible.length ? eligible : [offerTemplates[0]]
  const tpl = templateIndex !== undefined ? offerTemplates[templateIndex % offerTemplates.length] : pick(pool)
  const variance = id === 1 ? 0 : Math.round((Math.random() * 2 - 1) * 400 / 100) * 100
  return {
    id,
    customer: `${pick(firstNames)} ${pick(lastNames)}`,
    purpose: tpl.purpose,
    budget: tpl.budget + variance,
    minimum: tpl.minimum,
    note: tpl.note,
    requirements: { ...tpl.requirements },
  }
}

export function generateOffers(startId: number, reputation: number, isInitial = false): { offers: Order[]; nextOrderSeq: number } {
  if (isInitial) {
    const o1 = createOrder(startId, 0, 0)
    const o2 = createOrder(startId + 1, 0, 1)
    const o3 = createOrder(startId + 2, 0, 2)
    return { offers: [o1, o2, o3], nextOrderSeq: startId + 3 }
  }
  const eligible = offerTemplates
    .map((tpl, idx) => ({ tpl, idx }))
    .filter((x) => x.tpl.minReputation <= reputation)
  const chosenIndices: number[] = []
  const pool = [...eligible]
  while (chosenIndices.length < 3 && pool.length > 0) {
    const pickIdx = Math.floor(Math.random() * pool.length)
    chosenIndices.push(pool.splice(pickIdx, 1)[0].idx)
  }
  while (chosenIndices.length < 3) {
    chosenIndices.push(chosenIndices.length % eligible.length)
  }
  const offers = chosenIndices.map((tplIdx, offset) => createOrder(startId + offset, reputation, tplIdx))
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
  const liveEval = evaluateBuild(build, game.thermalPaste)
  const ram = liveEval.ram
  const gpu = parts[build.gpu ?? '']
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

  if (order.requirements.requireDualChannel) {
    checks.push({
      label: 'Çift Kanal RAM yerleşimi',
      ok: ram.isDualChannel,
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
  if (order.requirements.gpuBrand) {
    checks.push({
      label: `${order.requirements.gpuBrand} ekran kartı`,
      ok: gpu?.gpuBrand === order.requirements.gpuBrand,
      detail: gpu ? gpu.name : 'Takılı değil',
    })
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
      const replacement = createOrder(game.nextOrderSeq, newRep)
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

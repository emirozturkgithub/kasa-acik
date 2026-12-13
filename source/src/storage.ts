import { parts, ramSlots, slotCategory, slots, type Slot } from './catalog'
import {
  canTest,
  analyzeRam,
  evaluateBuild,
  newGame,
  parents,
  type BenchmarkResult,
  type Build,
  type Game,
  type GameMode,
  type Order,
  type RamMode,
  type Sold,
} from './game'

const KEY_V2 = 'kasa-acik.game.v2'
const KEY_SANDBOX_V2 = 'kasa-acik.sandbox.v2'
const KEY_V1 = 'kasa-acik.game.v1'
const KEY_SETTINGS_V2 = 'kasa-acik.settings.v2'

export type GraphicsQuality = 'low' | 'medium' | 'high'
export type ThemeId = 'workshop' | 'cyber' | 'industrial' | 'light'

export const THEMES: Array<{
  id: ThemeId
  name: string
  short: string
  desc: string
  swatch: string
  swatch2: string
}> = [
  {
    id: 'workshop',
    name: 'Modern Atölye',
    short: 'Atölye',
    desc: 'Koyu lacivert tezgâh, camgöbeği & elektrik mavisi vurgular',
    swatch: '#53ebdc',
    swatch2: '#5b9dff',
  },
  {
    id: 'cyber',
    name: 'Neon Siber-Lab',
    short: 'Siber-Lab',
    desc: 'Yüksek kontrast koyu uzay, neon cyan & mor ışıma, kesik köşeler',
    swatch: '#00f0ff',
    swatch2: '#b464ff',
  },
  {
    id: 'industrial',
    name: 'Endüstriyel Servis',
    short: 'Endüstriyel',
    desc: 'Grafit metal gövde ve sıcak amber teknik servis vurguları',
    swatch: '#f59e0b',
    swatch2: '#4fd1c5',
  },
  {
    id: 'light',
    name: 'Açık Tema',
    short: 'Açık',
    desc: 'Kırık beyaz yüzeyler, koyu yazılar ve yeşil vurgular',
    swatch: '#296046',
    swatch2: '#f4f4ed',
  },
]

export interface GraphicsPresetConfig {
  dpr: [number, number]
  antialias: boolean
  pointLight: boolean
  rimLight: boolean
  rgbPulse: boolean
  gridDivisions: number
}

export function getGraphicsConfig(quality: GraphicsQuality): GraphicsPresetConfig {
  switch (quality) {
    case 'low':
      return {
        dpr: [1, 1],
        antialias: false,
        pointLight: false,
        rimLight: false,
        rgbPulse: false,
        gridDivisions: 16,
      }
    case 'high':
      return {
        dpr: [1, 2],
        antialias: true,
        pointLight: true,
        rimLight: true,
        rgbPulse: true,
        gridDivisions: 32,
      }
    case 'medium':
    default:
      return {
        dpr: [1, 1.5],
        antialias: true,
        pointLight: true,
        rimLight: true,
        rgbPulse: true,
        gridDivisions: 24,
      }
  }
}

export interface Settings {
  soundEnabled: boolean
  volume: number
  fanAnimations: boolean
  highDpr: boolean
  graphicsQuality: GraphicsQuality
  showHints: boolean
  theme: ThemeId
}

export function defaultSettings(): Settings {
  return {
    soundEnabled: true,
    volume: 0.55,
    fanAnimations: true,
    highDpr: true,
    graphicsQuality: 'medium',
    showHints: true,
    theme: 'industrial',
  }
}

const VALID_RAM_MODES: ReadonlySet<string> = new Set<RamMode>([
  'none',
  'single',
  'single-misplaced',
  'dual-asym',
  'dual',
  'dual-optimal',
  'flex',
  'dual-quad-mixed',
  'dual-quad',
])

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function isValidOrderRequirements(r: unknown): boolean {
  if (!isPlainObject(r)) return false
  if (r.requireDualChannel !== undefined && typeof r.requireDualChannel !== 'boolean') return false
  if (r.requireLiquidCooling !== undefined && typeof r.requireLiquidCooling !== 'boolean') return false
  if (
    r.minRamGb !== undefined &&
    (typeof r.minRamGb !== 'number' || !Number.isFinite(r.minRamGb) || r.minRamGb <= 0)
  ) {
    return false
  }
  if (
    r.minStorageGb !== undefined &&
    (typeof r.minStorageGb !== 'number' || !Number.isFinite(r.minStorageGb) || r.minStorageGb <= 0)
  ) {
    return false
  }
  if (r.minGpu !== undefined && (typeof r.minGpu !== 'string' || parts[r.minGpu]?.slot !== 'gpu')) return false
  if (r.minCpu !== undefined && (typeof r.minCpu !== 'string' || parts[r.minCpu]?.slot !== 'cpu')) return false
  if (r.gpuBrand !== undefined && r.gpuBrand !== 'AMD' && r.gpuBrand !== 'NVIDIA') return false
  return true
}

function isValidOrder(o: unknown): o is Order {
  if (!isPlainObject(o)) return false
  return (
    Number.isInteger(o.id) &&
    (o.id as number) > 0 &&
    typeof o.customer === 'string' &&
    o.customer.trim().length > 0 &&
    typeof o.purpose === 'string' &&
    Number.isFinite(o.budget) &&
    (o.budget as number) > 0 &&
    Number.isFinite(o.minimum) &&
    (o.minimum as number) > 0 &&
    typeof o.note === 'string' &&
    isValidOrderRequirements(o.requirements)
  )
}

function isValidBuild(b: unknown): b is Build {
  if (!isPlainObject(b)) return false
  for (const [s, id] of Object.entries(b)) {
    if (!slots.includes(s as Slot)) return false
    if (typeof id !== 'string') return false
    const part = parts[id]
    if (!part || part.slot !== slotCategory(s as Slot)) return false
  }
  for (const s of Object.keys(b) as Slot[]) {
    for (const reqParent of parents[s]) {
      if (!b[reqParent]) return false
    }
  }
  const board = typeof b.board === 'string' ? parts[b.board] : null
  if (board) {
    if (typeof b.cpu === 'string' && parts[b.cpu]?.socket !== board.socket) return false
    for (const rs of ramSlots) {
      if (typeof b[rs] === 'string' && parts[b[rs] as string]?.ddr !== board.ddr) return false
    }
  }
  return true
}

function isValidBenchmark(bm: unknown): bm is BenchmarkResult | null {
  if (bm === null) return true
  if (!isPlainObject(bm)) return false
  if (
    typeof bm.score !== 'number' ||
    !Number.isFinite(bm.score) ||
    bm.score < 0 ||
    !isPlainObject(bm.ram) ||
    !Array.isArray(bm.breakdown) ||
    !Array.isArray(bm.warnings) ||
    !bm.warnings.every((w) => typeof w === 'string') ||
    typeof bm.totalTdp !== 'number' ||
    !Number.isFinite(bm.totalTdp) ||
    typeof bm.psuWattage !== 'number' ||
    !Number.isFinite(bm.psuWattage) ||
    typeof bm.psuOk !== 'boolean' ||
    typeof bm.cpuTemp !== 'number' ||
    !Number.isFinite(bm.cpuTemp) ||
    typeof bm.thermalThrottled !== 'boolean'
  ) {
    return false
  }
  const ram = bm.ram
  if (
    typeof ram.mode !== 'string' ||
    !VALID_RAM_MODES.has(ram.mode) ||
    typeof ram.label !== 'string' ||
    typeof ram.detail !== 'string' ||
    typeof ram.totalGb !== 'number' ||
    !Number.isFinite(ram.totalGb) ||
    typeof ram.stickCount !== 'number' ||
    !Number.isInteger(ram.stickCount) ||
    typeof ram.isDualChannel !== 'boolean' ||
    typeof ram.isOptimal !== 'boolean' ||
    typeof ram.ramMultiplier !== 'number' ||
    !Number.isFinite(ram.ramMultiplier) ||
    typeof ram.cpuBonusRatio !== 'number' ||
    !Number.isFinite(ram.cpuBonusRatio)
  ) {
    return false
  }
  for (const item of bm.breakdown) {
    if (
      !isPlainObject(item) ||
      typeof item.label !== 'string' ||
      typeof item.points !== 'number' ||
      !Number.isFinite(item.points) ||
      typeof item.detail !== 'string'
    ) {
      return false
    }
  }
  return true
}

export function isValidGame(g: unknown): g is Game {
  if (!isPlainObject(g)) return false
  if (g.version !== 2) return false
  if (g.mode !== 'career' && g.mode !== 'sandbox') return false
  if (typeof g.balance !== 'number' || !Number.isFinite(g.balance) || g.balance < 0) return false
  if (typeof g.reputation !== 'number' || !Number.isInteger(g.reputation) || g.reputation < 0) return false
  if (!isPlainObject(g.inventory)) return false
  for (const [id, n] of Object.entries(g.inventory)) {
    if (!parts[id] || typeof n !== 'number' || !Number.isInteger(n) || n <= 0) return false
  }
  if (!isValidBuild(g.build)) return false
  if (typeof g.thermalPaste !== 'boolean') return false
  if (typeof g.poweredOn !== 'boolean') return false
  if (!Array.isArray(g.offers) || g.offers.length === 0 || !g.offers.every(isValidOrder)) return false
  const offerIds = new Set(g.offers.map((o) => o.id))
  if (offerIds.size !== g.offers.length) return false
  if (typeof g.activeOrderId !== 'number' || !Number.isInteger(g.activeOrderId)) return false
  if (typeof g.nextOrderSeq !== 'number' || !Number.isInteger(g.nextOrderSeq) || g.nextOrderSeq < 1) return false
  if (!isValidBenchmark(g.benchmark)) return false
  if (g.benchmark !== null && (!canTest(g.build) || !g.benchmark.psuOk)) return false
  if (!Array.isArray(g.sales)) return false
  for (const sale of g.sales) {
    if (!isPlainObject(sale)) return false
    if (!isValidOrder(sale.order) || !isValidBuild(sale.build)) return false
    if (typeof sale.score !== 'number' || !Number.isFinite(sale.score) || sale.score < 0) return false
    if (typeof sale.cost !== 'number' || !Number.isFinite(sale.cost) || sale.cost < 0) return false
    if (typeof sale.profit !== 'number' || !Number.isFinite(sale.profit)) return false
    if (sale.status !== 'satıldı') return false
  }
  return true
}

/**
 * Safely hydrates valid v2 saves (e.g., filling newly added optional telemetry fields
 * like `benchmark.bottleneck`, clamping stale poweredOn without board, or fixing orphaned activeOrderId)
 * without ever discarding player progress.
 */
function hydrateValidGame(g: Game): Game {
  const thermalPaste = Boolean(g.build.cpu) && g.thermalPaste
  const liveEval = evaluateBuild(g.build, thermalPaste)
  const poweredOn = g.poweredOn && Boolean(g.build.psu && g.build.board) && liveEval.psuOk
  const activeOrderId = g.offers.some((o) => o.id === g.activeOrderId) ? g.activeOrderId : g.offers[0].id
  const maxOrderId = Math.max(
    ...g.offers.map((o) => o.id),
    ...g.sales.map((s) => s.order.id),
    0
  )
  const nextOrderSeq = Math.max(g.nextOrderSeq, maxOrderId + 1)
  const benchmark =
    g.benchmark !== null && canTest(g.build) && liveEval.psuOk
      ? {
          ...liveEval,
          // Keep score deterministic and strictly synced with actual build
        }
      : null

  return {
    ...g,
    thermalPaste,
    poweredOn,
    activeOrderId,
    nextOrderSeq,
    benchmark,
  }
}

const v1PartMap: Record<string, string> = {
  s2: 's2',
  b550: 'b550',
  r5: 'r5',
  rx: 'rx6600',
  h212: 'h212',
  s970: 's970',
  fsp: 'fsp600',
  b760: 'b760',
  i5: 'i5',
  rtx: 'rtx4060',
}

function migrateV1Build(raw: Record<string, unknown>): Build | null {
  const build: Build = {}
  for (const [slot, id] of Object.entries(raw)) {
    if (typeof id !== 'string') return null
    if (slot === 'ram') {
      const dimm = id === 'f16' ? 'd4_8' : id === 'f32' ? 'd5_16' : null
      if (dimm) build.ramA2 = build.ramB2 = dimm
    } else if (slots.includes(slot as Slot)) {
      const mapped = v1PartMap[id] ?? id
      if (parts[mapped]?.slot === slotCategory(slot as Slot)) build[slot as Slot] = mapped
    }
  }
  return isValidBuild(build) ? build : null
}

function migrateV1Sale(raw: unknown): Sold | null {
  if (!isPlainObject(raw) || !isPlainObject(raw.order) || !isPlainObject(raw.build)) return null
  if (raw.status !== 'satıldı' || typeof raw.score !== 'number' || !Number.isFinite(raw.score) || raw.score < 0) return null
  const { id, customer, purpose, budget, minimum } = raw.order
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0 ||
      typeof budget !== 'number' || !Number.isFinite(budget) || budget <= 0) return null
  const build = migrateV1Build(raw.build)
  if (!build) return null
  const profit = typeof raw.profit === 'number' && Number.isFinite(raw.profit) ? raw.profit : null
  const cost = typeof raw.cost === 'number' && Number.isFinite(raw.cost) ? raw.cost : profit === null ? null : budget - profit
  if (cost === null || !Number.isFinite(cost) || cost < 0) return null
  return {
    order: {
      id,
      customer: typeof customer === 'string' && customer.trim() ? customer : 'Kayıtlı müşteri',
      purpose: typeof purpose === 'string' ? purpose : 'Eski teslimat',
      budget,
      minimum: typeof minimum === 'number' && Number.isFinite(minimum) && minimum > 0 ? minimum : Math.max(1, raw.score),
      note: 'v1 kaydından aktarılan teslimat.',
      requirements: {},
    },
    build,
    score: raw.score,
    cost,
    profit: profit ?? budget - cost,
    ramMode: analyzeRam(build).mode,
    thermalPaste: typeof raw.thermalPaste === 'boolean' ? raw.thermalPaste : Boolean(build.cooler),
    status: 'satıldı',
  }
}

export function migrateV1Save(rawV1: unknown): Game | null {
  if (!isPlainObject(rawV1) || rawV1.version !== 1) return null
  if (typeof rawV1.balance !== 'number' || !Number.isFinite(rawV1.balance) || rawV1.balance < 0) return null
  if (!isPlainObject(rawV1.inventory) || !isPlainObject(rawV1.build) || !isPlainObject(rawV1.order)) return null

  const base = newGame('career')
  const inventory: Record<string, number> = {}
  for (const [oldId, qty] of Object.entries(rawV1.inventory)) {
    if (typeof qty !== 'number' || !Number.isInteger(qty) || qty <= 0) return null
    if (oldId === 'f16') {
      inventory.d4_8 = (inventory.d4_8 ?? 0) + qty * 2
    } else if (oldId === 'f32') {
      inventory.d5_16 = (inventory.d5_16 ?? 0) + qty * 2
    } else if (v1PartMap[oldId]) {
      const mapped = v1PartMap[oldId]
      inventory[mapped] = (inventory[mapped] ?? 0) + qty
    }
  }

  const build = migrateV1Build(rawV1.build)
  if (!build) return null
  const oldSales: unknown[] = Array.isArray(rawV1.sales) ? rawV1.sales : []
  const sales = oldSales.map(migrateV1Sale).filter((sale): sale is Sold => sale !== null)
  const highestSaleId = sales.reduce((highest, sale) => Math.max(highest, sale.order.id), 0)

  const orderId = Number.isInteger(rawV1.order.id) && (rawV1.order.id as number) > 0 ? (rawV1.order.id as number) : 1
  const migratedOrder: Order = {
    id: orderId,
    customer: typeof rawV1.order.customer === 'string' ? rawV1.order.customer : base.offers[0].customer,
    purpose: typeof rawV1.order.purpose === 'string' ? rawV1.order.purpose : base.offers[0].purpose,
    budget: Number.isFinite(rawV1.order.budget) && (rawV1.order.budget as number) > 0 ? (rawV1.order.budget as number) : 21000,
    minimum: Number.isFinite(rawV1.order.minimum) && (rawV1.order.minimum as number) > 0 ? (rawV1.order.minimum as number) : 4900,
    note: 'v1 kaydından aktarılan aktif sipariş.',
    requirements: {},
  }

  const nextOfferId = Math.max(orderId, highestSaleId) + 1
  if (sales.some(sale => sale.order.id === orderId)) migratedOrder.id = nextOfferId
  const offers = [migratedOrder, ...base.offers.slice(1).map((o, idx) => ({ ...o, id: Math.max(nextOfferId, migratedOrder.id + 1) + idx }))]
  const migratedEval = typeof rawV1.benchmark === 'number' && canTest(build) ? evaluateBuild(build, Boolean(build.cooler)) : null
  const migrated: Game = {
    ...base,
    balance: rawV1.balance,
    reputation: oldSales.length,
    sales,
    inventory,
    build,
    thermalPaste: Boolean(build.cooler),
    offers,
    activeOrderId: migratedOrder.id,
    nextOrderSeq: offers[offers.length - 1].id + 1,
    benchmark: migratedEval && migratedEval.psuOk ? migratedEval : null,
  }
  return isValidGame(migrated) ? migrated : null
}

function keyFor(mode: GameMode) {
  return mode === 'sandbox' ? KEY_SANDBOX_V2 : KEY_V2
}

export function load(
  mode: GameMode = 'career',
  storage?: Pick<Storage, 'getItem'>
): { game: Game; warning: string; writable: boolean } {
  const key = keyFor(mode)
  try {
    // Accessing the browser storage property itself can throw.
    const store = storage ?? localStorage
    const raw = store.getItem(key)
    if (raw === null) {
      if (mode === 'career') {
        const rawV1 = store.getItem(KEY_V1)
        if (rawV1 !== null) {
          const parsedV1 = JSON.parse(rawV1)
          const migrated = migrateV1Save(parsedV1)
          if (migrated) {
            return {
              game: migrated,
              warning: '',
              writable: true,
            }
          }
        }
      }
      return { game: newGame(mode), warning: '', writable: true }
    }
    const parsed = JSON.parse(raw)
    if (!isValidGame(parsed) || parsed.mode !== mode) {
      throw Error('Invalid save schema')
    }
    return { game: hydrateValidGame(parsed), warning: '', writable: true }
  } catch {
    return {
      game: newGame(mode),
      warning: 'Kayıt okunamadı veya bozulmuş. Mevcut kaydı korumak için bu oturum geçici.',
      writable: false,
    }
  }
}

export function save(game: Game, storage: Pick<Storage, 'setItem'> = localStorage) {
  storage.setItem(keyFor(game.mode), JSON.stringify(game))
}

export function resetSave(mode: GameMode, storage: Pick<Storage, 'setItem'> = localStorage): Game {
  const fresh = newGame(mode)
  save(fresh, storage)
  return fresh
}

export function exportSaveJson(game: Game): string {
  return JSON.stringify(game, null, 2)
}

export function importSaveJson(raw: string, expectedMode?: GameMode): Game {
  const parsed = JSON.parse(raw)
  if (isValidGame(parsed)) {
    if (expectedMode && parsed.mode !== expectedMode) {
      throw Error(`Bu kayıt "${parsed.mode}" moduna ait.`)
    }
    return hydrateValidGame(parsed)
  }
  const v1 = migrateV1Save(parsed)
  if (v1 && (!expectedMode || expectedMode === 'career')) {
    return v1
  }
  throw Error('Geçersiz Kasa Açık! kayıt dosyası.')
}

export function loadSettings(storage?: Pick<Storage, 'getItem'>): Settings {
  try {
    const raw = (storage ?? localStorage).getItem(KEY_SETTINGS_V2)
    if (!raw) return defaultSettings()
    const parsed = JSON.parse(raw)
    if (!isPlainObject(parsed)) return defaultSettings()
    const def = defaultSettings()
    const highDpr = typeof parsed.highDpr === 'boolean' ? parsed.highDpr : def.highDpr
    const graphicsQuality: GraphicsQuality =
      parsed.graphicsQuality === 'low' || parsed.graphicsQuality === 'medium' || parsed.graphicsQuality === 'high'
        ? parsed.graphicsQuality
        : highDpr
        ? 'medium'
        : 'low'
    const theme = THEMES.find(({ id }) => id === parsed.theme)?.id ?? def.theme
    return {
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : def.soundEnabled,
      volume:
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.max(0, Math.min(1, parsed.volume))
          : def.volume,
      fanAnimations: typeof parsed.fanAnimations === 'boolean' ? parsed.fanAnimations : def.fanAnimations,
      highDpr: graphicsQuality !== 'low',
      graphicsQuality,
      showHints: typeof parsed.showHints === 'boolean' ? parsed.showHints : def.showHints,
      theme,
    }
  } catch {
    return defaultSettings()
  }
}

export function saveSettings(settings: Settings, storage?: Pick<Storage, 'setItem'>) {
  try {
    (storage ?? localStorage).setItem(KEY_SETTINGS_V2, JSON.stringify(settings))
  } catch {
    // Preferences can still be used for the current session.
  }
}

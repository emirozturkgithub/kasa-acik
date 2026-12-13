import { eq, ok, throws } from './testAssert'
import { apply, newGame } from './game'
import {
  exportSaveJson,
  importSaveJson,
  isValidGame,
  load,
  loadSettings,
  migrateV1Save,
  save,
  saveSettings,
} from './storage'
import { isPartSecured, isScrewStripped, replaceStrippedScrew, seatMotherboard } from './training/trainingEngine'
import { BOARD_TARGET } from './training/boardMount'
import { loadTraining, loadTrainingSave, resetTraining, saveTraining } from './training/trainingStorage'
import { createSaveSession, SaveConflictError } from './saveSession'

function createMemStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial))
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v)
    },
  }
}

export async function runStorageTests() {
  {
    const store = createMemStorage()
    const first = createSaveSession(store)
    const second = createSaveSession(store)
    const career = load('career', first.reader).game
    const staleCareer = load('career', second.reader).game
    const sandbox = load('sandbox', second.reader).game
    const training = loadTraining(first.reader)
    const staleTraining = loadTraining(second.reader)

    await first.write(storage => save(apply(career, { type: 'buy', id: 's2' }), storage))
    await second.write(storage => save(apply(sandbox, { type: 'buy', id: 'b550' }), storage))
    const rejected = await Promise.allSettled([
      second.write(storage => save(apply(staleCareer, { type: 'buy', id: 'b550' }), storage)),
    ])
    ok(rejected[0].status === 'rejected' && rejected[0].reason instanceof SaveConflictError)
    eq(load('career', store).game.inventory.s2, 1)
    eq(load('sandbox', store).game.inventory.b550, 1)

    eq(await first.write(storage => saveTraining({ ...training, sidePanelOpen: true }, storage)), true)
    const trainingWrites = await Promise.allSettled([
      second.write(storage => saveTraining(staleTraining, storage)),
      second.write(resetTraining),
    ])
    for (const rejected of trainingWrites) {
      ok(rejected.status === 'rejected' && rejected.reason instanceof SaveConflictError)
    }
    eq(loadTraining(store).sidePanelOpen, true)
    const reopened = loadTraining(second.reader)
    eq(await second.write(storage => saveTraining(seatMotherboard(reopened, BOARD_TARGET), storage)), true)
    eq(loadTraining(store).boardAligned, true)
  }

  // Some browser policies throw before getItem or setItem can be called.
  {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('Storage access is blocked', 'SecurityError')
      },
    })
    try {
      for (const mode of ['career', 'sandbox'] as const) {
        const temporary = load(mode)
        eq(temporary.game.mode, mode)
        eq(temporary.writable, false)
        ok(temporary.warning.length > 0)
      }
      const settings = loadSettings()
      eq(settings.theme, 'industrial')
      saveSettings(settings)

      const training = loadTraining()
      eq(training.partsInstalled.board, false)
      eq(loadTrainingSave().status, 'unavailable')
      eq(saveTraining({ ...training, sidePanelOpen: true }), false)
      eq(resetTraining(), null)
    } finally {
      if (original) Object.defineProperty(globalThis, 'localStorage', original)
      else Reflect.deleteProperty(globalThis, 'localStorage')
    }
  }

  // Unreadable records remain byte-for-byte intact until an explicit reset.
  {
    const key = 'kasa-acik.training.v1'
    for (const raw of ['', '{"version":1,', 'null', '[]', '{"version":2,"progress":"future"}']) {
      const storage = createMemStorage({ [key]: raw })
      const { state, status } = loadTrainingSave(storage)
      eq(status, 'unreadable')
      eq(state.sidePanelOpen, false)
      eq(saveTraining({ ...state, sidePanelOpen: true }, storage), false)
      eq(storage.getItem(key), raw)
      ok(resetTraining(storage))
      eq(loadTrainingSave(storage).status, 'ready')
      eq(saveTraining({ ...state, sidePanelOpen: true }, storage), true)
      eq(loadTraining(storage).sidePanelOpen, true)
    }
  }

  // A failed write leaves the last stored progress available after reload.
  {
    const storage = createMemStorage()
    const progress = { ...loadTraining(storage), sidePanelOpen: true }
    eq(saveTraining(progress, storage), true)
    const fullStorage = {
      ...storage,
      setItem() { throw new DOMException('Storage quota exceeded', 'QuotaExceededError') },
    }
    eq(saveTraining({ ...progress, sidePanelOpen: false }, fullStorage), false)
    eq(resetTraining(fullStorage), null)
    eq(loadTraining(storage).sidePanelOpen, true)
    eq(resetTraining(storage)?.sidePanelOpen, false)
    eq(loadTraining(storage).sidePanelOpen, false)
  }

  // 1. Empty storage initializes clean writable career game
  {
    const st = createMemStorage()
    const res = load('career', st)
    eq(res.writable, true)
    eq(res.warning, '')
    eq(res.game.version, 2)
  }

  // 2. Corrupt JSON, incompatible socket/DDR, or broken benchmark rejected safely
  {
    const bad1 = load('career', createMemStorage({ 'kasa-acik.game.v2': '{bad json' }))
    eq(bad1.writable, false)
    ok(bad1.warning.length > 0)

    const badArrayInv = JSON.stringify({ ...newGame('career'), inventory: [] })
    eq(load('career', createMemStorage({ 'kasa-acik.game.v2': badArrayInv })).writable, false)

    const badOrphanCpu = JSON.stringify({ ...newGame('career'), build: { cpu: 'r5' } })
    eq(load('career', createMemStorage({ 'kasa-acik.game.v2': badOrphanCpu })).writable, false)

    const badCompat = JSON.stringify({
      ...newGame('career'),
      build: { case: 's2', board: 'b550', cpu: 'i5' },
    })
    eq(load('career', createMemStorage({ 'kasa-acik.game.v2': badCompat })).writable, false)

    const badBenchmark = JSON.stringify({
      ...newGame('career'),
      benchmark: { score: 'not-a-number' },
    })
    eq(load('career', createMemStorage({ 'kasa-acik.game.v2': badBenchmark })).writable, false)
  }

  // 3. Save/load & export/import round-trip
  {
    const st = createMemStorage()
    let g = newGame('career')
    g = apply(g, { type: 'buy', id: 's2', quantity: 1 })
    g = apply(g, { type: 'install', id: 's2', slot: 'case' })
    save(g, st)

    const loaded = load('career', st)
    eq(loaded.writable, true)
    eq(loaded.game.build.case, 's2')
    eq(isValidGame(loaded.game), true)

    const json = exportSaveJson(loaded.game)
    const reimported = importSaveJson(json, 'career')
    eq(reimported.build.case, 's2')
    throws(() => importSaveJson(json, 'sandbox'), /moduna ait/)
  }

  // 4. Legacy v1 save migration
  {
    const v1 = {
      version: 1,
      balance: 18500,
      inventory: { f16: 1, rx: 1 },
      build: { case: 's2', board: 'b550', cpu: 'r5', ram: 'f16' },
      order: { id: 3, customer: 'Deniz Kaya', purpose: 'Tasarım', budget: 23500, minimum: 5300 },
      benchmark: 5000,
      sales: [{
        order: { id: 4, customer: 'Ece Kaya', purpose: 'Oyun', budget: 21000, minimum: 4900 },
        build: { case: 's2', board: 'b550', cpu: 'r5', ram: 'f16', gpu: 'rx' },
        score: 5000,
        cost: 17500,
        profit: 3500,
        status: 'satıldı',
      }, { order: { id: 1 }, build: {}, score: 5000, status: 'satıldı' }],
    }
    const migrated = migrateV1Save(v1)
    if (!migrated) throw new Error('Expected v1 migration to succeed')
    eq(migrated.balance, 18500)
    eq(migrated.build.ramA2, 'd4_8')
    eq(migrated.build.ramB2, 'd4_8')
    eq(migrated.inventory.d4_8, 2)
    eq(migrated.inventory.rx6600, 1)
    eq(migrated.reputation, 2)
    eq(migrated.sales.length, 1)
    const receipt = migrated.sales[0]
    eq(receipt.order.budget, 21000)
    eq(receipt.score, 5000)
    eq(receipt.cost, 17500)
    eq(receipt.profit, 3500)
    eq(receipt.build.gpu, 'rx6600')
    eq(receipt.build.ramB2, 'd4_8')
    ok(migrated.offers.every(offer => offer.id !== receipt.order.id))

    const viaLoad = load('career', createMemStorage({ 'kasa-acik.game.v1': JSON.stringify(v1) }))
    eq(viaLoad.writable, true)
    eq(viaLoad.game.build.ramA2, 'd4_8')
    eq(importSaveJson(exportSaveJson(viaLoad.game), 'career').sales[0].profit, 3500)
  }

  // 5. Training storage sanitizes corrupt nested screw/cable/paste entries without throwing
  {
    const corruptTraining = JSON.stringify({
      version: 1,
      screws: { mb_1: null, mb_2: { placed: true, progress: 99 } },
      cables: { usb3: 'bad' },
      pasteAmount: -5,
    })
    const { state: loaded, status } = loadTrainingSave(createMemStorage({ 'kasa-acik.training.v1': corruptTraining }))
    eq(status, 'ready')
    eq(loaded.screws.mb_1.placed, false)
    eq(loaded.screws.mb_2.progress, 1)
    eq(loaded.cables.usb3.connected, false)
    eq(loaded.pasteAmount, 0)
  }

  // 6. Strict benchmark / order / sales validation & safe V2 hydration
  {
    // Benchmark present on empty build must be rejected
    const fakeBenchOnEmpty = JSON.stringify({
      ...newGame('career'),
      benchmark: {
        score: 9999,
        ram: {
          mode: 'dual-optimal',
          label: 'OK',
          detail: '',
          totalGb: 16,
          stickCount: 2,
          isDualChannel: true,
          isOptimal: true,
          ramMultiplier: 1.25,
          cpuBonusRatio: 0.06,
          occupiedSlots: ['ramA2', 'ramB2'],
          recommendedSlots: [],
        },
        totalTdp: 300,
        psuWattage: 600,
        psuOk: true,
        cpuTemp: 55,
        thermalThrottled: false,
        warnings: [],
        breakdown: [],
      },
    })
    eq(load('career', createMemStorage({ 'kasa-acik.game.v2': fakeBenchOnEmpty })).writable, false)

    // V2 legacy save missing bottleneck field on valid benchmark hydrates cleanly without wiping progress
    let g = newGame('career')
    for (const [id, slot] of [
      ['s2', 'case'],
      ['fsp600', 'psu'],
      ['b550', 'board'],
      ['r5', 'cpu'],
      ['h212', 'cooler'],
      ['d4_8', 'ramA2'],
      ['d4_8', 'ramB2'],
      ['rx6600', 'gpu'],
      ['s970', 'ssd'],
    ] as const) {
      g = apply(g, { type: 'buy', id, quantity: 1 })
      g = apply(g, { type: 'install', id, slot })
    }
    g = apply(g, { type: 'test' })
    const legacyV2 = JSON.parse(JSON.stringify(g))
    delete legacyV2.benchmark.bottleneck
    const hydrated = load('career', createMemStorage({ 'kasa-acik.game.v2': JSON.stringify(legacyV2) }))
    eq(hydrated.writable, true)
    ok(hydrated.game.benchmark !== null)
    eq(hydrated.game.benchmark!.bottleneck.side, 'balanced')

    // V1 migration does not preserve benchmark on incomplete build
    const incompleteV1 = {
      version: 1,
      balance: 20000,
      inventory: {},
      build: { case: 's2', psu: 'fsp' },
      order: { id: 1, customer: 'Ali Veli', purpose: 'Oyun', budget: 21000, minimum: 4900 },
      benchmark: 5200,
      sales: [],
    }
    const mig = migrateV1Save(incompleteV1)
    ok(mig !== null)
    eq(mig!.benchmark, null)
  }

  // 7. Adaptive graphics settings backward-compatibility
  {
    const stLow = createMemStorage({ 'kasa-acik.settings.v2': JSON.stringify({ highDpr: false }) })
    eq(loadSettings(stLow).graphicsQuality, 'low')

    const stHigh = createMemStorage({ 'kasa-acik.settings.v2': JSON.stringify({ highDpr: true }) })
    eq(loadSettings(stHigh).graphicsQuality, 'medium')

    const stCustom = createMemStorage()
    saveSettings({ ...loadSettings(stCustom), graphicsQuality: 'high', highDpr: true, theme: 'cyber' }, stCustom)
    eq(loadSettings(stCustom).graphicsQuality, 'high')
    eq(loadSettings(stCustom).theme, 'cyber')

    // New users and legacy settings without theme default to 'industrial'; existing preferences are preserved
    eq(loadSettings(createMemStorage()).theme, 'industrial')
    eq(loadSettings(createMemStorage({ 'kasa-acik.settings.v2': JSON.stringify({ soundEnabled: true }) })).theme, 'industrial')
    eq(loadSettings(createMemStorage({ 'kasa-acik.settings.v2': JSON.stringify({ theme: 'unknown' }) })).theme, 'industrial')
    eq(loadSettings(createMemStorage({ 'kasa-acik.settings.v2': JSON.stringify({ theme: 'workshop' }) })).theme, 'workshop')
    eq(loadSettings(createMemStorage({ 'kasa-acik.settings.v2': JSON.stringify({ theme: 'cyber' }) })).theme, 'cyber')
    saveSettings({ ...loadSettings(stCustom), theme: 'industrial' }, stCustom)
    eq(loadSettings(stCustom).theme, 'industrial')
    saveSettings({ ...loadSettings(stCustom), theme: 'light' }, stCustom)
    eq(loadSettings(stCustom).theme, 'light')
  }

  // 8. Training storage strips impossible orphaned child parts & invalid bootSuccess when partsInstalled is present
  {
    const tamperedTraining = JSON.stringify({
      version: 1,
      partsInstalled: { board: false, cpu: true, cooler: true, gpu: true, psu: false },
      screws: { mb_1: { placed: true, progress: 1 } },
      cables: { gpu_pcie: { connected: true } },
      pcieLatchOpen: true,
      poweredOn: true,
      bootSuccess: true,
    })
    const sanitized = loadTraining(createMemStorage({ 'kasa-acik.training.v1': tamperedTraining }))
    eq(sanitized.partsInstalled.cpu, false)
    eq(sanitized.partsInstalled.cooler, false)
    eq(sanitized.partsInstalled.gpu, false)
    eq(sanitized.pcieLatchOpen, false)
    eq(sanitized.screws.mb_1.placed, false)
    eq(sanitized.cables.gpu_pcie.connected, false)
    eq(sanitized.bootSuccess, false)
    eq(sanitized.poweredOn, false)

    // Preserves open PCIe latch when board is installed and GPU is not yet seated
    const validOpenLatch = JSON.stringify({
      version: 1,
      partsInstalled: { board: true, gpu: false },
      pcieLatchOpen: true,
    })
    eq(loadTraining(createMemStorage({ 'kasa-acik.training.v1': validOpenLatch })).pcieLatchOpen, true)
  }

  // Older training saves preserve individual progress and credit already finished mounts.
  {
    const legacy = {
      version: 1,
      sidePanelOpen: true,
      partsInstalled: { board: true, gpu: true, ssd: true, hdd: true },
      screws: {
        gpu_1: { placed: true, progress: 1 },
        ssd_1: { placed: true, progress: 1 },
        ssd_2: { placed: true, progress: 0.36 },
        hdd_1: { placed: true, progress: 0.83 },
      },
    }
    const key = 'kasa-acik.training.v1'
    const storage = createMemStorage({ [key]: JSON.stringify(legacy) })
    const loaded = loadTraining(storage)
    eq(isPartSecured(loaded, 'gpu'), true)
    eq(loaded.screws.ssd_2.progress, 0.36)
    eq(loaded.screws.ssd_3.placed, false)
    eq(loaded.screws.ssd_4.placed, false)
    eq(loaded.screws.hdd_1.progress, 0.83)

    legacy.screws.ssd_2.progress = 1
    const completed = loadTraining(createMemStorage({ [key]: JSON.stringify(legacy) }))
    eq(isPartSecured(completed, 'ssd'), true)
    completed.screws.gpu_2 = { placed: true, progress: 1, overTighten: 0.46 }
    completed.screws.ssd_3 = { placed: true, progress: 0.18 }
    saveTraining(completed, storage)
    const reopened = loadTraining(storage)
    eq(isScrewStripped(reopened.screws.gpu_2), true)
    eq(reopened.screws.gpu_1.progress, 1)
    eq(reopened.screws.ssd_3.progress, 0.18)
    eq(replaceStrippedScrew(reopened, 'gpu_2').screws.gpu_2.progress, 0.08)
  }
}

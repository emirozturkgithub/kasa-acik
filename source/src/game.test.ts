import { eq, ok, throws } from './testAssert'
import { parts } from './catalog'
import {
  activeOrder,
  analyzeRam,
  apply,
  buildCost,
  canRescue,
  checkOrderRequirements,
  createOrder,
  evaluateBuild,
  evaluateOrderChecklist,
  evaluatePowerState,
  getEffectiveCompatibility,
  getOrderTemplateId,
  newGame,
  type Game,
  type Order,
} from './game'
import { isValidGame } from './storage'

type InstallSlot = Extract<Parameters<typeof apply>[1], { type: 'install' }>['slot']

function buyAndInstall(g: Game, id: string, slot: InstallSlot): Game {
  let next = apply(g, { type: 'buy', id, quantity: 1 })
  next = apply(next, { type: 'install', id, slot })
  return next
}

export function runGameTests() {
  {
    const g = { ...newGame(), balance: 2600 }
    const order = { type: 'checkout', items: { s2: 1, d4_8: 2 } } as const
    const result = apply(g, order)
    eq(result.balance, 0)
    eq(result.inventory.d4_8, 2)
    eq(result.inventory.s2, 1)
    const short = { ...g, balance: 2599 }
    throws(() => apply(short, order), /Bakiye/)
    eq(short.balance, 2599)
    eq(short.inventory.s2, undefined)
    for (const items of [{}, { s2: 0 }, { s2: 5 }, { s2: 1.5 }, { unknown: 1 }]) {
      throws(() => apply(g, { type: 'checkout', items: items as Record<string, number> }))
    }
    const free = newGame('sandbox')
    const added = apply(free, order)
    eq(added.balance, free.balance)
    eq(added.inventory.d4_8, (free.inventory.d4_8 ?? 0) + 2)
  }

  // Every customer has at least one valid, profitable configuration even at the minimum offer.
  {
    const builds = [
      ['b550','r5','d4_8','rx6600','h212','s970','fsp600'],
      ['b550','r5','d4_8','rx6600','h212','s970','fsp600'],
      ['b760','i5','d5_16','rx6600','h212','sn850','fsp600'],
      ['b550','r5','d4_16','rtx4060','h212','s970','fsp600'],
      ['b550','r7x3d','d4_16','rx7800','ak620','sn850','rm750'],
      ['b550','r7x3d','d4_16','rtx4070ti','aio240','sn850','rm750'],
      ['b650','r7800','d5_32','rtx4070ti','aio240','s990','rm750'],
      ['b760','i5','d5_16','rx6600','h212','s990','fsp600'],
      ['b650','r7800','d5_32','rx6600','ak620','sn850','fsp600'],
    ]
    builds.forEach(([board,cpu,ram,gpu,cooler,ssd,psu], index) => {
      const offer = createOrder(77, 5, index, [], () => 0)
      let game: Game = { ...newGame(), balance: 60000, offers: [offer], activeOrderId: offer.id, nextOrderSeq: 78 }
      for (const [slot, id] of Object.entries({case:'s2',board,cpu,ramA2:ram,ramB2:ram,gpu,cooler,ssd,psu})) {
        if (slot === 'cooler') game = apply(game,{type:'paste'})
        game = buyAndInstall(game,id,slot as InstallSlot)
      }
      game = apply(game,{type:'test'})
      ok(checkOrderRequirements(game).met, 'Unreachable order ' + offer.purpose)
      ok(buildCost(game.build) < offer.budget, 'Over budget ' + offer.purpose)
      ok(evaluateOrderChecklist(game).every(row=>row.state==='ok'))
      eq(apply(game,{type:'sell'}).sales.length, 1)
      if (index === 6) {
        // A stronger CPU and large RAM can mask an under-spec GPU in the overall score.
        const weak = apply({ ...game, build:{...game.build, gpu:'rx7800'} },{type:'test'})
        ok(weak.benchmark!.score >= offer.minimum)
        eq(checkOrderRequirements(weak).met, false)
        throws(()=>apply(weak,{type:'sell'}),/4070 Ti/)
        const stocked = { ...weak, inventory:{rtx4070ti:1} }
        eq(evaluateOrderChecklist(stocked).find(r=>r.cat==='gpu')?.state,'inv')
        eq(checkOrderRequirements(stocked).met,false)
      }
    })
    const game = newGame()
    game.offers[0].requirements.minGpu = 'i5'
    eq(isValidGame(game),false)
  }

  // 1. PSU can be installed directly after case (before motherboard)
  {
    let g = newGame('career')
    g = buyAndInstall(g, 's2', 'case')
    g = buyAndInstall(g, 'fsp600', 'psu')
    eq(g.build.psu, 'fsp600')
  }

  // 2. Socket and DDR compatibility enforced
  {
    let g = newGame('career')
    g = buyAndInstall(g, 's2', 'case')
    g = buyAndInstall(g, 'b550', 'board')
    g = apply(g, { type: 'buy', id: 'i5', quantity: 1 })
    throws(() => apply(g, { type: 'install', id: 'i5', slot: 'cpu' }), /Soket uyumsuz/)

    g = apply(g, { type: 'buy', id: 'd5_16', quantity: 1 })
    throws(() => apply(g, { type: 'install', id: 'd5_16', slot: 'ramA2' }), /Bellek uyumsuz/)
  }

  // 3. RAM Dual Channel vs Single Channel Misplaced vs Flex vs Quad
  {
    let g = newGame('career')
    g = buyAndInstall(g, 's2', 'case')
    g = buyAndInstall(g, 'b550', 'board')
    g = buyAndInstall(g, 'r5', 'cpu')

    eq(analyzeRam(g.build).mode, 'none')

    g = buyAndInstall(g, 'd4_8', 'ramA2')
    let ram = analyzeRam(g.build)
    eq(ram.mode, 'single')
    eq(ram.isDualChannel, false)
    eq(ram.ramMultiplier, 1)

    g = buyAndInstall(g, 'd4_8', 'ramA1')
    ram = analyzeRam(g.build)
    eq(ram.mode, 'single-misplaced')
    eq(ram.isDualChannel, false)
    eq(ram.ramMultiplier, 1)

    g = apply(g, { type: 'remove', slot: 'ramA1' })
    g = apply(g, { type: 'install', id: 'd4_8', slot: 'ramB2' })
    ram = analyzeRam(g.build)
    eq(ram.mode, 'dual-optimal')
    eq(ram.isDualChannel, true)
    eq(ram.isOptimal, true)
    eq(ram.ramMultiplier, 1.25)
    eq(ram.cpuBonusRatio, 0.06)

    g = buyAndInstall(g, 'd4_8', 'ramA1')
    ram = analyzeRam(g.build)
    eq(ram.mode, 'flex')
    eq(ram.ramMultiplier, 1.1)

    g = buyAndInstall(g, 'd4_8', 'ramB1')
    ram = analyzeRam(g.build)
    eq(ram.mode, 'dual-quad')
    eq(ram.ramMultiplier, 1.3)
    eq(ram.cpuBonusRatio, 0.08)
  }

  // 4. Thermal paste check
  {
    let g = newGame('career')
    g = buyAndInstall(g, 's2', 'case')
    g = buyAndInstall(g, 'b550', 'board')
    g = buyAndInstall(g, 'r5', 'cpu')
    g = buyAndInstall(g, 'd4_8', 'ramA2')
    g = buyAndInstall(g, 'd4_8', 'ramB2')
    g = buyAndInstall(g, 'rx6600', 'gpu')
    g = buyAndInstall(g, 's970', 'ssd')
    g = buyAndInstall(g, 'fsp600', 'psu')
    g = buyAndInstall(g, 'h212', 'cooler')

    const noPaste = evaluateBuild(g.build, false)
    const withPaste = evaluateBuild(g.build, true)
    eq(noPaste.thermalThrottled, true)
    eq(withPaste.thermalThrottled, false)
    eq(noPaste.cpuTemp - withPaste.cpuTemp, 22)
    ok(withPaste.score > noPaste.score)
  }

  // 5. PSU wattage insufficiency blocks test
  {
    let g = newGame('sandbox')
    g = buyAndInstall(g, 'o11', 'case')
    g = buyAndInstall(g, 'b650', 'board')
    g = buyAndInstall(g, 'r7800', 'cpu')
    g = buyAndInstall(g, 'd5_32', 'ramA2')
    g = buyAndInstall(g, 'd5_32', 'ramB2')
    g = buyAndInstall(g, 'rtx4070ti', 'gpu')
    g = buyAndInstall(g, 'aio240', 'cooler')
    g = buyAndInstall(g, 's990', 'ssd')
    g = buyAndInstall(g, 'fsp600', 'psu')

    throws(() => apply(g, { type: 'test' }), /Güç kaynağı yetersiz/)
    g = apply(g, { type: 'remove', slot: 'psu' })
    g = buyAndInstall(g, 'rm750', 'psu')
    const tested = apply(g, { type: 'test' })
    ok(tested.benchmark && tested.benchmark.psuOk)
  }

  // 6. Career Order #1 sell & profit
  {
    let g = newGame('career')
    g = buyAndInstall(g, 's2', 'case')
    g = buyAndInstall(g, 'fsp600', 'psu')
    g = buyAndInstall(g, 'b550', 'board')
    g = buyAndInstall(g, 'r5', 'cpu')
    g = apply(g, { type: 'paste' })
    g = buyAndInstall(g, 'h212', 'cooler')
    g = buyAndInstall(g, 'd4_8', 'ramA2')
    g = buyAndInstall(g, 'd4_8', 'ramB2')
    g = buyAndInstall(g, 'rx6600', 'gpu')
    g = buyAndInstall(g, 's970', 'ssd')

    eq(buildCost(g.build), 16650)
    eq(g.balance, 25000 - 16650)

    g = apply(g, { type: 'test' })
    ok(g.benchmark!.score >= activeOrder(g).minimum)
    eq(checkOrderRequirements(g).met, true)

    g = apply(g, { type: 'sell' })
    eq(g.balance, 25000 - 16650 + 21000)
    eq(g.reputation, 1)
    eq(g.sales.length, 1)
    eq(g.sales[0].profit, 21000 - 16650)
  }

  // 7. Order #2 dual-channel requirement
  {
    let g = newGame('career')
    const offer2 = g.offers[1]
    eq(offer2.requirements.requireDualChannel, true)
    g = apply(g, { type: 'selectOffer', orderId: offer2.id })
    g = buyAndInstall(g, 's2', 'case')
    g = buyAndInstall(g, 'fsp600', 'psu')
    g = buyAndInstall(g, 'b550', 'board')
    g = buyAndInstall(g, 'r5', 'cpu')
    g = apply(g, { type: 'paste' })
    g = buyAndInstall(g, 'h212', 'cooler')
    g = buyAndInstall(g, 'd4_8', 'ramA1')
    g = buyAndInstall(g, 'd4_8', 'ramA2')
    g = buyAndInstall(g, 'rx6600', 'gpu')
    g = buyAndInstall(g, 's970', 'ssd')
    g = apply(g, { type: 'test' })
    throws(() => apply(g, { type: 'sell' }), /Çift Kanal RAM/)

    g = apply(g, { type: 'remove', slot: 'ramA1' })
    g = apply(g, { type: 'install', id: 'd4_8', slot: 'ramB1' })
    g = apply(g, { type: 'remove', slot: 'ramA2' })
    g = apply(g, { type: 'install', id: 'd4_8', slot: 'ramA1' })
    g = apply(g, { type: 'test' })
    eq(analyzeRam(g.build).isDualChannel, true)
    throws(() => apply(g, { type: 'sell' }), /A2\+B2/)
    g = apply(g, { type: 'remove', slot: 'ramA1' })
    g = apply(g, { type: 'install', id: 'd4_8', slot: 'ramA2' })
    g = apply(g, { type: 'remove', slot: 'ramB1' })
    g = apply(g, { type: 'install', id: 'd4_8', slot: 'ramB2' })
    g = apply(g, { type: 'test' })
    g = apply(g, { type: 'sell' })
    eq(g.sales.length, 1)
  }

  // 8. Sandbox mode
  {
    let sb = newGame('sandbox')
    const startBal = sb.balance
    sb = apply(sb, { type: 'buy', id: 'rtx4070ti', quantity: 1 })
    eq(sb.balance, startBal)
    eq(sb.inventory.rtx4070ti, 1)
    throws(() => apply(sb, { type: 'sell' }), /Sandbox/)
  }

  // 9. Economy & inventory integrity: reject NaN, Infinity, negative, zero, float, invalid IDs
  {
    let g = newGame('career')
    const bal0 = g.balance
    throws(() => apply(g, { type: 'buy', id: 'rtx4070ti', quantity: Number.NaN }), /Geçersiz parça adedi/)
    throws(() => apply(g, { type: 'buy', id: 'rtx4070ti', quantity: Number.POSITIVE_INFINITY }), /Geçersiz parça adedi/)
    throws(() => apply(g, { type: 'buy', id: 'rtx4070ti', quantity: -2 }), /Geçersiz parça adedi/)
    throws(() => apply(g, { type: 'buy', id: 'rtx4070ti', quantity: 0 }), /Geçersiz parça adedi/)
    throws(() => apply(g, { type: 'buy', id: 'rtx4070ti', quantity: 1.5 }), /Geçersiz parça adedi/)
    throws(() => apply(g, { type: 'buy', id: 'rtx4070ti', quantity: 5 }), /Geçersiz parça adedi/)
    throws(() => apply(g, { type: 'buy', id: 'nonexistent', quantity: 1 }), /Parça bulunamadı/)
    throws(() => apply(g, { type: 'return', id: 's2' }), /İade için/)
    eq(g.balance, bal0)
    eq(Object.keys(g.inventory).length, 0)

    // Buy -> return round-trip preserves exact balance & cleans inventory key
    g = apply(g, { type: 'buy', id: 's2', quantity: 1 })
    eq(g.balance, bal0 - 1300)
    g = apply(g, { type: 'return', id: 's2' })
    eq(g.balance, bal0)
    eq(g.inventory.s2, undefined)
  }

  // 10. Power-on vs POST distinction & dependency removal + clearBuild inventory consistency
  {
    let g = newGame('career')
    g = buyAndInstall(g, 's2', 'case')
    g = buyAndInstall(g, 'fsp600', 'psu')
    eq(evaluatePowerState(g.build, g.thermalPaste, g.poweredOn).stage, 'no_power')
    throws(() => apply(g, { type: 'togglePower' }), /anakart/)

    g = buyAndInstall(g, 'b550', 'board')
    eq(evaluatePowerState(g.build, g.thermalPaste, g.poweredOn).stage, 'off')
    g = apply(g, { type: 'togglePower' })
    const partialPower = evaluatePowerState(g.build, g.thermalPaste, g.poweredOn)
    eq(partialPower.stage, 'power_no_post')
    eq(partialPower.hasElectricalPower, true)
    eq(partialPower.postOk, false)
    ok(partialPower.missingForPost.length > 0)

    // Cannot remove case while board/psu mounted
    throws(() => apply(g, { type: 'remove', slot: 'case' }), /Önce .* sök/)

    // Complete build -> POST succeeds
    g = buyAndInstall(g, 'r5', 'cpu')
    g = apply(g, { type: 'paste' })
    g = buyAndInstall(g, 'h212', 'cooler')
    g = buyAndInstall(g, 'd4_8', 'ramA2')
    g = buyAndInstall(g, 'd4_8', 'ramB2')
    g = buyAndInstall(g, 'rx6600', 'gpu')
    g = buyAndInstall(g, 's970', 'ssd')
    g = apply(g, { type: 'togglePower' })
    const fullPower = evaluatePowerState(g.build, g.thermalPaste, g.poweredOn)
    eq(fullPower.stage, 'post_ok')
    eq(fullPower.postOk, true)

    // clearBuild returns all 9 mounted parts back to inventory with zero loss/duplication
    g = apply(g, { type: 'clearBuild' })
    eq(Object.keys(g.build).length, 0)
    eq(g.poweredOn, false)
    eq(g.thermalPaste, false)
    eq(g.inventory.d4_8, 2)
    eq(g.inventory.s2, 1)
    eq(g.inventory.b550, 1)
  }

  // 11. Determinism, bottleneck detection, tampered benchmark rejection on sell, and rescue
  {
    const cpuBottleneckBuild = {
      case: 's2',
      board: 'b550',
      cpu: 'r5',
      ramA2: 'd4_8',
      ramB2: 'd4_8',
      gpu: 'rtx4070ti',
      cooler: 'h212',
      ssd: 's970',
      psu: 'rm750',
    }
    const r1 = evaluateBuild(cpuBottleneckBuild, true)
    const r2 = evaluateBuild(cpuBottleneckBuild, true)
    eq(r1.score, r2.score)
    eq(r1.bottleneck.side, 'cpu')
    ok(r1.bottleneck.pct >= 20)

    const gpuBottleneckBuild = {
      case: 'o11',
      board: 'b650',
      cpu: 'r7800',
      ramA2: 'd5_16',
      ramB2: 'd5_16',
      gpu: 'rx6600',
      cooler: 'aio240',
      ssd: 's990',
      psu: 'rm750',
    }
    const rGpu = evaluateBuild(gpuBottleneckBuild, true)
    eq(rGpu.bottleneck.side, 'gpu')
    ok(rGpu.bottleneck.pct >= 20)

    // Tampered benchmark score cannot bypass domain sell check
    let g = newGame('career')
    g = buyAndInstall(g, 's2', 'case')
    g = buyAndInstall(g, 'fsp600', 'psu')
    g = buyAndInstall(g, 'b550', 'board')
    g = buyAndInstall(g, 'r5', 'cpu')
    g = apply(g, { type: 'paste' })
    g = buyAndInstall(g, 'h212', 'cooler')
    g = buyAndInstall(g, 'd4_8', 'ramA2')
    g = buyAndInstall(g, 'd4_8', 'ramB2')
    g = buyAndInstall(g, 'rx6600', 'gpu')
    g = buyAndInstall(g, 's970', 'ssd')
    g = apply(g, { type: 'test' })
    const tampered: Game = { ...g, benchmark: { ...g.benchmark!, score: 99999 } }
    throws(() => apply(tampered, { type: 'sell' }), /güncel değil/)

    // Rescue check
    eq(canRescue(g), false)
    throws(() => apply(g, { type: 'rescue' }), /gerek yok/)
    const broke: Game = { ...newGame('career'), balance: 5000 }
    eq(canRescue(broke), true)
    const rescued = apply(broke, { type: 'rescue' })
    eq(rescued.balance, 23000)
  }

  // 12. F-03: Deterministic replacement offer uniqueness across rep 0/1/2, repeated deliveries, legacy saves & exhausted pool
  {
    const rngSamples = [0, 0.15, 0.34, 0.5, 0.72, 0.999]

    // Rep 0: 3 eligible templates; excluding 2 active leaves exactly 1 unique template deterministically
    for (const r of rngSamples) {
      const rep0 = createOrder(10, 0, undefined, ['gaming_1080p', 'esports_dual'], () => r)
      eq(getOrderTemplateId(rep0), 'video_editing_4k', `Rep 0 replacement must pick sole unused template (rng=${r})`)
    }

    // Rep 1: 4 eligible templates; excluding 2 active must NEVER return either active template
    for (const r of rngSamples) {
      const active = ['esports_dual', 'video_editing_4k']
      const rep1 = createOrder(11, 1, undefined, active, () => r)
      const tid = getOrderTemplateId(rep1)
      ok(tid && !active.includes(tid), `Rep 1 replacement duplicated active template: ${String(tid)}`)
    }

    // Rep 2: 5 eligible templates; excluding 2 active must NEVER return either active template
    for (const r of rngSamples) {
      const active = ['gaming_1080p', 'stream_design_nv']
      const rep2 = createOrder(12, 2, undefined, active, () => r)
      const tid = getOrderTemplateId(rep2)
      ok(tid && !active.includes(tid), `Rep 2 replacement duplicated active template: ${String(tid)}`)
    }

    // Exhausted unique pool fallback: all 3 rep-0 templates already active -> falls back safely to eligible pool
    for (const r of rngSamples) {
      const exhausted = createOrder(
        13,
        0,
        undefined,
        ['gaming_1080p', 'esports_dual', 'video_editing_4k'],
        () => r
      )
      ok(
        ['gaming_1080p', 'esports_dual', 'video_editing_4k'].includes(getOrderTemplateId(exhausted) ?? ''),
        'Exhausted pool must safely fall back to eligible templates'
      )
    }

    // Legacy save compatibility: orders lacking templateId still deduplicate via purpose fallback & stay valid
    let legacyGame = newGame('career')
    legacyGame = {
      ...legacyGame,
      balance: 200000,
      offers: legacyGame.offers.map(({ templateId: _stripped, ...rest }) => rest as Order),
    }
    eq(isValidGame(legacyGame), true, 'Legacy save without templateId must remain valid')
    eq(getOrderTemplateId(legacyGame.offers[0]), 'gaming_1080p')
    eq(getOrderTemplateId(legacyGame.offers[1]), 'esports_dual')
    eq(getOrderTemplateId(legacyGame.offers[2]), 'video_editing_4k')

    // Repeated deliveries (5 consecutive sales from legacy save): always 3 offers, all unique templates, balance & rep preserved
    let g = legacyGame
    for (let saleIdx = 0; saleIdx < 5; saleIdx++) {
      const targetOrder = g.offers[0]
      const balBefore = g.balance
      const repBefore = g.reputation
      // Build high-end rig meeting every possible order requirement (64GB dual DDR5, NVIDIA, 2TB SSD, liquid cooling)
      g = apply(g, { type: 'selectOffer', orderId: targetOrder.id })
      g = buyAndInstall(g, 'o11', 'case')
      g = buyAndInstall(g, 'vx1000', 'psu')
      g = buyAndInstall(g, 'b650', 'board')
      g = buyAndInstall(g, 'r7800', 'cpu')
      g = apply(g, { type: 'paste' })
      g = buyAndInstall(g, 'aio240', 'cooler')
      g = buyAndInstall(g, 'd5_32', 'ramA2')
      g = buyAndInstall(g, 'd5_32', 'ramB2')
      g = buyAndInstall(g, 'rtx4070ti', 'gpu')
      g = buyAndInstall(g, 's990', 'ssd')
      const expectedCost = buildCost(g.build)
      g = apply(g, { type: 'test' })
      g = apply(g, { type: 'sell' })

      eq(g.offers.length, 3, `Offer count must remain 3 after sale #${saleIdx + 1}`)
      eq(g.reputation, repBefore + 1, 'Reputation must increment by 1 on delivery')
      eq(g.balance, balBefore - expectedCost + targetOrder.budget, 'Economic balance formula must stay exact')
      eq(isValidGame(g), true, 'Game state after sale must pass storage validation')

      const ids = g.offers.map((o) => getOrderTemplateId(o))
      eq(new Set(ids).size, 3, `Active offers must have 3 unique templates after sale #${saleIdx + 1}: ${ids.join(', ')}`)
    }
  }

  // 13. F-04: DDR4/DDR5 compatibility filtering & shared order checklist accuracy
  {
    const dual32Order: Order = {
      id: 99,
      templateId: 'video_editing_4k',
      customer: 'Test Müşteri',
      purpose: 'Video Kurgu İstasyonu',
      budget: 27500,
      minimum: 6100,
      note: 'Test',
      requirements: { requireDualChannel: true, minRamGb: 32, minStorageGb: 1000 },
    }
    const dual64Order: Order = {
      ...dual32Order,
      id: 100,
      requirements: { requireDualChannel: true, minRamGb: 64 },
    }
    const baseGame: Game = { ...newGame('career'), offers: [dual32Order], activeOrderId: dual32Order.id }

    const chipState = (g: Game, labelPrefix: string, order: Order = dual32Order) =>
      evaluateOrderChecklist(g, order).find((c) => c.label.startsWith(labelPrefix))?.state

    // (a) Empty inventory -> pending checklist, all catalog parts compatible
    eq(chipState(baseGame, 'Çift Kanal RAM'), 'pending')
    eq(chipState(baseGame, 'Min 32 GB RAM'), 'pending')
    eq(getEffectiveCompatibility({}, {}, parts.b550).ok, true)
    eq(getEffectiveCompatibility({}, {}, parts.b650).ok, true)
    eq(getEffectiveCompatibility({}, {}, parts.d4_16).ok, true)
    eq(getEffectiveCompatibility({}, {}, parts.d5_16).ok, true)

    // (b) Installed DDR4 board + DDR5-only inventory -> must stay pending, DDR5 RAM incompatible
    const ddr4BoardDdr5Inv: Game = {
      ...baseGame,
      build: { case: 's2', board: 'b550' },
      inventory: { d5_16: 2 },
    }
    eq(chipState(ddr4BoardDdr5Inv, 'Çift Kanal RAM'), 'pending')
    eq(chipState(ddr4BoardDdr5Inv, 'Min 32 GB RAM'), 'pending')
    eq(getEffectiveCompatibility(ddr4BoardDdr5Inv.build, ddr4BoardDdr5Inv.inventory, parts.d5_16).ok, false)
    eq(getEffectiveCompatibility(ddr4BoardDdr5Inv.build, ddr4BoardDdr5Inv.inventory, parts.d5_16).source, 'build')
    eq(getEffectiveCompatibility(ddr4BoardDdr5Inv.build, ddr4BoardDdr5Inv.inventory, parts.d4_16).ok, true)

    // (c) Installed DDR5 board + DDR4-only inventory -> must stay pending (fixes original F-04 false "(Stokta)")
    const ddr5BoardDdr4Inv: Game = {
      ...baseGame,
      build: { case: 'o11', board: 'b650' },
      inventory: { d4_16: 2 },
    }
    eq(chipState(ddr5BoardDdr4Inv, 'Çift Kanal RAM'), 'pending')
    eq(chipState(ddr5BoardDdr4Inv, 'Min 32 GB RAM'), 'pending')
    eq(getEffectiveCompatibility(ddr5BoardDdr4Inv.build, ddr5BoardDdr4Inv.inventory, parts.d4_16).ok, false)
    eq(getEffectiveCompatibility(ddr5BoardDdr4Inv.build, ddr5BoardDdr4Inv.inventory, parts.d5_16).ok, true)

    // (d) No board mounted + DDR4-only RAM in inventory -> DDR5 board flagged incompatible (inventory), DDR4 board compatible
    eq(getEffectiveCompatibility({}, { d4_16: 2 }, parts.b650).ok, false)
    eq(getEffectiveCompatibility({}, { d4_16: 2 }, parts.b650).source, 'inventory')
    eq(getEffectiveCompatibility({}, { d4_16: 2 }, parts.b550).ok, true)

    // (e) Mixed DDR4 + DDR5 inventory (no board mounted):
    //     - Must NOT falsely reject either DDR4 or DDR5 motherboard
    //     - 1x16 DDR4 + 1x16 DDR5 cannot combine to satisfy dual-channel or 32 GB!
    eq(getEffectiveCompatibility({}, { d4_16: 1, d5_16: 1 }, parts.b550).ok, true)
    eq(getEffectiveCompatibility({}, { d4_16: 1, d5_16: 1 }, parts.b650).ok, true)
    const mixedOneEach: Game = { ...baseGame, inventory: { d4_16: 1, d5_16: 1 } }
    eq(chipState(mixedOneEach, 'Çift Kanal RAM'), 'pending')
    eq(chipState(mixedOneEach, 'Min 32 GB RAM'), 'pending')

    // Mixed inventory where DDR4 has 2x16 GB + unrelated 1x16 DDR5 -> DDR4 satisfies both requirements
    const mixedValidDdr4: Game = { ...baseGame, inventory: { d4_16: 2, d5_16: 1 } }
    eq(chipState(mixedValidDdr4, 'Çift Kanal RAM'), 'inv')
    eq(chipState(mixedValidDdr4, 'Min 32 GB RAM'), 'inv')

    // (f) Compatible dual-channel quantities: 1 mounted + 1 compatible in inv = inv; 1 total = pending
    const oneMountedOneInv: Game = {
      ...baseGame,
      build: { case: 'o11', board: 'b650', ramA2: 'd5_16' },
      inventory: { d5_16: 1 },
    }
    eq(chipState(oneMountedOneInv, 'Çift Kanal RAM'), 'inv')
    eq(chipState(oneMountedOneInv, 'Min 32 GB RAM'), 'inv')
    const oneMountedNoneInv: Game = {
      ...baseGame,
      build: { case: 'o11', board: 'b650', ramA2: 'd5_16' },
      inventory: { d4_16: 2 },
    }
    eq(chipState(oneMountedNoneInv, 'Çift Kanal RAM'), 'pending')
    eq(chipState(oneMountedNoneInv, 'Min 32 GB RAM'), 'pending')

    // (g) Motherboard 4-DIMM slot capacity limit: 8x8 GB DDR4 = 64 GB raw, but max 4 slots = 32 GB < 64 GB!
    const eightSmallSticks: Game = {
      ...baseGame,
      build: { case: 's2', board: 'b550' },
      inventory: { d4_8: 8 },
    }
    eq(chipState(eightSmallSticks, 'Min 64 GB RAM', dual64Order), 'pending')
    const fourSixteenSticks: Game = {
      ...baseGame,
      build: { case: 's2', board: 'b550' },
      inventory: { d4_16: 4 },
    }
    eq(chipState(fourSixteenSticks, 'Min 64 GB RAM', dual64Order), 'inv')

    // (h) Inventory-only motherboard vs multiple inventory boards + AM5 CPU upgrade with leftover DDR4 RAM
    const invDdr5BoardOnly: Game = { ...baseGame, inventory: { b650: 1, d4_16: 2 } }
    eq(chipState(invDdr5BoardOnly, 'Çift Kanal RAM'), 'pending')
    eq(getEffectiveCompatibility({}, { b650: 1, b760: 1 }, parts.d4_16).ok, false) // both inv boards are DDR5
    eq(getEffectiveCompatibility({}, { b550: 1, b650: 1 }, parts.d4_16).ok, true) // mixed inv boards allow both
    eq(getEffectiveCompatibility({}, { b550: 1, b650: 1 }, parts.d5_16).ok, true)
    eq(getEffectiveCompatibility({}, { r7800: 1, d4_16: 2 }, parts.b650).ok, true) // AM5 CPU upgrade not blocked by leftover DDR4
    eq(getEffectiveCompatibility({}, { r7800: 1, d4_16: 2 }, parts.b550).ok, false) // AM4 board incompatible with AM5 CPU

    // (i) Shared checklist helper returns consistent deterministic structure for both Ticket and ShopView
    const list1 = evaluateOrderChecklist(mixedValidDdr4, dual32Order)
    const list2 = evaluateOrderChecklist(mixedValidDdr4)
    eq(list1.length, list2.length)
    for (let i = 0; i < list1.length; i++) {
      eq(list1[i].label, list2[i].label)
      eq(list1[i].state, list2[i].state)
      eq(list1[i].cat, list2[i].cat)
    }
  }
}

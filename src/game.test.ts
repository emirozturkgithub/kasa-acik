import { eq, ok, throws } from './testAssert'
import {
  activeOrder,
  analyzeRam,
  apply,
  buildCost,
  canRescue,
  checkOrderRequirements,
  evaluateBuild,
  evaluatePowerState,
  newGame,
  type Game,
} from './game'

type InstallSlot = Extract<Parameters<typeof apply>[1], { type: 'install' }>['slot']

function buyAndInstall(g: Game, id: string, slot: InstallSlot): Game {
  let next = apply(g, { type: 'buy', id, quantity: 1 })
  next = apply(next, { type: 'install', id, slot })
  return next
}

export function runGameTests() {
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
}

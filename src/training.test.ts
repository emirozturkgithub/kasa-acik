import { eq, match, ok, throws } from './testAssert'
import { CABLES, SCREWS, type ScrewId } from './training/trainingData'
import {
  aimPaste,
  alignMotherboard,
  alignRamNotch,
  cleanPaste,
  connectCable,
  createInitialTrainingState,
  diagnoseTraining,
  disconnectCable,
  evaluatePaste,
  flipPsuFan,
  installTrainingPart,
  placeScrew,
  pressPowerButton,
  removePcieCover,
  removeTrainingPart,
  rotateCpu,
  stepPaste,
  stepScrew,
  toggleCablePolarity,
  toggleCpuLever,
  togglePcieLatch,
  toggleRamLatch,
  toggleSidePanel,
} from './training/trainingEngine'

function tightenScrewFully(state: ReturnType<typeof createInitialTrainingState>, id: ScrewId) {
  let next = placeScrew(state, id)
  while (next.screws[id].progress < 1) {
    next = stepScrew(next, id, 0.35)
  }
  return next
}

export function runTrainingTests() {
  // 1. Screw lifecycle: partial tighten -> stop -> complete -> full loosen returns to tray
  {
    let s = createInitialTrainingState()
    s = toggleSidePanel(s)
    s = alignMotherboard(s)
    s = installTrainingPart(s, 'board')

    s = placeScrew(s, 'mb_1')
    eq(s.screws.mb_1.placed, true)
    s = stepScrew(s, 'mb_1', 0.42)
    ok(s.screws.mb_1.progress > 0.4 && s.screws.mb_1.progress < 0.7)

    throws(() => removeTrainingPart(s, 'board'), /vidaların tamamını tornavidayla sök/)

    s = stepScrew(s, 'mb_1', 0.6)
    eq(s.screws.mb_1.progress, 1)

    s = stepScrew(s, 'mb_1', -0.45)
    eq(s.screws.mb_1.placed, true)
    ok(s.screws.mb_1.progress < 1 && s.screws.mb_1.progress > 0)

    s = stepScrew(s, 'mb_1', -0.7)
    eq(s.screws.mb_1.placed, false)
    eq(s.screws.mb_1.progress, 0)

    s = removeTrainingPart(s, 'board')
    eq(s.partsInstalled.board, false)
  }

  // 2. RAM retention latches must be opened first & auto-lock on install
  {
    let s = createInitialTrainingState()
    s = toggleSidePanel(s)
    s = alignMotherboard(s)
    s = installTrainingPart(s, 'board')
    s = alignRamNotch(s)

    throws(() => installTrainingPart(s, 'ram_a2'), /yan çentiklerini/)
    s = toggleRamLatch(s, 'ram_a2')
    eq(s.ramLatchesOpen.ram_a2, true)
    s = installTrainingPart(s, 'ram_a2')
    eq(s.partsInstalled.ram_a2, true)
    // Auto-locks latch when RAM clicks in!
    eq(s.ramLatchesOpen.ram_a2, false)
  }

  // 3. Thermal paste close-up teaching: off-center, too little, too much, clean, ideal centered
  {
    let s = createInitialTrainingState()
    s = toggleSidePanel(s)
    s = alignMotherboard(s)
    s = installTrainingPart(s, 'board')
    s = toggleCpuLever(s)
    throws(() => installTrainingPart(s, 'cpu'), /altın yön üçgeni/)
    s = rotateCpu(s)
    s = rotateCpu(s)
    s = rotateCpu(s)
    s = installTrainingPart(s, 'cpu')
    s = toggleCpuLever(s)

    // Default aim starts off-center!
    eq(evaluatePaste(s).isCentered, false)
    s = stepPaste(s, 0.6)
    eq(evaluatePaste(s).status, 'off_center')
    throws(() => installTrainingPart(s, 'cooler'), /tam ortasına sürülmemiş/)

    // Clean, center, dispense too little -> rejected
    s = cleanPaste(s)
    s = aimPaste(s, 0, 0)
    s = stepPaste(s, 0.25)
    eq(evaluatePaste(s).status, 'too_little')
    throws(() => installTrainingPart(s, 'cooler'), /çok az/)

    // Squeeze too much (>0.85) -> rejected with overflow warning
    s = stepPaste(s, 0.8)
    eq(evaluatePaste(s).status, 'too_much')
    throws(() => installTrainingPart(s, 'cooler'), /fazla sürülmüş/)

    // Clean and apply ideal pea-size (0.65) right in the center -> succeeds!
    s = cleanPaste(s)
    s = aimPaste(s, 0, 0)
    s = stepPaste(s, 0.65)
    eq(evaluatePaste(s).status, 'ideal')
    eq(evaluatePaste(s).readyForCooler, true)

    s = installTrainingPart(s, 'cooler')
    throws(() => placeScrew(s, 'cooler_2'), /çapraz sırayla/)
    s = tightenScrewFully(s, 'cooler_1')
    throws(() => placeScrew(s, 'cooler_3'), /çapraz sırayla/)
    s = tightenScrewFully(s, 'cooler_2')
    s = tightenScrewFully(s, 'cooler_3')
    s = tightenScrewFully(s, 'cooler_4')

    throws(() => installTrainingPart(s, 'psu'), /PSU fanı yukarı/)
    s = flipPsuFan(s)
    s = installTrainingPart(s, 'psu')
    eq(s.partsInstalled.psu, true)
  }

  // 4. Full assembly, faults, AND closing side panel before booting still succeeds!
  {
    let s = createInitialTrainingState()
    s = toggleSidePanel(s)
    s = alignMotherboard(s)
    s = installTrainingPart(s, 'board')
    for (const id of ['mb_1', 'mb_2', 'mb_3', 'mb_4', 'mb_5'] as ScrewId[]) {
      s = tightenScrewFully(s, id)
    }

    s = toggleCpuLever(s)
    s = rotateCpu(s)
    s = rotateCpu(s)
    s = rotateCpu(s)
    s = installTrainingPart(s, 'cpu')
    s = toggleCpuLever(s)
    s = toggleRamLatch(s, 'ram_a2')
    s = toggleRamLatch(s, 'ram_b2')
    s = alignRamNotch(s)
    s = installTrainingPart(s, 'ram_a2')
    s = installTrainingPart(s, 'ram_b2')
    s = aimPaste(s, 0, 0)
    s = stepPaste(s, 0.65)
    s = installTrainingPart(s, 'cooler')
    for (const id of ['cooler_1', 'cooler_2', 'cooler_3', 'cooler_4'] as ScrewId[]) {
      s = tightenScrewFully(s, id)
    }
    s = installTrainingPart(s, 'ssd')
    s = tightenScrewFully(s, 'ssd_1')
    s = tightenScrewFully(s, 'ssd_2')
    s = installTrainingPart(s, 'hdd')
    s = tightenScrewFully(s, 'hdd_1')
    s = tightenScrewFully(s, 'hdd_2')
    s = tightenScrewFully(s, 'hdd_3')
    s = removePcieCover(s)
    s = togglePcieLatch(s)
    s = installTrainingPart(s, 'gpu')
    s = tightenScrewFully(s, 'gpu_1')
    s = flipPsuFan(s)
    s = installTrainingPart(s, 'psu')
    for (const id of ['psu_1', 'psu_2', 'psu_3', 'psu_4'] as ScrewId[]) {
      s = tightenScrewFully(s, id)
    }

    throws(() => connectCable(s, 'usb3', 'HD_AUDIO'), /Yanlış başlık.*JUSB3/)

    s = toggleCablePolarity(s, 'hdd_led')
    throws(() => connectCable(s, 'hdd_led', 'JFP1_HDD_LED'), /Ters polarite/)
    s = toggleCablePolarity(s, 'hdd_led')
    s = connectCable(s, 'hdd_led', 'JFP1_HDD_LED')

    s = toggleCablePolarity(s, 'power_sw')
    s = connectCable(s, 'power_sw', 'JFP1_PWR_SW')

    for (const c of CABLES) {
      if (c.id === 'hdd_led' || c.id === 'power_sw' || c.id === 'cpu_eps') continue
      s = connectCable(s, c.id, c.targetHeaderId)
    }

    s = disconnectCable(s, 'usb3')
    eq(s.cables.usb3.connected, false)
    s = connectCable(s, 'usb3', 'JUSB3')

    const diagRes = pressPowerButton(s)
    eq(diagRes.next.bootSuccess, false)
    const titles = diagRes.issues.map((i) => i.title).join(' | ')
    match(titles, /Anakart Vidası #6/)
    match(titles, /HDD Vidası #4/)
    match(titles, /8-Pin CPU \/ EPS Güç/)

    s = tightenScrewFully(s, 'mb_6')
    s = tightenScrewFully(s, 'hdd_4')
    s = connectCable(s, 'cpu_eps', 'CPU_PWR1')

    // Close the side glass panel before booting -> MUST STILL BOOT CLEANLY!
    s = toggleSidePanel(s)
    eq(s.sidePanelOpen, false)
    eq(diagnoseTraining(s).length, 0)
    const finalBoot = pressPowerButton(s)
    eq(finalBoot.issues.length, 0)
    eq(finalBoot.stage, 'post_bios')
    eq(finalBoot.next.poweredOn, true)
    eq(finalBoot.next.bootSuccess, true)
    eq(SCREWS.length, 21)
  }

  // 5. NaN/Infinity guards, side-panel enforcement for internal ops (rear PSU screws still allowed), and Power vs POST stages
  {
    let s = createInitialTrainingState()
    // Pressing power on empty case -> no_power
    const pEmpty = pressPowerButton(s)
    eq(pEmpty.stage, 'no_power')
    eq(pEmpty.next.poweredOn, false)

    s = toggleSidePanel(s)
    s = alignMotherboard(s)
    s = installTrainingPart(s, 'board')
    s = flipPsuFan(s)
    s = installTrainingPart(s, 'psu')
    s = connectCable(s, 'atx_24', 'ATX_PWR1')
    s = connectCable(s, 'power_sw', 'JFP1_PWR_SW')

    // Electrical power rail wired -> power_no_post (distinct from no_power!)
    const pNoPost = pressPowerButton(s)
    eq(pNoPost.stage, 'power_no_post')
    eq(pNoPost.next.bootSuccess, false)

    // NaN / Infinity screw delta rejected
    s = placeScrew(s, 'mb_1')
    throws(() => stepScrew(s, 'mb_1', Number.NaN), /Geçersiz vida/)
    throws(() => stepScrew(s, 'mb_1', Number.POSITIVE_INFINITY), /Geçersiz vida/)

    // Close side panel -> internal screw/cable/part actions blocked, but external rear PSU screws still work!
    s = toggleSidePanel(s)
    throws(() => placeScrew(s, 'mb_2'), /yan kapağını aç/)
    throws(() => stepScrew(s, 'mb_1', 0.5), /yan kapağını aç/)
    throws(() => disconnectCable(s, 'atx_24'), /yan kapağını aç/)
    throws(() => removeTrainingPart(s, 'board'), /yan kapağını aç/)
    s = placeScrew(s, 'psu_1')
    s = stepScrew(s, 'psu_1', 1)
    eq(s.screws.psu_1.progress, 1)
  }

  // 6. PCIe x16 retention latch lifecycle (must open before GPU, auto-locks on seat, auto-opens on remove)
  {
    let s = createInitialTrainingState()
    s = toggleSidePanel(s)
    s = alignMotherboard(s)
    s = installTrainingPart(s, 'board')
    s = removePcieCover(s)

    throws(() => installTrainingPart(s, 'gpu'), /kilitleme çentiğini/)
    s = togglePcieLatch(s)
    eq(s.pcieLatchOpen, true)

    s = installTrainingPart(s, 'gpu')
    eq(s.partsInstalled.gpu, true)
    eq(s.pcieLatchOpen, false)

    throws(() => togglePcieLatch(s), /ekran kartı takılı/)

    s = removeTrainingPart(s, 'gpu')
    eq(s.partsInstalled.gpu, false)
    eq(s.pcieLatchOpen, true)
  }
}

import { eq, match, ok, throws } from './testAssert'
import * as T from 'three'
import { frontDragOffset, nearestFrontPair } from './training/frontDrag'
import { BOARD_SCREWS, BOARD_TARGET, motherboardAlignment } from './training/boardMount'
import {
  CABLES, HEADERS, JFP1, MANUAL_PAGES, PIN_PITCH, getPartDef,
  CASE_CABLE_IDS, CASE_IO_VIEW, CASE_PLUGS,
  PSU_CABLE_VIEW, PSU_HARNESS_SPLIT, PSU_PLUGS, SCREWS,
  getCableDef, getHeaderDef, type PsuCableId, type ScrewId,
} from './training/trainingData'
import { aimLead, headerAnchor, isSnapped, makeLooseSleeve, moveLead, pickHeader, plugSeat, type LeadDrag } from './training/psuCableMotion'
import { buildCaseConnector, buildConnectedCablesGroup, buildPartMesh, disposeTrainingGroup } from './training/trainingModels'
import { loadTraining, saveTraining } from './training/trainingStorage'
import {
  aimPaste,
  seatMotherboard,
  alignRamNotch,
  cleanPaste,
  confirmOrientation,
  connectCable,
  createInitialTrainingState,
  diagnoseTraining,
  disconnectCable,
  evaluatePaste,
  flipPsuFan,
  inspectionAngle,
  installTrainingPart,
  isPartSecured,
  isScrewStripped,
  nextCoolerScrew,
  placeScrew,
  pressPowerButton,
  removePcieCover,
  removeTrainingPart,
  replaceStrippedScrew,
  rotateCpu,
  snapInspectionAngle,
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
  // A board must fit the standoffs and the rear cutout before it becomes part of the build.
  {
    const initial = createInitialTrainingState()
    throws(() => seatMotherboard(initial, BOARD_TARGET), /yan kapağını aç/)
    const open = toggleSidePanel(initial)
    const reversed = { ...BOARD_TARGET, angle: Math.PI }
    const displaced = { ...BOARD_TARGET, x: BOARD_TARGET.x + 0.72 }
    const close = { ...BOARD_TARGET, x: BOARD_TARGET.x + 0.11, angle: 0.06 }
    eq(motherboardAlignment(reversed).ready, false)
    eq(motherboardAlignment(displaced).ready, false)
    eq(motherboardAlignment({ ...BOARD_TARGET, x: Number.NaN }).ready, false)
    eq(motherboardAlignment(close).ready, true)
    throws(() => seatMotherboard(open, reversed), /arka bağlantı/)
    throws(() => seatMotherboard(open, displaced), /yükselticilere/)
    eq(open.partsInstalled.board, false)
    let seated = seatMotherboard(open, close)
    eq(seated.partsInstalled.board, true)
    eq(isPartSecured(seated, 'board'), false)
    eq(loadTraining({ getItem: () => JSON.stringify(seated) }).partsInstalled.board, true)
    for (const screw of BOARD_SCREWS) seated = tightenScrewFully(seated, screw.id)
    const legacy = loadTraining({ getItem: () => JSON.stringify({ ...seated, boardAligned: false }) })
    eq(legacy.partsInstalled.board, true)
    eq(isPartSecured(legacy, 'board'), true)
  }

  // The manual numbers JFP1 from the lower left, with pin 9 unused and 10 absent.
  {
    const start = { x: 26, y: 302 }
    const targets = [
      { header: 'JFP1_RST_SW', rect: { left: 100, top: 100, width: 44, height: 22 } },
      { header: 'JFP1_PWR_SW', rect: { left: 100, top: 122, width: 44, height: 22 } },
    ] as const
    for (const y of [302, 98, 101, 110, 110, 121, 122, 130, 96, 90, 302]) {
      const x = y === 302 ? 26 : 119
      const offset = frontDragOffset(start, { x, y })
      eq(offset.x + start.x, x)
      eq(offset.y + start.y, y)
    }
    eq(nearestFrontPair([...targets], 119, 121), 'JFP1_RST_SW')
    eq(nearestFrontPair([...targets].reverse(), 119, 123), 'JFP1_PWR_SW')
    eq(nearestFrontPair([...targets], 119, 122), null)
    eq(nearestFrontPair([...targets], 119, 90), null)
    eq(MANUAL_PAGES[6].diagram, 'front_panel')
    eq(MANUAL_PAGES[7].diagram, 'gpu')
    const board = buildPartMesh('board', {
      poweredOn: false, cpuRotation: 0, ramNotchAligned: false, psuFanDown: false, onTable: false,
    })
    board.position.set(...getPartDef('board').mountPos)
    const pin = (n: number) => board.getObjectByName('JFP1-' + n)!.getWorldPosition(new T.Vector3())
    const first = pin(1)
    for (let n = 1; n <= 9; n++) {
      const expected = first.clone().add(new T.Vector3(Math.floor((n - 1) / 2), 1 - n % 2, 0).multiplyScalar(PIN_PITCH))
      ok(pin(n).distanceTo(expected) < 1e-6)
    }
    ok(!board.getObjectByName('JFP1-10'))
    ok(board.getObjectByName('JFP1-base'))
    const layout = { power_led: '2,4', power_sw: '6,8', hdd_led: '1,3', reset_sw: '5,7' }
    eq(JFP1.length, 4)
    for (const gpu of [false, true]) {
      let s = seatMotherboard(toggleSidePanel(createInitialTrainingState()), BOARD_TARGET)
      if (gpu) s = installTrainingPart(togglePcieLatch(removePcieCover(s)), 'gpu')
      for (const { id, header, pins } of JFP1) {
        eq(pins.join(','), layout[id])
        eq(getCableDef(id).targetHeaderId, header)
        for (const other of JFP1) {
          if (other.id !== id) throws(() => connectCable(s, id, other.header), /Yanlış başlık/)
        }
        s = toggleCablePolarity(s, id)
        if (id.endsWith('_led')) {
          throws(() => connectCable(s, id, header), /Ters polarite/)
          s = toggleCablePolarity(s, id)
        }
        s = connectCable(s, id, header)
        eq(s.cables[id].connected, true)
      }
      eq(s.partsInstalled.gpu, gpu)
      const cables = buildConnectedCablesGroup(s.cables)
      for (const { id, header, pins } of JFP1) {
        const plug = cables.getObjectByName('plug-' + id)!
        const center = pin(pins[0]).lerp(pin(pins[1]), 0.5)
        ok(plug.position.distanceTo(center) < 0.005)
        ok(plug.position.distanceTo(new T.Vector3(...getHeaderDef(header).pos)) < 1e-6)
      }
      disposeTrainingGroup(cables)
    }
    disposeTrainingGroup(board)
  }

  // Project the actual sockets into a viewport with a page offset. A loose end
  // follows the cursor without changing the assembly before a validated drop.
  {
    const rect = { left: 85, top: 110, width: 872, height: 640 }
    const camera = new T.PerspectiveCamera(42, rect.width / rect.height, 0.1, 100)
    camera.position.set(...PSU_CABLE_VIEW.pos)
    camera.lookAt(...PSU_CABLE_VIEW.target)
    camera.updateMatrixWorld()
    const screen = (p: T.Vector3) => {
      const v = p.clone().project(camera)
      return new T.Vector2(rect.left + (1 + v.x) * rect.width / 2, rect.top + (1 - v.y) * rect.height / 2)
    }
    const socket = (id: PsuCableId) => screen(headerAnchor(getHeaderDef(getCableDef(id).targetHeaderId), new T.Vector3()))
    let s = seatMotherboard(toggleSidePanel(createInitialTrainingState()), BOARD_TARGET)
    throws(() => connectCable(s, 'atx_24', 'ATX_PWR1'), /güç kaynağına/)
    s = installTrainingPart(flipPsuFan(s), 'psu')
    s = installTrainingPart(togglePcieLatch(removePcieCover(s)), 'gpu')
    s = installTrainingPart(installTrainingPart(s, 'ssd'), 'hdd')
    const ids = Object.keys(PSU_PLUGS) as PsuCableId[]
    eq(ids.length, 5)
    let record: string | null = null
    const storage = { setItem: (_: string, value: string) => { record = value }, getItem: () => record }
    for (const id of ids) {
      const home = screen(new T.Vector3(...PSU_PLUGS[id].home))
      for (const other of ids) {
        if (id !== other) ok(home.distanceTo(screen(new T.Vector3(...PSU_PLUGS[other].home))) > 44)
      }
      const drag: LeadDrag = {
        id, pointerId: 7, startX: home.x, startY: home.y,
        x: home.x, y: home.y, moved: false, header: null,
      }
      const move = (p: T.Vector2) => moveLead(drag, p.x, p.y, pickHeader(camera, HEADERS, rect, p.x, p.y, 26))
      move(home)
      eq(drag.moved, false)
      const cursor = new T.Vector2(350, 390)
      move(cursor)
      const tip = aimLead(drag, camera, rect, new T.Vector3())
      ok(screen(tip).distanceTo(cursor) < 0.001)
      const sleeve = makeLooseSleeve(id)
      sleeve.bend(tip, new T.Quaternion())
      const vertices = sleeve.geometry.getAttribute('position')
      const start = new T.Vector3().fromBufferAttribute(vertices, 0)
      const wrong = id === 'atx_24' ? 'cpu_eps' : 'atx_24'
      move(socket(wrong))
      eq(drag.header, getCableDef(wrong).targetHeaderId)
      eq(isSnapped(drag), false)
      throws(() => connectCable(s, id, drag.header!), /Yanlış başlık/)
      eq(s.cables[id].connected, false)
      move(socket(id).addScalar(4))
      ok(isSnapped(drag))
      const seat = plugSeat(id)
      aimLead(drag, camera, rect, tip)
      ok(tip.distanceTo(seat.position) < 0.03)
      sleeve.bend(tip, seat.quaternion)
      ok(new T.Vector3().fromBufferAttribute(vertices, 0).distanceTo(start) < 0.0001)
      ok(start.distanceTo(new T.Vector3(...PSU_HARNESS_SPLIT)) <= 0.031)
      ok(vertices.array.every(Number.isFinite))
      sleeve.geometry.dispose()
      // Leaving the viewport after a snap cancels without committing it.
      move(new T.Vector2(-1, -1))
      eq(drag.header, null)
      eq(isSnapped(drag), false)
      eq(s.cables[id].connected, false)
      move(socket(id))
      s = connectCable(s, id, drag.header!)
      eq(saveTraining(s, storage), true)
      s = loadTraining(storage)
      const group = buildConnectedCablesGroup(s.cables)
      const plug = group.getObjectByName('plug-' + id)
      ok(plug && plug.position.equals(seat.position) && plug.quaternion.equals(seat.quaternion))
      disposeTrainingGroup(group)
      throws(() => removeTrainingPart(s, 'psu'), /kabloyu çıkar/)
      eq(disconnectCable(s, id).cables[id].connected, false)
    }
    for (const id of ids) eq(s.cables[id].connected, true)
  }

  // The case leads keep their front-panel anchors and share their geometry and seating pose with restored saves.
  {
    const rect = { left: 60, top: 40, width: 810, height: 620 }
    const camera = new T.PerspectiveCamera(42, rect.width / rect.height, 0.1, 100)
    camera.position.set(...CASE_IO_VIEW.pos)
    camera.lookAt(...CASE_IO_VIEW.target)
    camera.updateMatrixWorld()
    const screen = (point: T.Vector3) => {
      const projected = point.clone().project(camera)
      return new T.Vector2(rect.left + (projected.x + 1) * rect.width / 2, rect.top + (1 - projected.y) * rect.height / 2)
    }
    const home = (id: typeof CASE_CABLE_IDS[number]) => screen(new T.Vector3(...CASE_PLUGS[id].home))
    const socket = (id: typeof CASE_CABLE_IDS[number]) => screen(headerAnchor(getHeaderDef(getCableDef(id).targetHeaderId), new T.Vector3()))
    let s = seatMotherboard(toggleSidePanel(createInitialTrainingState()), BOARD_TARGET)
    let record: string | null = null
    const storage = { setItem: (_: string, value: string) => { record = value }, getItem: () => record }
    for (const id of CASE_CABLE_IDS) {
      const h = getCableDef(id).targetHeaderId
      const start = home(id)
      ok(start.x > rect.left && start.x < rect.left + rect.width && start.y > rect.top && start.y < rect.top + rect.height)
      for (const other of CASE_CABLE_IDS) if (id !== other) ok(start.distanceTo(home(other)) > 44)
      const offset = new T.Vector2(12, -8)
      const drag: LeadDrag = {
        id, pointerId: 1, startX: start.x + offset.x, startY: start.y + offset.y,
        x: start.x + offset.x, y: start.y + offset.y, moved: false, header: null,
        offsetX: offset.x, offsetY: offset.y,
      }
      const move = (center: T.Vector2) => moveLead(drag, center.x + offset.x, center.y + offset.y,
        pickHeader(camera, HEADERS.filter(h => h.requiresPart === 'board'), rect, center.x, center.y, 26))
      move(start.clone().add(new T.Vector2(5, -3)))
      const tip = aimLead(drag, camera, rect, new T.Vector3())
      ok(screen(tip).distanceTo(start.clone().add(new T.Vector2(5, -3))) < 0.001)
      const sleeve = makeLooseSleeve(id)
      sleeve.bend(tip, new T.Quaternion())
      const vertices = sleeve.geometry.getAttribute('position')
      const origin = new T.Vector3().fromBufferAttribute(vertices, 0)
      ok(Math.abs(origin.distanceTo(new T.Vector3(...CASE_PLUGS[id].source)) - CASE_PLUGS[id].radius) < 0.0001)

      const wrong = id === 'usb3' ? 'usb2' : 'usb3'
      move(socket(wrong))
      eq(drag.header, getCableDef(wrong).targetHeaderId)
      eq(isSnapped(drag), false)
      throws(() => connectCable(s, id, drag.header!), /Yanlış başlık/)
      move(socket(id))
      eq(drag.header, h)
      drag.reversed = true
      eq(isSnapped(drag), false)
      throws(() => connectCable(s, id, h, true), /Ters fiş yönü/)
      eq(s.cables[id].connected, false)
      drag.reversed = false
      eq(isSnapped(drag), true)
      const seat = plugSeat(id)
      sleeve.bend(aimLead(drag, camera, rect, tip), seat.quaternion)
      ok(new T.Vector3().fromBufferAttribute(vertices, 0).distanceTo(origin) < 0.0001)
      ok(vertices.array.every(Number.isFinite))
      sleeve.geometry.dispose()

      const motherboardSocket = buildCaseConnector(id, true)
      eq(motherboardSocket.children.filter(child => child.name === 'pin').length, CASE_PLUGS[id].columns * 2 - 1)
      disposeTrainingGroup(motherboardSocket)
      s = connectCable(s, id, h)
      eq(saveTraining(s, storage), true)
      s = loadTraining(storage)
      const group = buildConnectedCablesGroup(s.cables)
      for (const cable of CASE_CABLE_IDS) {
        const plug = group.getObjectByName('plug-' + cable)
        eq(Boolean(plug), s.cables[cable].connected)
        if (plug) {
          const seated = plugSeat(cable)
          ok(plug.position.equals(seated.position) && plug.quaternion.equals(seated.quaternion))
          ok(plug.getObjectByName('key'))
        }
      }
      disposeTrainingGroup(group)
    }
    for (const id of CASE_CABLE_IDS) eq(s.cables[id].connected, true)
    const { usb2: _, ...legacyCables } = s.cables
    const legacy = loadTraining({ getItem: () => JSON.stringify({ ...s, cables: legacyCables }) })
    eq(legacy.cables.usb2.connected, false)
    eq(legacy.cables.usb3.connected, true)
    eq(legacy.cables.hd_audio.connected, true)
  }

  // Inspection only changes orientation. Installation remains a separate, guarded action.
  {
    const base = toggleCpuLever(seatMotherboard(toggleSidePanel(createInitialTrainingState()), BOARD_TARGET))
    eq(inspectionAngle(base, 'cpu'), 90)
    eq(snapInspectionAngle('cpu', 49), 90)
    const turned = confirmOrientation(base, 'cpu', -94)
    eq(turned.cpuRotation, 270)
    eq(turned.partsInstalled.cpu, false)
    throws(() => installTrainingPart(turned, 'cpu'), /üçgeni/)
    const ready = confirmOrientation(turned, 'cpu', 364)
    eq(ready.cpuRotation, 0)
    eq(ready.partsInstalled.cpu, false)
    eq(ready.psuFanDown, base.psuFanDown)
    const installed = installTrainingPart(ready, 'cpu')
    eq(installed.partsInstalled.cpu, true)
    throws(() => confirmOrientation(installed, 'cpu', 90), /zaten/)
    eq(base.cpuRotation, 90)
  }

  {
    const base = toggleSidePanel(createInitialTrainingState())
    eq(inspectionAngle(base, 'psu'), 0)
    eq(confirmOrientation(base, 'psu', 35), base)
    throws(() => installTrainingPart(base, 'psu'), /yukarı/)
    const ready = confirmOrientation(base, 'psu', -168)
    eq(inspectionAngle(ready, 'psu'), 180)
    eq(ready.partsInstalled.psu, false)
    eq(ready.cpuRotation, base.cpuRotation)
    eq(confirmOrientation(ready, 'psu', 360).psuFanDown, false)
    const installed = installTrainingPart(ready, 'psu')
    eq(installed.partsInstalled.psu, true)
    throws(() => confirmOrientation(installed, 'psu', 0), /takılıyken/)
    eq(base.psuFanDown, false)
  }

  // 1. Screw lifecycle: partial tighten -> stop -> complete -> full loosen returns to tray
  {
    let s = createInitialTrainingState()
    s = toggleSidePanel(s)
    s = seatMotherboard(s, BOARD_TARGET)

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

    s = tightenScrewFully(s, 'mb_1')
    eq(isScrewStripped(s.screws.mb_1), false)
    s = stepScrew(s, 'mb_1', 0.24)
    eq(isScrewStripped(s.screws.mb_1), false)
    s = stepScrew(s, 'mb_1', 0.24)
    eq(isScrewStripped(s.screws.mb_1), true)
    eq(s.screws.mb_2.placed, false)
    throws(() => stepScrew(s, 'mb_1', -0.24), /Vidayı Değiştir/)
    match(diagnoseTraining(s).find((issue) => issue.id === 'screw_mb_1')!.title, /yalama/)
    s = replaceStrippedScrew(s, 'mb_1')
    eq(s.screws.mb_1.progress, 0.08)
    eq(isScrewStripped(s.screws.mb_1), false)
    s = stepScrew(s, 'mb_1', 1)
    eq(isScrewStripped(s.screws.mb_1), false)
    s = stepScrew(s, 'mb_1', -1)

    s = removeTrainingPart(s, 'board')
    eq(s.partsInstalled.board, false)
  }

  // 2. RAM retention latches must be opened first & auto-lock on install
  {
    let s = createInitialTrainingState()
    s = toggleSidePanel(s)
    s = seatMotherboard(s, BOARD_TARGET)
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
    s = seatMotherboard(s, BOARD_TARGET)
    s = toggleCpuLever(s)
    throws(() => installTrainingPart(s, 'cpu'), /altın yön üçgeni/)
    s = rotateCpu(s)
    s = rotateCpu(s)
    s = rotateCpu(s)
    s = installTrainingPart(s, 'cpu')
    s = toggleCpuLever(s)
    throws(() => removeTrainingPart(s, 'cpu'), /soket mandalını aç/)
    const removedCpu = removeTrainingPart(toggleCpuLever(s), 'cpu')
    eq(removedCpu.partsInstalled.cpu, false)
    eq(removedCpu.cpuLeverOpen, true)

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
    s = seatMotherboard(s, BOARD_TARGET)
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
    s = stepScrew(s, 'cooler_2', 0.5)
    eq(nextCoolerScrew(s), 'cooler_2')
    eq(isPartSecured(s, 'cooler'), false)
    s = replaceStrippedScrew(s, 'cooler_2')
    s = stepScrew(s, 'cooler_2', 1)
    eq(nextCoolerScrew(s), null)
    s = installTrainingPart(s, 'ssd')
    s = tightenScrewFully(s, 'ssd_1')
    s = tightenScrewFully(s, 'ssd_2')
    s = tightenScrewFully(s, 'ssd_3')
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
    match(titles, /SSD Vidası #4/)
    match(titles, /Ekran Kartı Braket Vidası #2/)
    match(titles, /HDD Vidası #4/)
    match(titles, /8-Pin CPU \/ EPS Güç/)

    s = tightenScrewFully(s, 'mb_6')
    s = tightenScrewFully(s, 'ssd_4')
    s = tightenScrewFully(s, 'gpu_2')
    s = tightenScrewFully(s, 'hdd_4')
    s = connectCable(s, 'cpu_eps', 'CPU_PWR1')

    eq(pressPowerButton(disconnectCable(s, 'power_sw')).stage, 'no_power')

    // Close the side glass panel before booting -> MUST STILL BOOT CLEANLY!
    s = toggleSidePanel(s)
    eq(s.sidePanelOpen, false)
    eq(diagnoseTraining(s).length, 0)
    const finalBoot = pressPowerButton(s)
    eq(finalBoot.issues.length, 0)
    eq(finalBoot.stage, 'post_bios')
    eq(finalBoot.next.poweredOn, true)
    eq(finalBoot.next.bootSuccess, true)
    const reversed = {
      ...finalBoot.next,
      cablePolarity: { ...s.cablePolarity, power_led: 'reversed', hdd_led: 'reversed', reset_sw: 'reversed' } as const,
    }
    eq(pressPowerButton(reversed).stage, 'power_no_post')
    const recovered = loadTraining({ getItem: () => JSON.stringify(reversed) })
    eq(recovered.poweredOn, false)
    eq(recovered.bootSuccess, false)
    eq(recovered.cables.power_sw.connected, true)
    eq(recovered.cables.reset_sw.connected, true)
    let corrected = toggleSidePanel(recovered)
    for (const { id, header } of JFP1.filter(pair => pair.id.endsWith('_led'))) {
      eq(recovered.cables[id].connected, false)
      eq(recovered.cablePolarity[id], 'reversed')
      throws(() => connectCable(corrected, id, header), /Ters polarite/)
      corrected = connectCable(toggleCablePolarity(corrected, id), id, header)
    }
    eq(pressPowerButton(toggleSidePanel(corrected)).stage, 'post_bios')
    eq(SCREWS.length, 24)
  }

  // 5. NaN/Infinity guards, side-panel enforcement for internal ops (rear PSU screws still allowed), and Power vs POST stages
  {
    let s = createInitialTrainingState()
    // Pressing power on empty case -> no_power
    const pEmpty = pressPowerButton(s)
    eq(pEmpty.stage, 'no_power')
    eq(pEmpty.next.poweredOn, false)

    s = toggleSidePanel(s)
    s = seatMotherboard(s, BOARD_TARGET)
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
    s = seatMotherboard(s, BOARD_TARGET)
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

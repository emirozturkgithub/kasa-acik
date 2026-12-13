import {
  CABLES,
  MANUAL_PAGES,
  SCREWS,
  TRAINING_PARTS,
  getCableDef,
  getHeaderDef,
  getPartDef,
  getScrewDef,
  isCaseCable,
  isPsuCable,
  type CableDef,
  type CableId,
  type CameraPreset,
  type HeaderId,
  type ScrewId,
  type TrainingPartId,
} from './trainingData'
import { motherboardAlignment, type MotherboardPose } from './boardMount'

export interface ScrewStatus {
  placed: boolean
  progress: number // 0 (removed / in tray) .. 1 (fully seated & tightened)
  overTighten?: number
}

const SCREW_STRIP_LIMIT = 0.46

export function isScrewStripped(screw: ScrewStatus): boolean {
  return (screw.overTighten ?? 0) >= SCREW_STRIP_LIMIT
}

export function isScrewSecured(screw: ScrewStatus): boolean {
  return screw.placed && screw.progress >= 1 && !isScrewStripped(screw)
}

export type RamTrainingSlot = 'ram_a2' | 'ram_b2'
export type InspectablePart = 'cpu' | 'psu'
export type PasteStatus = 'none' | 'too_little' | 'ideal' | 'too_much' | 'off_center'

export interface PasteAnalysis {
  status: PasteStatus
  amountPct: number
  distanceFromCenter: number
  isCentered: boolean
  label: string
  advice: string
  readyForCooler: boolean
}

export interface TrainingState {
  version: 1
  sidePanelOpen: boolean
  boardAligned: boolean
  cpuLeverOpen: boolean
  cpuRotation: 0 | 90 | 180 | 270
  ramLatchesOpen: Record<RamTrainingSlot, boolean>
  ramNotchAligned: boolean
  pasteAmount: number // 0 .. 1.35 (0.45..0.85 = ideal pea size)
  pasteX: number // -0.85 .. +0.85 (0 = exact CPU center)
  pasteY: number // -0.85 .. +0.85 (0 = exact CPU center)
  thermalPasteApplied: boolean
  pcieCoverRemoved: boolean
  pcieLatchOpen: boolean
  psuFanDown: boolean
  partsInstalled: Record<TrainingPartId, boolean>
  screws: Record<ScrewId, ScrewStatus>
  cables: Record<CableId, { connected: boolean }>
  cablePolarity: Record<CableId, 'normal' | 'reversed'>
  manualPage: number
  poweredOn: boolean
  bootSuccess: boolean
}

export interface DiagnosticIssue {
  id: string
  category: 'parça' | 'vida' | 'kablo' | 'ayar'
  title: string
  location: string
  camera: CameraPreset
}

export function createInitialTrainingState(): TrainingState {
  const partsInstalled = Object.fromEntries(
    TRAINING_PARTS.map((p) => [p.id, false])
  ) as Record<TrainingPartId, boolean>

  const screws = Object.fromEntries(
    SCREWS.map((s) => [s.id, { placed: false, progress: 0 }])
  ) as Record<ScrewId, ScrewStatus>

  const cables = Object.fromEntries(
    CABLES.map((c) => [c.id, { connected: false }])
  ) as Record<CableId, { connected: boolean }>

  const cablePolarity = Object.fromEntries(
    CABLES.map((c) => [c.id, 'normal'])
  ) as Record<CableId, 'normal' | 'reversed'>

  return {
    version: 1,
    sidePanelOpen: false,
    boardAligned: false,
    cpuLeverOpen: false,
    cpuRotation: 90,
    ramLatchesOpen: { ram_a2: false, ram_b2: false },
    ramNotchAligned: false,
    pasteAmount: 0,
    pasteX: 0.36,
    pasteY: -0.28,
    thermalPasteApplied: false,
    pcieCoverRemoved: false,
    pcieLatchOpen: false,
    psuFanDown: false,
    partsInstalled,
    screws,
    cables,
    cablePolarity,
    manualPage: 0,
    poweredOn: false,
    bootSuccess: false,
  }
}

export function evaluatePaste(state: Pick<TrainingState, 'pasteAmount' | 'pasteX' | 'pasteY'>): PasteAnalysis {
  const amount = Math.max(0, state.pasteAmount)
  const amountPct = Math.round(amount * 100)
  const distanceFromCenter = Math.hypot(state.pasteX, state.pasteY)
  const isCentered = distanceFromCenter <= 0.28

  if (amount < 0.05) {
    return {
      status: 'none',
      amountPct,
      distanceFromCenter,
      isCentered,
      label: 'Macun Sürülmedi',
      advice: isCentered
        ? 'Şırınga tam ortada! Sol tuşu basılı tutarak bezelye boyutunda (%45–%85) macun sık.'
        : 'Şırıngayı işlemcinin tam ortasına (yeşil hedefe) getir, ardından sol tuşu basılı tut.',
      readyForCooler: false,
    }
  }
  if (amount > 0.85) {
    return {
      status: 'too_much',
      amountPct,
      distanceFromCenter,
      isCentered,
      label: 'Fazla (Taşma Riski!)',
      advice: 'Çok fazla macun sıktın! Soğutucu bastırdığında kenarlardan anakarta taşabilir. Temizleyip tekrar sür.',
      readyForCooler: false,
    }
  }
  if (amount < 0.45) {
    return {
      status: 'too_little',
      amountPct,
      distanceFromCenter,
      isCentered,
      label: 'Az (Yetersiz)',
      advice: isCentered
        ? 'Macun yetersiz! Soğutucu ile işlemci arasında boşluk kalır. %45–%85 aralığına kadar biraz daha sık.'
        : 'Hem az hem de merkezden sapmış! Temizleyip tam ortaya ideal miktarda sür.',
      readyForCooler: false,
    }
  }
  if (!isCentered) {
    return {
      status: 'off_center',
      amountPct,
      distanceFromCenter,
      isCentered,
      label: 'Merkezden Sapmış',
      advice: 'Miktar iyi ama macun işlemcinin tam ortasına sürülmemiş! Eşit dağılım için temizleyip tam ortaya uygula.',
      readyForCooler: false,
    }
  }
  return {
    status: 'ideal',
    amountPct,
    distanceFromCenter,
    isCentered: true,
    label: '✓ İdeal (Tam Orta · Bezelye Boyutu)',
    advice: 'Mükemmel! Soğutucu oturduğunda işlemci yüzeyine ince ve eşit tabaka halinde yayılacak.',
    readyForCooler: true,
  }
}

export function getScrewsForPart(partId: TrainingPartId) {
  return SCREWS.filter((s) => s.part === partId)
}

export function isPartSecured(state: TrainingState, partId: TrainingPartId): boolean {
  const list = getScrewsForPart(partId)
  return list.every((s) => isScrewSecured(state.screws[s.id]))
}

export function nextCoolerScrew(state: TrainingState): ScrewId | null {
  const coolerScrews = SCREWS.filter((s) => s.part === 'cooler').sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  for (const s of coolerScrews) {
    const st = state.screws[s.id]
    if (!isScrewSecured(st)) return s.id
  }
  return null
}

export function toggleSidePanel(state: TrainingState): TrainingState {
  return { ...state, sidePanelOpen: !state.sidePanelOpen }
}

export function seatMotherboard(state: TrainingState, pose: MotherboardPose): TrainingState {
  if (!state.sidePanelOpen) throw Error('Önce kasanın yan kapağını aç.')
  if (!motherboardAlignment(pose).ready) throw Error('Anakartı yükselticilere ve arka bağlantı açıklığına hizala.')
  return installTrainingPart({ ...state, boardAligned: true }, 'board')
}

export function toggleCpuLever(state: TrainingState): TrainingState {
  if (!state.sidePanelOpen) throw Error('Önce kasanın yan kapağını aç.')
  if (!state.partsInstalled.board) throw Error('Önce anakartı yerleştir.')
  if (state.partsInstalled.cooler) throw Error('Soğutucu takılıyken soket mandalı değiştirilemez.')
  return { ...state, cpuLeverOpen: !state.cpuLeverOpen }
}

export function rotateCpu(state: TrainingState): TrainingState {
  if (state.partsInstalled.cpu) throw Error('İşlemci zaten sokete takılı.')
  const nextRot = ((state.cpuRotation + 90) % 360) as 0 | 90 | 180 | 270
  return { ...state, cpuRotation: nextRot }
}

export function toggleRamLatch(state: TrainingState, slot: RamTrainingSlot): TrainingState {
  if (!state.sidePanelOpen) throw Error('Önce kasanın yan kapağını aç.')
  if (!state.partsInstalled.board) throw Error('Önce anakartı yerleştir.')
  if (state.partsInstalled[slot]) {
    throw Error(`${slot === 'ram_a2' ? 'DIMM A2' : 'DIMM B2'} yuvasında RAM takılı; önce modülü çıkar.`)
  }
  return {
    ...state,
    ramLatchesOpen: {
      ...state.ramLatchesOpen,
      [slot]: !state.ramLatchesOpen[slot],
    },
  }
}

export function alignRamNotch(state: TrainingState): TrainingState {
  return { ...state, ramNotchAligned: true }
}

export function aimPaste(state: TrainingState, x: number, y: number): TrainingState {
  if (!state.sidePanelOpen) throw Error('Önce kasanın yan kapağını aç.')
  if (!state.partsInstalled.cpu) throw Error('Termal macun için önce işlemciyi tak.')
  if (state.cpuLeverOpen) throw Error('Önce işlemci soket mandalını kapat.')
  if (state.partsInstalled.cooler) throw Error('Soğutucu zaten takılı.')
  if (!Number.isFinite(x) || !Number.isFinite(y)) return state
  // Allow moving aim freely when paste is clean (amount < 0.05)
  if (state.pasteAmount >= 0.05) return state
  const cx = Math.max(-0.85, Math.min(0.85, Number(x.toFixed(3))))
  const cy = Math.max(-0.85, Math.min(0.85, Number(y.toFixed(3))))
  return { ...state, pasteX: cx, pasteY: cy }
}

export function stepPaste(state: TrainingState, delta: number): TrainingState {
  if (!state.sidePanelOpen) throw Error('Önce kasanın yan kapağını aç.')
  if (!state.partsInstalled.cpu) throw Error('Termal macun için önce işlemciyi tak.')
  if (state.cpuLeverOpen) throw Error('Önce işlemci soket mandalını kapat.')
  if (state.partsInstalled.cooler) throw Error('Soğutucu zaten takılı.')
  if (!Number.isFinite(delta)) throw Error('Geçersiz termal macun adımı.')
  const nextAmount = Math.max(0, Math.min(1.35, Number((state.pasteAmount + delta).toFixed(4))))
  const nextState: TrainingState = {
    ...state,
    pasteAmount: nextAmount,
    poweredOn: false,
    bootSuccess: false,
  }
  return {
    ...nextState,
    thermalPasteApplied: evaluatePaste(nextState).readyForCooler,
  }
}

export function cleanPaste(state: TrainingState): TrainingState {
  if (!state.sidePanelOpen) throw Error('Önce kasanın yan kapağını aç.')
  if (state.partsInstalled.cooler) throw Error('Soğutucu takılıyken macun temizlenemez.')
  return {
    ...state,
    pasteAmount: 0,
    thermalPasteApplied: false,
    poweredOn: false,
    bootSuccess: false,
  }
}

export function removePcieCover(state: TrainingState): TrainingState {
  if (!state.sidePanelOpen) throw Error('Önce kasanın yan kapağını aç.')
  return { ...state, pcieCoverRemoved: true }
}

export function togglePcieLatch(state: TrainingState): TrainingState {
  if (!state.sidePanelOpen) throw Error('Önce kasanın yan kapağını aç.')
  if (!state.partsInstalled.board) throw Error('Önce anakartı yerleştir.')
  if (state.partsInstalled.gpu) {
    throw Error('PCIe x16 yuvasında ekran kartı takılı; önce ekran kartını çıkar.')
  }
  return { ...state, pcieLatchOpen: !state.pcieLatchOpen }
}

export function flipPsuFan(state: TrainingState): TrainingState {
  if (state.partsInstalled.psu) throw Error('Güç kaynağı takılıyken fan yönü çevrilemez; önce çıkar.')
  return { ...state, psuFanDown: !state.psuFanDown }
}

export function inspectionAngle(state: TrainingState, part: InspectablePart): number {
  if (part === 'cpu') return state.cpuRotation
  return state.psuFanDown ? 180 : 0
}

// Keep the drag angle continuous across full turns. Only the settled orientation is saved.
export function snapInspectionAngle(part: InspectablePart, degrees: number) {
  const step = part === 'cpu' ? 90 : 180
  return Math.round(degrees / step) * step
}

export function confirmOrientation(state: TrainingState, part: InspectablePart, degrees: number): TrainingState {
  if (!Number.isFinite(degrees)) throw Error('Geçersiz parça açısı.')
  const angle = (snapInspectionAngle(part, degrees) % 360 + 360) % 360
  if (angle === inspectionAngle(state, part)) return state
  if (part === 'psu') return flipPsuFan(state)

  const turns = ((angle - state.cpuRotation + 360) % 360) / 90
  let next = state
  for (let i = 0; i < turns; i++) next = rotateCpu(next)
  return next
}

export function installTrainingPart(state: TrainingState, partId: TrainingPartId): TrainingState {
  if (!state.sidePanelOpen) throw Error('Önce kasanın yan kapağını aç.')
  if (state.partsInstalled[partId]) throw Error(`${getPartDef(partId).name} zaten takılı.`)

  let nextLatches = state.ramLatchesOpen
  let nextPcieLatch = state.pcieLatchOpen

  switch (partId) {
    case 'board':
      if (!state.boardAligned) {
        throw Error('Anakartı tut, delikleri ve arka bağlantıları hizalayıp yerine bırak.')
      }
      break
    case 'cpu':
      if (!state.partsInstalled.board) throw Error('Önce anakartı tak.')
      if (!state.cpuLeverOpen) throw Error('İşlemciyi oturtmak için önce soket mandalını aç.')
      if (state.cpuRotation !== 0) {
        throw Error('İşlemcinin altın yön üçgeni soket üçgeniyle eşleşmiyor! İşlemciyi 0° yönüne döndür.')
      }
      break
    case 'ram_a2':
    case 'ram_b2':
      if (!state.partsInstalled.board) throw Error('Önce anakartı tak.')
      if (!state.ramLatchesOpen[partId]) {
        throw Error(
          `Önce ${partId === 'ram_a2' ? 'DIMM A2' : 'DIMM B2'} yuvasının yan çentiklerini (mandallarını) aç.`
        )
      }
      if (!state.ramNotchAligned) throw Error('Bellek çentiği yuva çentiğiyle hizalı değil! Önce çentiği hizala.')
      // Auto-lock the DIMM retention latches with animation when RAM seats!
      nextLatches = { ...state.ramLatchesOpen, [partId]: false }
      break
    case 'cooler': {
      if (!state.partsInstalled.cpu) throw Error('Önce işlemciyi tak.')
      if (state.cpuLeverOpen) throw Error('Soğutucudan önce işlemci soket mandalını kapat.')
      const paste = evaluatePaste(state)
      if (paste.status === 'none') {
        throw Error('Soğutucudan önce şırıngayla işlemci üzerine termal macun uygula.')
      }
      if (paste.status === 'too_little') {
        throw Error('Termal macun çok az! Biraz daha sıkarak ideal bezelye boyutuna (%45–%85) ulaştır.')
      }
      if (paste.status === 'too_much') {
        throw Error('Termal macun fazla sürülmüş (taşma riski)! Önce temizle, ardından tam ortaya ideal miktarda sür.')
      }
      if (paste.status === 'off_center') {
        throw Error('Termal macun işlemcinin tam ortasına sürülmemiş! Temizleyip tam ortaya uygula.')
      }
      break
    }
    case 'ssd':
    case 'hdd':
      break
    case 'gpu':
      if (!state.partsInstalled.board) throw Error('Önce anakartı tak.')
      if (!state.pcieCoverRemoved) throw Error('Önce kasa sol arka PCIe yuvası kapağını çıkar.')
      if (!state.pcieLatchOpen) {
        throw Error('Önce anakarttaki PCIe x16 yuvasının sağ ucundaki kilitleme çentiğini (mandalını) aç.')
      }
      nextPcieLatch = false
      break
    case 'psu':
      if (!state.psuFanDown) {
        throw Error('PSU fanı yukarı bakıyor! Kılavuza göre PSU fanı aşağı (alt hava girişine) bakmalıdır.')
      }
      break
  }

  return {
    ...state,
    ramLatchesOpen: nextLatches,
    pcieLatchOpen: nextPcieLatch,
    partsInstalled: { ...state.partsInstalled, [partId]: true },
    poweredOn: false,
    bootSuccess: false,
  }
}

export function removeTrainingPart(state: TrainingState, partId: TrainingPartId): TrainingState {
  if (!state.sidePanelOpen) throw Error('Parçayı çıkarmak için önce kasanın yan kapağını aç.')
  if (!state.partsInstalled[partId]) throw Error('Bu parça zaten takılı değil.')

  if (partId === 'board') {
    if (state.partsInstalled.cpu || state.partsInstalled.ram_a2 || state.partsInstalled.ram_b2 || state.partsInstalled.gpu) {
      throw Error('Anakartı çıkarmadan önce üzerindeki işlemci, bellek ve ekran kartını sök.')
    }
  }
  if (partId === 'cpu' && state.partsInstalled.cooler) {
    throw Error('İşlemciyi çıkarmadan önce soğutucuyu sök.')
  }
  if (partId === 'cpu' && !state.cpuLeverOpen) {
    throw Error('İşlemciyi çıkarmadan önce soket mandalını aç.')
  }

  const activeScrew = getScrewsForPart(partId).find((s) => state.screws[s.id].placed)
  if (activeScrew) {
    throw Error(`Önce ilgili vidaların tamamını tornavidayla sök (${activeScrew.label} hâlâ delikte).`)
  }

  const connectedCable = CABLES.find((c) => {
    if (!state.cables[c.id].connected) return false
    const hdr = getHeaderDef(c.targetHeaderId)
    if (partId === 'psu' && isPsuCable(c.id)) return true
    return c.requiresPart === partId || hdr.requiresPart === partId
  })
  if (connectedCable) {
    throw Error(`Önce bu parçaya bağlı kabloyu çıkar (${connectedCable.label}).`)
  }

  const nextLatches =
    partId === 'ram_a2' || partId === 'ram_b2'
      ? { ...state.ramLatchesOpen, [partId]: true }
      : state.ramLatchesOpen
  const nextPcieLatch = partId === 'gpu' ? true : partId === 'board' ? false : state.pcieLatchOpen

  return {
    ...state,
    ramLatchesOpen: nextLatches,
    pcieLatchOpen: nextPcieLatch,
    boardAligned: partId === 'board' ? false : state.boardAligned,
    partsInstalled: { ...state.partsInstalled, [partId]: false },
    pasteAmount: partId === 'cpu' ? 0 : state.pasteAmount,
    thermalPasteApplied: partId === 'cpu' ? false : state.thermalPasteApplied,
    poweredOn: false,
    bootSuccess: false,
  }
}

function requireScrewMount(state: TrainingState, screwId: ScrewId) {
  const def = getScrewDef(screwId)
  if (def.part !== 'psu' && !state.sidePanelOpen) {
    throw Error('İç vidaları takmak için önce kasanın yan kapağını aç.')
  }
  if (!state.partsInstalled[def.part]) {
    throw Error(`Bu vidayı takmak için önce ${getPartDef(def.part).name} parçasını yerleştir.`)
  }
  return def
}

export function placeScrew(state: TrainingState, screwId: ScrewId): TrainingState {
  const def = requireScrewMount(state, screwId)
  if (state.screws[screwId].placed) {
    throw Error(`${def.label} zaten deliğe yerleştirilmiş.`)
  }
  if (def.part === 'cooler') {
    const nextExpected = nextCoolerScrew(state)
    if (nextExpected && nextExpected !== screwId) {
      const expDef = getScrewDef(nextExpected)
      throw Error(`Soğutucu vidalarını kılavuzdaki çapraz sırayla takıp sıkmalısın. Sıradaki: ${expDef.label}.`)
    }
  }

  return writeScrew(state, screwId, { placed: true, progress: 0.08 })
}

function writeScrew(state: TrainingState, screwId: ScrewId, screw: ScrewStatus): TrainingState {
  return {
    ...state,
    screws: {
      ...state.screws,
      [screwId]: screw,
    },
    poweredOn: false,
    bootSuccess: false,
  }
}

export function replaceStrippedScrew(state: TrainingState, screwId: ScrewId): TrainingState {
  requireScrewMount(state, screwId)
  if (!isScrewStripped(state.screws[screwId])) throw Error('Bu vida yalama olmadı.')
  return writeScrew(state, screwId, { placed: true, progress: 0.08 })
}

export function stepScrew(state: TrainingState, screwId: ScrewId, delta: number): TrainingState {
  const cur = state.screws[screwId]
  const def = getScrewDef(screwId)
  if (!Number.isFinite(delta)) {
    throw Error('Geçersiz vida sıkma değeri.')
  }
  if (def.part !== 'psu' && !state.sidePanelOpen) {
    throw Error('İç vidalara erişmek için önce kasanın yan kapağını aç.')
  }
  if (!cur.placed) {
    throw Error(`${def.label} delikte değil. Önce vidayı deliğe yerleştir.`)
  }
  if (isScrewStripped(cur)) throw Error('Vida yalama oldu. «Vidayı Değiştir» ile yeniden dene.')
  if (delta === 0) return state

  // The first contact always seats the screw and gives the player time to release.
  // Continued tightening against the seated head spends this screw's remaining tolerance.
  if (delta > 0 && cur.progress >= 1) {
    const overTighten = Math.min(SCREW_STRIP_LIMIT, Number(((cur.overTighten ?? 0) + delta).toFixed(4)))
    return writeScrew(state, screwId, { ...cur, overTighten })
  }

  if (delta > 0 && def.part === 'cooler') {
    const nextExpected = nextCoolerScrew(state)
    if (nextExpected && nextExpected !== screwId) {
      const expDef = getScrewDef(nextExpected)
      throw Error(`Çapraz sıkma sırasını izle! Önce ${expDef.label} vidasını %100 sık.`)
    }
  }

  const progress = Number(Math.max(0, Math.min(1, cur.progress + delta)).toFixed(4))
  return writeScrew(state, screwId, { placed: progress > 0, progress })
}

export function toggleCablePolarity(state: TrainingState, cableId: CableId): TrainingState {
  if (state.cables[cableId].connected) {
    throw Error('Polariteyi değiştirmek için önce takılı kabloyu çıkar.')
  }
  return {
    ...state,
    cablePolarity: {
      ...state.cablePolarity,
      [cableId]: state.cablePolarity[cableId] === 'normal' ? 'reversed' : 'normal',
    },
  }
}

export function hasReversedPolarity(cable: CableDef, polarity: TrainingState['cablePolarity']): boolean {
  return cable.requiresPolarity && polarity[cable.id] === 'reversed'
}

export function connectCable(state: TrainingState, cableId: CableId, headerId: HeaderId, reversed = false): TrainingState {
  const cable = getCableDef(cableId)
  const target = getHeaderDef(headerId)
  const expectedHeader = getHeaderDef(cable.targetHeaderId)

  if (!state.sidePanelOpen) throw Error('Önce kasanın yan kapağını aç.')
  if (state.cables[cableId].connected) throw Error(`${cable.label} zaten bağlı.`)

  if (cable.requiresPart && !state.partsInstalled[cable.requiresPart]) {
    throw Error(`${cable.label} bağlanamıyor: önce ${getPartDef(cable.requiresPart).name} parçasını tak.`)
  }
  if (isPsuCable(cableId) && !state.partsInstalled.psu) {
    throw Error(`${cable.label} güç kaynağına bağlıdır; önce FSP Hydro K 600W PSU’yu tak.`)
  }
  if (target.requiresPart && !state.partsInstalled[target.requiresPart]) {
    throw Error(`${target.label} başlığı henüz takılı değil.`)
  }

  if (cable.targetHeaderId !== headerId) {
    throw Error(
      `Yanlış başlık! "${cable.label}" kablosu "${target.label}" yuvasına uymaz. Doğru bağlantı: ${expectedHeader.label} (${expectedHeader.location}).`
    )
  }

  if (hasReversedPolarity(cable, state.cablePolarity)) {
    throw Error(
      `Ters polarite! "${cable.label}" kablosunda + ucu sol pine, − ucu sağ pine gelmelidir. Kablonun polaritesini düzeltip (${expectedHeader.label}) tekrar tak.`
    )
  }
  if (isCaseCable(cableId) && reversed) {
    throw Error(`Ters fiş yönü! "${cable.shortLabel}" fişinin kapalı deliği eksik pine gelmeli. Fişi tutarken R ile çevirip tekrar dene.`)
  }

  return {
    ...state,
    cables: {
      ...state.cables,
      [cableId]: { connected: true },
    },
    poweredOn: false,
    bootSuccess: false,
  }
}

export function disconnectCable(state: TrainingState, cableId: CableId): TrainingState {
  if (!state.sidePanelOpen) throw Error('Kabloyu çıkarmak için önce kasanın yan kapağını aç.')
  if (!state.cables[cableId].connected) throw Error('Bu kablo zaten çıkarılmış.')
  return {
    ...state,
    cables: {
      ...state.cables,
      [cableId]: { connected: false },
    },
    poweredOn: false,
    bootSuccess: false,
  }
}

export function diagnoseTraining(state: TrainingState): DiagnosticIssue[] {
  const issues: DiagnosticIssue[] = []
  const pageCam = (idx: number) => MANUAL_PAGES[idx].camera

  // NOTE: Closing the glass side panel after completing assembly does NOT prevent booting!
  for (const part of TRAINING_PARTS) {
    if (!state.partsInstalled[part.id]) {
      const pageMap: Record<TrainingPartId, number> = {
        board: 1,
        cpu: 2,
        ram_a2: 3,
        ram_b2: 3,
        cooler: 4,
        ssd: 5,
        hdd: 5,
        gpu: 7,
        psu: 8,
      }
      issues.push({
        id: `part_${part.id}`,
        category: 'parça',
        title: `${part.name} takılmadı`,
        location: 'Parça masasından alıp kasa içine yerleştir',
        camera: pageCam(pageMap[part.id]),
      })
    }
  }

  if (state.partsInstalled.cpu && state.cpuLeverOpen) {
    issues.push({
      id: 'cpu_lever',
      category: 'ayar',
      title: 'İşlemci soket mandalı açık bırakılmış',
      location: 'Anakart AM4 soket sağ kenarı',
      camera: pageCam(2),
    })
  }

  const paste = evaluatePaste(state)
  if (state.partsInstalled.cpu && !paste.readyForCooler) {
    issues.push({
      id: 'paste',
      category: 'ayar',
      title: `Termal macun uygun değil (${paste.label})`,
      location: 'İşlemci yüzeyi tam ortası (%45–%85 bezelye boyutu)',
      camera: pageCam(4),
    })
  }

  for (const s of SCREWS) {
    const st = state.screws[s.id]
    const camIdx =
      s.part === 'board'
        ? 1
        : s.part === 'cooler'
        ? 4
        : s.part === 'ssd' || s.part === 'hdd'
        ? 5
        : s.part === 'gpu'
        ? 7
        : 8
    if (!st.placed) {
      issues.push({
        id: `screw_${s.id}`,
        category: 'vida',
        title: `${s.label} eksik`,
        location: s.location,
        camera: pageCam(camIdx),
      })
    } else if (isScrewStripped(st)) {
      issues.push({
        id: `screw_${s.id}`,
        category: 'vida',
        title: `${s.label} yalama oldu · Vidayı değiştir`,
        location: s.location,
        camera: pageCam(camIdx),
      })
    } else if (!isScrewSecured(st)) {
      issues.push({
        id: `screw_${s.id}`,
        category: 'vida',
        title: `${s.label} tam sıkılmamış (%${Math.round(st.progress * 100)})`,
        location: s.location,
        camera: pageCam(camIdx),
      })
    }
  }

  for (const c of CABLES) {
    const connected = state.cables[c.id].connected
    const reversed = hasReversedPolarity(c, state.cablePolarity)
    if (!connected || reversed) {
      const hdr = getHeaderDef(c.targetHeaderId)
      const camIdx =
        c.category === 'front' ? 6 : c.category === 'case' ? 9 : c.category === 'power' ? 10 : 11
      issues.push({
        id: `cable_${c.id}`,
        category: 'kablo',
        title: connected ? `${c.shortLabel} ters polariteyle bağlı` : `${c.label} bağlanmadı`,
        location: `${hdr.label} — ${hdr.location}`,
        camera: pageCam(camIdx),
      })
    }
  }

  return issues
}

export type TrainingPowerStage = 'no_power' | 'power_no_post' | 'post_bios'

export function diagnosePowerStage(state: TrainingState): {
  stage: TrainingPowerStage
  summary: string
} {
  const issues = diagnoseTraining(state)
  if (issues.length === 0) {
    return {
      stage: 'post_bios',
      summary: 'Elektrik gücü ve tüm donanım/vida/kablo kontrolleri geçti → POST başarılı, UEFI BIOS açıldı.',
    }
  }
  const hasPowerRail =
    state.partsInstalled.psu &&
    state.partsInstalled.board &&
    state.cables.atx_24.connected &&
    state.cables.power_sw.connected

  if (!hasPowerRail) {
    return {
      stage: 'no_power',
      summary:
        'Elektrik tetiklemesi ulaşmadı: PSU, anakart, 24-Pin ATX güç kablosu ve ön panel POWER SW bağlı olmadan güç düğmesi tepki vermez.',
    }
  }
  return {
    stage: 'power_no_post',
    summary:
      'Elektrik hattı (PSU + 24-Pin ATX + POWER SW) bağlı ancak eksik donanım, vida, macun veya güç/veri kablosu nedeniyle POST başarısız oldu.',
  }
}

export function pressPowerButton(state: TrainingState): {
  next: TrainingState
  issues: DiagnosticIssue[]
  stage: TrainingPowerStage
  stageSummary: string
} {
  const issues = diagnoseTraining(state)
  const { stage, summary } = diagnosePowerStage(state)
  if (issues.length > 0) {
    return {
      next: { ...state, poweredOn: false, bootSuccess: false },
      issues,
      stage,
      stageSummary: summary,
    }
  }
  return {
    next: { ...state, poweredOn: true, bootSuccess: true },
    issues: [],
    stage,
    stageSummary: summary,
  }
}

export function manualPageChecks(state: TrainingState, pageIndex: number): Array<{ label: string; done: boolean }> {
  const doneScrews = (part: TrainingPartId) => isPartSecured(state, part)

  switch (pageIndex) {
    case 0:
      return [{ label: 'Kasa yan cam kapağını aç', done: state.sidePanelOpen || state.partsInstalled.board }]
    case 1:
      return [
        { label: 'Anakartı tut, delikleri ve arka bağlantıları hizalayıp yerine bırak', done: state.partsInstalled.board },
        { label: '6 anakart vidasını tornavidayla tamamen sık', done: doneScrews('board') },
      ]
    case 2:
      return [
        { label: 'Soket mandalını yukarı kaldır', done: state.cpuLeverOpen || state.partsInstalled.cpu },
        { label: 'İşlemci altın üçgenini 0° yönüne hizala', done: state.cpuRotation === 0 },
        { label: 'Ryzen 5 5600 işlemciyi oturt ve mandalı kapat', done: state.partsInstalled.cpu && !state.cpuLeverOpen },
      ]
    case 3:
      return [
        {
          label: 'DIMM A2 ve B2 çentiklerini (mandallarını) aç',
          done:
            (state.ramLatchesOpen.ram_a2 || state.partsInstalled.ram_a2) &&
            (state.ramLatchesOpen.ram_b2 || state.partsInstalled.ram_b2),
        },
        { label: 'RAM çentiğini yuva anahtarıyla hizala', done: state.ramNotchAligned },
        { label: '1. RAM modülünü DIMM A2 ★ yuvasına tak', done: state.partsInstalled.ram_a2 },
        { label: '2. RAM modülünü DIMM B2 ★ yuvasına tak', done: state.partsInstalled.ram_b2 },
      ]
    case 4:
      return [
        { label: 'Tam ortaya ideal miktarda (%45–%85) termal macun sür', done: evaluatePaste(state).readyForCooler },
        { label: '4 vidalı soğutucuyu işlemci üzerine yerleştir', done: state.partsInstalled.cooler },
        { label: 'Vidaları 1 → 2 → 3 → 4 çapraz sırayla sık', done: doneScrews('cooler') },
      ]
    case 5:
      return [
        { label: '2.5" SATA SSD’yi tak ve 4 vidasını sık', done: state.partsInstalled.ssd && doneScrews('ssd') },
        { label: '3.5" HDD’yi kızağa tak ve 4 vidasını sık', done: state.partsInstalled.hdd && doneScrews('hdd') },
      ]
    case 7:
      return [
        { label: 'Kasa arka PCIe yuvası kapağını sök', done: state.pcieCoverRemoved },
        { label: 'Anakarttaki PCIe x16 kilitleme çentiğini aç', done: state.pcieLatchOpen || state.partsInstalled.gpu },
        { label: 'Ekran kartını PCIe x16 yuvasına oturt (çentik kilitlenir)', done: state.partsInstalled.gpu },
        { label: 'Arka braketin iki vidasını sık', done: doneScrews('gpu') },
      ]
    case 8:
      return [
        { label: 'PSU fanını aşağı (alt ızgaraya) çevir', done: state.psuFanDown },
        { label: '600W PSU’yu alt bölmeye yerleştir', done: state.partsInstalled.psu },
        { label: 'Kasa arkasındaki 4 PSU vidasını sık', done: doneScrews('psu') },
      ]
    case 6:
      return [
        { label: 'POWER SW kablosunu JFP1 Pin 6-8’e bağla', done: state.cables.power_sw.connected },
        { label: 'RESET SW kablosunu JFP1 Pin 5-7’ye bağla', done: state.cables.reset_sw.connected },
        { label: 'HDD LED (+ / −) kablosunu JFP1 Pin 1-3’e bağla', done: state.cables.hdd_led.connected },
        { label: 'POWER LED (+ / −) kablosunu JFP1 Pin 2-4’e bağla', done: state.cables.power_led.connected },
      ]
    case 9:
      return [
        { label: 'Ön USB 3.0 kablosunu JUSB3 başlığına tak', done: state.cables.usb3.connected },
        { label: 'Ön USB 2.0 kablosunu JUSB1 başlığına tak', done: state.cables.usb2.connected },
        { label: 'Ön ses kablosunu HD_AUDIO başlığına tak', done: state.cables.hd_audio.connected },
      ]
    case 10:
      return [
        { label: '24-Pin ATX kablosunu ATX_PWR1’e bağla', done: state.cables.atx_24.connected },
        { label: '8-Pin CPU/EPS kablosunu sol üst CPU_PWR1’e bağla', done: state.cables.cpu_eps.connected },
        { label: '8-Pin PCIe kablosunu ekran kartına bağla', done: state.cables.gpu_pcie.connected },
      ]
    case 11:
      return [
        {
          label: 'SSD SATA veri + güç kablolarını bağla',
          done: state.cables.ssd_sata_data.connected && state.cables.ssd_sata_pwr.connected,
        },
        {
          label: 'HDD SATA veri + güç kablolarını bağla',
          done: state.cables.hdd_sata_data.connected && state.cables.hdd_sata_pwr.connected,
        },
        {
          label: 'CPU_FAN1 ve SYS_FAN1 fan kablolarını bağla',
          done: state.cables.cpu_fan.connected && state.cables.sys_fan.connected,
        },
        { label: 'Güç düğmesine basıp ilk açılışı tamamla', done: state.bootSuccess },
      ]
    default:
      return []
  }
}

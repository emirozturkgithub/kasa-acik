import { CABLES, SCREWS, TRAINING_PARTS, getHeaderDef } from './trainingData'
import { createInitialTrainingState, diagnoseTraining, evaluatePaste, type TrainingState } from './trainingEngine'

const TRAINING_KEY = 'kasa-acik.training.v1'

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

export function loadTraining(storage: Pick<Storage, 'getItem'> = localStorage): TrainingState {
  try {
    const raw = storage.getItem(TRAINING_KEY)
    if (!raw) return createInitialTrainingState()
    const parsed = JSON.parse(raw)
    if (!isPlainObject(parsed) || parsed.version !== 1) return createInitialTrainingState()
    const base = createInitialTrainingState()

    const partsInstalled = { ...base.partsInstalled }
    if (isPlainObject(parsed.partsInstalled)) {
      for (const p of TRAINING_PARTS) {
        if (typeof parsed.partsInstalled[p.id] === 'boolean') {
          partsInstalled[p.id] = parsed.partsInstalled[p.id] as boolean
        }
      }
    }

    const screws = { ...base.screws }
    if (isPlainObject(parsed.screws)) {
      for (const s of SCREWS) {
        const entry = parsed.screws[s.id]
        if (
          isPlainObject(entry) &&
          typeof entry.placed === 'boolean' &&
          typeof entry.progress === 'number' &&
          Number.isFinite(entry.progress)
        ) {
          screws[s.id] = {
            placed: entry.placed,
            progress: entry.placed ? Math.max(0, Math.min(1, entry.progress)) : 0,
          }
        }
      }
    }

    const cables = { ...base.cables }
    if (isPlainObject(parsed.cables)) {
      for (const c of CABLES) {
        const entry = parsed.cables[c.id]
        if (isPlainObject(entry) && typeof entry.connected === 'boolean') {
          cables[c.id] = { connected: entry.connected }
        }
      }
    }

    const cablePolarity = { ...base.cablePolarity }
    if (isPlainObject(parsed.cablePolarity)) {
      for (const c of CABLES) {
        const entry = parsed.cablePolarity[c.id]
        if (entry === 'normal' || entry === 'reversed') {
          cablePolarity[c.id] = entry
        }
      }
    }

    const ramLatchesOpen = { ...base.ramLatchesOpen }
    if (isPlainObject(parsed.ramLatchesOpen)) {
      if (typeof parsed.ramLatchesOpen.ram_a2 === 'boolean') ramLatchesOpen.ram_a2 = parsed.ramLatchesOpen.ram_a2
      if (typeof parsed.ramLatchesOpen.ram_b2 === 'boolean') ramLatchesOpen.ram_b2 = parsed.ramLatchesOpen.ram_b2
    }

    const pasteAmount =
      typeof parsed.pasteAmount === 'number' && Number.isFinite(parsed.pasteAmount)
        ? Math.max(0, Math.min(1.35, parsed.pasteAmount))
        : parsed.thermalPasteApplied === true
        ? 0.65
        : base.pasteAmount

    const pasteX =
      typeof parsed.pasteX === 'number' && Number.isFinite(parsed.pasteX)
        ? Math.max(-0.85, Math.min(0.85, parsed.pasteX))
        : parsed.thermalPasteApplied === true
        ? 0
        : base.pasteX

    const pasteY =
      typeof parsed.pasteY === 'number' && Number.isFinite(parsed.pasteY)
        ? Math.max(-0.85, Math.min(0.85, parsed.pasteY))
        : parsed.thermalPasteApplied === true
        ? 0
        : base.pasteY

    // Enforce physical assembly invariants when partsInstalled map is present so tampered saves
    // never produce floating parts, orphaned screws/cables, or impossible boots.
    const hasPartsMap = isPlainObject(parsed.partsInstalled)
    if (hasPartsMap) {
      if (!partsInstalled.board) {
        partsInstalled.cpu = false
        partsInstalled.ram_a2 = false
        partsInstalled.ram_b2 = false
        partsInstalled.gpu = false
      }
      if (!partsInstalled.cpu) {
        partsInstalled.cooler = false
      }
      for (const s of SCREWS) {
        if (!partsInstalled[s.part]) {
          screws[s.id] = { placed: false, progress: 0 }
        }
      }
      for (const c of CABLES) {
        const hdr = getHeaderDef(c.targetHeaderId)
        const needsPsu = c.category === 'power' || c.id === 'ssd_sata_pwr' || c.id === 'hdd_sata_pwr'
        if (
          (c.requiresPart && !partsInstalled[c.requiresPart]) ||
          (hdr.requiresPart && !partsInstalled[hdr.requiresPart]) ||
          (needsPsu && !partsInstalled.psu)
        ) {
          cables[c.id] = { connected: false }
        }
      }
    }

    const next: TrainingState = {
      ...base,
      sidePanelOpen: typeof parsed.sidePanelOpen === 'boolean' ? parsed.sidePanelOpen : base.sidePanelOpen,
      boardAligned: partsInstalled.board ? true : typeof parsed.boardAligned === 'boolean' ? parsed.boardAligned : base.boardAligned,
      cpuLeverOpen: typeof parsed.cpuLeverOpen === 'boolean' ? parsed.cpuLeverOpen : base.cpuLeverOpen,
      cpuRotation: partsInstalled.cpu
        ? 0
        : parsed.cpuRotation === 0 || parsed.cpuRotation === 90 || parsed.cpuRotation === 180 || parsed.cpuRotation === 270
        ? parsed.cpuRotation
        : base.cpuRotation,
      ramLatchesOpen: {
        ram_a2: partsInstalled.ram_a2 ? false : ramLatchesOpen.ram_a2,
        ram_b2: partsInstalled.ram_b2 ? false : ramLatchesOpen.ram_b2,
      },
      ramNotchAligned:
        partsInstalled.ram_a2 || partsInstalled.ram_b2
          ? true
          : typeof parsed.ramNotchAligned === 'boolean'
          ? parsed.ramNotchAligned
          : base.ramNotchAligned,
      pasteAmount: partsInstalled.cpu ? pasteAmount : 0,
      pasteX,
      pasteY,
      thermalPasteApplied: false,
      pcieCoverRemoved: partsInstalled.gpu
        ? true
        : typeof parsed.pcieCoverRemoved === 'boolean'
        ? parsed.pcieCoverRemoved
        : base.pcieCoverRemoved,
      pcieLatchOpen:
        !partsInstalled.board || partsInstalled.gpu
          ? false
          : typeof parsed.pcieLatchOpen === 'boolean'
          ? parsed.pcieLatchOpen
          : base.pcieLatchOpen,
      psuFanDown: partsInstalled.psu
        ? true
        : typeof parsed.psuFanDown === 'boolean'
        ? parsed.psuFanDown
        : base.psuFanDown,
      manualPage:
        typeof parsed.manualPage === 'number' && Number.isInteger(parsed.manualPage)
          ? Math.max(0, Math.min(11, parsed.manualPage))
          : base.manualPage,
      poweredOn: typeof parsed.poweredOn === 'boolean' ? parsed.poweredOn : base.poweredOn,
      bootSuccess: typeof parsed.bootSuccess === 'boolean' ? parsed.bootSuccess : base.bootSuccess,
      partsInstalled,
      screws,
      cables,
      cablePolarity,
    }
    next.thermalPasteApplied = evaluatePaste(next).readyForCooler
    if (diagnoseTraining(next).length > 0) {
      next.poweredOn = false
      next.bootSuccess = false
    }
    return next
  } catch {
    return createInitialTrainingState()
  }
}

export function saveTraining(state: TrainingState, storage: Pick<Storage, 'setItem'> = localStorage) {
  try {
    storage.setItem(TRAINING_KEY, JSON.stringify(state))
  } catch {
    // Ignore quota errors
  }
}

export function resetTraining(storage: Pick<Storage, 'setItem'> = localStorage): TrainingState {
  const fresh = createInitialTrainingState()
  saveTraining(fresh, storage)
  return fresh
}

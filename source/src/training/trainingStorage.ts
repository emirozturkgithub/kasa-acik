import { CABLES, SCREWS, TRAINING_PARTS, getHeaderDef, isPsuCable } from './trainingData'
import { createInitialTrainingState, diagnoseTraining, evaluatePaste, hasReversedPolarity, isScrewSecured, type TrainingState } from './trainingEngine'

const TRAINING_KEY = 'kasa-acik.training.v1'

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

export function loadTraining(storage?: Pick<Storage, 'getItem'>): TrainingState {
  return loadTrainingSave(storage).state
}

function parseTrainingRecord(raw: string | null): Record<string, unknown> | null {
  if (raw === null) return null
  const parsed: unknown = JSON.parse(raw)
  if (!isPlainObject(parsed) || parsed.version !== 1) {
    throw new Error('Invalid or unsupported training save')
  }
  return parsed
}

export function loadTrainingSave(storage?: Pick<Storage, 'getItem'>): {
  state: TrainingState
  status: 'ready' | 'unreadable' | 'unavailable'
} {
  let raw: string | null
  try {
    raw = (storage ?? localStorage).getItem(TRAINING_KEY)
  } catch {
    return { state: createInitialTrainingState(), status: 'unavailable' }
  }
  try {
    const parsed = parseTrainingRecord(raw)
    const base = createInitialTrainingState()
    if (!parsed) return { state: base, status: 'ready' }

    const partsInstalled = { ...base.partsInstalled }
    if (isPlainObject(parsed.partsInstalled)) {
      for (const p of TRAINING_PARTS) {
        if (typeof parsed.partsInstalled[p.id] === 'boolean') {
          partsInstalled[p.id] = parsed.partsInstalled[p.id] as boolean
        }
      }
    }

    const screws = { ...base.screws }
    const savedScrews = parsed.screws
    if (isPlainObject(savedScrews)) {
      for (const s of SCREWS) {
        const entry = savedScrews[s.id]
        if (
          isPlainObject(entry) &&
          typeof entry.placed === 'boolean' &&
          typeof entry.progress === 'number' &&
          Number.isFinite(entry.progress)
        ) {
          const progress = entry.placed ? Math.max(0, Math.min(1, entry.progress)) : 0
          const overTighten = entry.overTighten
          screws[s.id] = { placed: entry.placed, progress }
          if (progress === 1 && typeof overTighten === 'number' && Number.isFinite(overTighten) && overTighten > 0) {
            screws[s.id].overTighten = Math.min(1, overTighten)
          }
        }
      }
      // Completed mounts from before the added screw points keep their credit.
      if (!['ssd_3', 'ssd_4', 'gpu_2'].some((id) => id in savedScrews)) {
        if (partsInstalled.ssd && isScrewSecured(screws.ssd_1) && isScrewSecured(screws.ssd_2)) {
          screws.ssd_3 = { placed: true, progress: 1 }
          screws.ssd_4 = { placed: true, progress: 1 }
        }
        if (partsInstalled.gpu && isScrewSecured(screws.gpu_1)) {
          screws.gpu_2 = { placed: true, progress: 1 }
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
          if (hasReversedPolarity(c, cablePolarity)) cables[c.id] = { connected: false }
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
        if (
          (c.requiresPart && !partsInstalled[c.requiresPart]) ||
          (hdr.requiresPart && !partsInstalled[hdr.requiresPart]) ||
          (isPsuCable(c.id) && !partsInstalled.psu)
        ) {
          cables[c.id] = { connected: false }
        }
      }
    }

    const next: TrainingState = {
      ...base,
      sidePanelOpen: typeof parsed.sidePanelOpen === 'boolean' ? parsed.sidePanelOpen : base.sidePanelOpen,
      boardAligned: partsInstalled.board,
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
    return { state: next, status: 'ready' }
  } catch {
    return { state: createInitialTrainingState(), status: 'unreadable' }
  }
}

export function saveTraining(state: TrainingState, storage?: Pick<Storage, 'getItem' | 'setItem'>): boolean {
  try {
    const store = storage ?? localStorage
    parseTrainingRecord(store.getItem(TRAINING_KEY))
    store.setItem(TRAINING_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

export function resetTraining(storage?: Pick<Storage, 'setItem'>): TrainingState | null {
  const fresh = createInitialTrainingState()
  try {
    (storage ?? localStorage).setItem(TRAINING_KEY, JSON.stringify(fresh))
    return fresh
  } catch {
    return null
  }
}

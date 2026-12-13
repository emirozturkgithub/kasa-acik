import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import benchPhoto from '../assets/training/bench.webp'
import boardPhoto from '../assets/training/board.webp'
import coolerPhoto from '../assets/training/cooler.webp'
import cpuPhoto from '../assets/training/cpu.webp'
import gpuPhoto from '../assets/training/gpu.webp'
import hddPhoto from '../assets/training/hdd.webp'
import psuPhoto from '../assets/training/psu.webp'
import ramPhoto from '../assets/training/ram.webp'
import ssdPhoto from '../assets/training/ssd.webp'
import { Icon } from '../components/Icons'
import { Modal } from '../components/Modal'
import { playSound } from '../sound'
import { type Settings, type ThemeId } from '../storage'
import { BiosOverlay } from './BiosOverlay'
import { PartInspection } from './PartInspection'
import { TrainingManual } from './TrainingManual'
import { TrainingScene, type TrainingClickEvent, type TrainingDragItem, type TrainingLatchId } from './TrainingScene'
import {
  BOARD_CAMERA,
  BOARD_PICKUP_CAMERA,
  CABLES,
  CASE_IO_VIEW,
  HEADERS,
  JFP1_CAMERA,
  MANUAL_PAGES,
  PSU_CABLE_VIEW,
  SCREWS,
  TRAINING_PARTS,
  getCableDef,
  getHeaderDef,
  getPartDef,
  getScrewDef,
  isPsuCable,
  isCaseCable,
  type CableId,
  type CameraPreset,
  type ScrewId,
  type TrainingPartId,
} from './trainingData'
import { BOARD_TARGET, type MotherboardPose } from './boardMount'
import {
  aimPaste,
  alignRamNotch,
  cleanPaste,
  confirmOrientation,
  connectCable,
  diagnosePowerStage,
  disconnectCable,
  evaluatePaste,
  flipPsuFan,
  getScrewsForPart,
  inspectionAngle,
  installTrainingPart,
  isPartSecured,
  isScrewSecured,
  isScrewStripped,
  manualPageChecks,
  nextCoolerScrew,
  placeScrew,
  pressPowerButton,
  removePcieCover,
  removeTrainingPart,
  replaceStrippedScrew,
  rotateCpu,
  seatMotherboard,
  stepPaste,
  stepScrew,
  toggleCablePolarity,
  toggleCpuLever,
  togglePcieLatch,
  toggleRamLatch,
  toggleSidePanel,
  type DiagnosticIssue,
  type InspectablePart,
  type TrainingState,
} from './trainingEngine'
import { loadTrainingSave, resetTraining, saveTraining } from './trainingStorage'
import { createSaveSession, SAVE_CONFLICT, SaveConflictError, type SaveSession } from '../saveSession'
import './trainingWorkshop.css'

type DrawerTab = 'parts' | 'screws' | 'cables'
type TrainingAppearance = 'workshop' | 'classic'

const APPEARANCE_KEY = 'kasa-acik.training.appearance'
const SCREW_SEATED_NOTICE = 'Vida oturdu, sıkmayı bırak.'
const partPhotos: Record<TrainingPartId, string> = {
  board: boardPhoto,
  cpu: cpuPhoto,
  ram_a2: ramPhoto,
  ram_b2: ramPhoto,
  cooler: coolerPhoto,
  ssd: ssdPhoto,
  hdd: hddPhoto,
  gpu: gpuPhoto,
  psu: psuPhoto,
}

function loadAppearance(): TrainingAppearance {
  try {
    return localStorage.getItem(APPEARANCE_KEY) === 'classic' ? 'classic' : 'workshop'
  } catch {
    return 'workshop'
  }
}

const CAMERA_GENERAL: CameraPreset = { pos: [1.6, 1.4, 7.6], target: [1.1, -0.35, 0] }
const CAMERA_INTERIOR: CameraPreset = { pos: [-0.2, 0.45, 3.3], target: [-0.25, 0.3, -0.25] }
const CAMERA_PSU_REAR: CameraPreset = { pos: [-3.4, -0.95, 1.3], target: [-1.1, -1.16, 0] }

export function TrainingView({
  settings,
  onBackMenu,
  onToggleSound,
  onOpenSettings,
  notify,
  saveSession,
}: {
  settings: Settings
  onBackMenu: () => void
  onToggleSound?: () => void
  onOpenSettings?: () => void
  notify: (msg: string, bad?: boolean) => void
  saveSession?: SaveSession
  theme?: ThemeId
  onChangeTheme?: (t: ThemeId) => void
}) {
  const [saves] = useState(() => saveSession ?? createSaveSession())
  const [initialSave] = useState(() => loadTrainingSave(saves.reader))
  const [state, setState] = useState(initialSave.state)
  const [saveStatus, setSaveStatus] = useState(initialSave.status)
  const [appearance, setAppearance] = useState(loadAppearance)
  const workshop = appearance === 'workshop'
  const liveState = useRef(state)
  liveState.current = state

  const [tab, setTab] = useState<DrawerTab>('parts')
  const [bookletPage, setBookletPage] = useState<number | null>(0)
  const assemblyRef = useRef<HTMLDivElement>(null)
  const bookletTrigger = useRef<HTMLButtonElement | null>(null)
  const manualOpen = bookletPage !== null
  useEffect(() => {
    if (assemblyRef.current) assemblyRef.current.inert = manualOpen
  }, [manualOpen])

  const closeBooklet = useCallback(() => {
    setBookletPage(null)
    const trigger = bookletTrigger.current
    bookletTrigger.current = null
    requestAnimationFrame(() => {
      const target = trigger?.isConnected ? trigger : assemblyRef.current?.querySelector<HTMLButtonElement>('[data-testid="viewport-side-panel"]')
      target?.focus({ preventScroll: true })
    })
  }, [])
  const [heldPart, setHeldPart] = useState<InspectablePart | null>(null)
  const [boardHeld, setBoardHeld] = useState(false)
  const [screwdriverMode, setScrewdriverMode] = useState(false)
  const [alignedScrewId, setAlignedScrewId] = useState<ScrewId | null>(null)
  const [holdingScrewMode, setHoldingScrewMode] = useState<'tighten' | 'loosen' | null>(null)

  const [pasteModeActive, setPasteModeActive] = useState(false)
  const [holdingPaste, setHoldingPaste] = useState(false)

  const [selectedCableId, setSelectedCableId] = useState<CableId | null>(null)
  const [frontFocused, setFrontFocused] = useState(false)
  const [caseFocused, setCaseFocused] = useState(false)
  const [sceneUnavailable, setSceneUnavailable] = useState(false)
  const frontDetail = !sceneUnavailable && frontFocused && state.sidePanelOpen && state.partsInstalled.board && !pasteModeActive && !alignedScrewId
  const caseDetail = caseFocused && !frontDetail && state.sidePanelOpen && state.partsInstalled.board && !pasteModeActive && !alignedScrewId && !boardHeld && !heldPart
  const [showAllHeaders, setShowAllHeaders] = useState(false)
  const [draggedItem, setDraggedItem] = useState<TrainingDragItem | null>(null)
  const [cableFilter, setCableFilter] = useState<'all' | 'front' | 'case' | 'power' | 'drive' | 'fan'>('all')
  const [cameraFocus, setCameraFocus] = useState<{ preset: CameraPreset; seq: number } | null>(null)
  const [focusedPart, setFocusedPart] = useState<TrainingPartId | null>(null)
  const [diagnostics, setDiagnostics] = useState<DiagnosticIssue[]>([])
  const [diagStageSummary, setDiagStageSummary] = useState('')
  const [biosOpen, setBiosOpen] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const [saveConflict, setSaveConflict] = useState(false)
  const resetting = useRef(false)
  const isHoldingRef = useRef(false)
  isHoldingRef.current = Boolean(holdingScrewMode || holdingPaste)

  const persistTraining = useCallback((next: TrainingState) => {
    if (saveStatus !== 'ready' || saveConflict || resetting.current) return
    void saves.write(store => saveTraining(next, store)).then(
      saved => setSaveFailed(!saved),
      error => {
        if (error instanceof SaveConflictError) setSaveConflict(true)
        else setSaveFailed(true)
      },
    )
  }, [saves, saveStatus, saveConflict])

  const commit = useCallback((next: TrainingState, saveNow = true) => {
    liveState.current = next
    setState(next)
    if (saveNow) persistTraining(next)
  }, [persistTraining])

  const tryResetTraining = async () => {
    if (resetting.current) return false
    resetting.current = true
    try {
      const fresh = await saves.write(resetTraining)
      if (!fresh) throw new Error('Eğitim sıfırlanamadı. Tarayıcı depolamasına yazılamadı.')
      commit(fresh, false)
      setSaveStatus('ready')
      setSaveFailed(false)
      return true
    } catch (error) {
      notify((error as Error).message, true)
      return false
    } finally {
      resetting.current = false
    }
  }

  const runAction = useCallback(
    (
      fn: (s: TrainingState) => TrainingState,
      okMsg: string,
      sound: 'mount' | 'remove' | 'paste' | 'click' = 'click'
    ) => {
      try {
        const next = fn(liveState.current)
        commit(next)
        setDiagnostics([])
        playSound(sound, settings)
        notify(okMsg, false)
        return true
      } catch (e) {
        notify((e as Error).message, true)
        return false
      }
    },
    [commit, notify, settings]
  )

  const focusCamera = useCallback((preset: CameraPreset, partId: TrainingPartId | null = null) => {
    setFrontFocused(preset === JFP1_CAMERA)
    setCaseFocused(preset === CASE_IO_VIEW)
    if (preset !== JFP1_CAMERA) {
      setSelectedCableId(id => id && getCableDef(id).category === 'front' ? null : id)
    }
    setFocusedPart(partId)
    setAlignedScrewId(null)
    setHoldingScrewMode(null)
    setPasteModeActive(false)
    setHoldingPaste(false)
    setCameraFocus((prev) => ({ preset, seq: (prev?.seq ?? 0) + 1 }))
  }, [])

  const clearCameraFocus = useCallback(() => setCameraFocus(null), [])

  const pickBoard = useCallback(() => {
    const current = liveState.current
    if (current.partsInstalled.board) return false
    if (!current.sidePanelOpen) {
      notify('Anakart için önce kasanın yan kapağını aç.')
      return false
    }
    setSelectedCableId(null)
    setScrewdriverMode(false)
    setBoardHeld(true)
    setTab('parts')
    focusCamera(BOARD_CAMERA, 'board')
    return true
  }, [focusCamera, notify])

  const placeBoard = useCallback((pose: MotherboardPose) => {
    if (runAction(s => seatMotherboard(s, pose), 'Anakart yerinde. Vidaları sık.', 'mount')) {
      setBoardHeld(false)
      setTab('screws')
      setScrewdriverMode(true)
    }
  }, [runAction])

  const cancelBoard = useCallback(() => {
    setBoardHeld(false)
    focusCamera(BOARD_PICKUP_CAMERA)
  }, [focusCamera])

  const showFrontPanel = useCallback(() => {
    setScrewdriverMode(false)
    setTab('cables')
    setCableFilter('front')
    setDiagnostics([])
    setSelectedCableId(id => id && getCableDef(id).category === 'front' ? id : null)
    focusCamera(JFP1_CAMERA)
  }, [focusCamera])

  const mountPart = useCallback((partId: TrainingPartId) => {
    if (partId === 'board') {
      if (sceneUnavailable) placeBoard(BOARD_TARGET)
      else pickBoard()
      return
    }
    const part = getPartDef(partId)
    const [x, y, z] = part.mountPos
    const distance = Math.max(1.25, Math.max(...part.dropZone.size) * 1.6)
    focusCamera(partId === 'psu' && liveState.current.psuFanDown
      ? PSU_CABLE_VIEW : { pos: [x - 0.14, y + 0.16, z + distance], target: part.mountPos }, partId)

    runAction(
      (s) => installTrainingPart(s, partId),
      partId === 'ram_a2' || partId === 'ram_b2'
        ? `${part.name} yerleştirildi ve yuva klipsleri kilitlendi!`
        : partId === 'gpu'
        ? `${part.name} PCIe x16 yuvasına oturdu ve kilit kapandı!`
        : `${part.name} yerleştirildi.`,
      'mount'
    )
  }, [focusCamera, runAction, pickBoard, placeBoard, sceneUnavailable])

  const handleSidePanel = useCallback(() => {
    if (
      runAction(
        toggleSidePanel,
        liveState.current.sidePanelOpen ? 'Yan kapak kapatıldı.' : 'Yan cam kapak açıldı.',
        'mount'
      )
    ) {
      setBoardHeld(false)
      setSelectedCableId(null)
      setAlignedScrewId(null)
      setHoldingScrewMode(null)
      setPasteModeActive(false)
      setHoldingPaste(false)
      if (liveState.current.sidePanelOpen && !liveState.current.partsInstalled.board) focusCamera(BOARD_PICKUP_CAMERA)
    }
  }, [focusCamera, runAction])

  const focusScrew = useCallback((id: ScrewId, align: boolean) => {
    const { part, pos: [x, y, z], normal: [nx, , nz] } = getScrewDef(id)
    if (part === 'board') {
      focusCamera(BOARD_CAMERA, 'board')
      setScrewdriverMode(true)
      setAlignedScrewId(id)
      return
    }
    const distance = 1.24
    // Keep the SSD close-up inside the front frame and the GPU bracket clear of the card.
    const sideOffset = part === 'ssd' ? -0.12 : part === 'gpu' ? 0.12 : 0.27
    focusCamera({
      pos: [x + nx * distance + nz * sideOffset, y + 0.21, z + nz * distance - nx * 0.30],
      target: [x + nx * 0.06, y, z + nz * 0.06],
    })
    if (align) {
      setScrewdriverMode(true)
      setAlignedScrewId(id)
    }
  }, [focusCamera])

  const placeAndFocusScrew = useCallback((id: ScrewId) => {
    const def = getScrewDef(id)
    if (runAction((s) => placeScrew(s, id), `${def.label} deliğe yerleştirildi.`, 'mount')) {
      focusScrew(id, screwdriverMode)
    }
  }, [focusScrew, runAction, screwdriverMode])

  // Global window pointerup / pointercancel / blur guard — only writes to storage when a hold actually ended
  useEffect(() => {
    const stopAllHolds = (e: Event) => {
      if (!isHoldingRef.current || (e.type === 'pointerup' && (e as PointerEvent).button === 1)) return
      isHoldingRef.current = false
      setHoldingScrewMode(null)
      setHoldingPaste(false)
      persistTraining(liveState.current)
    }
    window.addEventListener('pointerup', stopAllHolds)
    window.addEventListener('pointercancel', stopAllHolds)
    window.addEventListener('blur', stopAllHolds)
    return () => {
      window.removeEventListener('pointerup', stopAllHolds)
      window.removeEventListener('pointercancel', stopAllHolds)
      window.removeEventListener('blur', stopAllHolds)
    }
  }, [persistTraining])

  // Hardening: clear interrupted drag cleanly on window blur/dragend
  useEffect(() => {
    if (!draggedItem) return
    const clearDrag = () => setDraggedItem(null)
    window.addEventListener('blur', clearDrag)
    window.addEventListener('dragend', clearDrag)
    return () => {
      window.removeEventListener('blur', clearDrag)
      window.removeEventListener('dragend', clearDrag)
    }
  }, [draggedItem])

  // Continuous screw tightening / loosening loop with subtle ratchet sound
  useEffect(() => {
    if (!holdingScrewMode || !alignedScrewId) return
    let raf = 0
    let last = performance.now()
    let lastTickSound = 0

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const delta = (holdingScrewMode === 'tighten' ? 1 : -1) * dt * 0.68
      try {
        const prev = liveState.current
        const next = stepScrew(prev, alignedScrewId, delta)
        const before = prev.screws[alignedScrewId]
        const screw = next.screws[alignedScrewId]
        commit(next, false)

        if (!screw.placed) {
          persistTraining(next)
          setHoldingScrewMode(null)
          setAlignedScrewId(null)
          playSound('remove', settings)
          notify(`${getScrewDef(alignedScrewId).label} tamamen söküldü ve vida tepsisine döndü.`, false)
          return
        }
        if (isScrewStripped(screw)) {
          persistTraining(next)
          setHoldingScrewMode(null)
          playSound('screwStrip', settings)
          return
        }
        if (screw.progress >= 1 && before.progress < 1) {
          persistTraining(next)
          playSound('screwSeat', settings)
          lastTickSound = now
        } else if (now - lastTickSound >= 145) {
          playSound(screw.progress >= 1 ? 'screwSlip' : 'screwTick', settings)
          lastTickSound = now
        }
      } catch (e) {
        setHoldingScrewMode(null)
        notify((e as Error).message, true)
        return
      }
      raf = requestAnimationFrame(loop)
    }

    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      persistTraining(liveState.current)
    }
  }, [holdingScrewMode, alignedScrewId, commit, persistTraining, notify, settings])

  // Continuous thermal paste dispensing loop while holding Left Mouse / Space-Enter
  useEffect(() => {
    if (!holdingPaste || !pasteModeActive) return
    let raf = 0
    let last = performance.now()
    let lastSound = 0

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      try {
        const prev = liveState.current
        const next = stepPaste(prev, dt * 0.44)
        commit(next, false)

        if (now - lastSound >= 165) {
          lastSound = now
          playSound('pasteStep', settings)
        }

        const prevEval = evaluatePaste(prev)
        const nextEval = evaluatePaste(next)
        if (prevEval.status !== 'ideal' && nextEval.status === 'ideal') {
          playSound('paste', settings)
        } else if (prevEval.status !== 'too_much' && nextEval.status === 'too_much') {
          playSound('error', settings)
        }

        if (next.pasteAmount >= 1.35) {
          persistTraining(next)
          setHoldingPaste(false)
          return
        }
      } catch (e) {
        setHoldingPaste(false)
        notify((e as Error).message, true)
        return
      }
      raf = requestAnimationFrame(loop)
    }

    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      persistTraining(liveState.current)
    }
  }, [holdingPaste, pasteModeActive, commit, persistTraining, notify, settings])

  // Escape cancels workshop interactions when no dialog is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return
      if (e.key === 'Escape') {
        if (boardHeld) cancelBoard()
        setAlignedScrewId(null)
        setHoldingScrewMode(null)
        setPasteModeActive(false)
        setHoldingPaste(false)
        setSelectedCableId(null)
        setDiagnostics([])
      }
    }
    const onWindowBlur = () => {
      setHoldingScrewMode(null)
      setHoldingPaste(false)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('blur', onWindowBlur)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('blur', onWindowBlur)
    }
  }, [boardHeld, cancelBoard])

  const openPasteMode = useCallback(() => {
    const cur = liveState.current
    if (!cur.partsInstalled.cpu) {
      notify('Termal macun için önce işlemciyi tak.', true)
      return
    }
    if (cur.cpuLeverOpen) {
      notify('Önce işlemci soket mandalını kapat.', true)
      return
    }
    if (cur.partsInstalled.cooler) {
      notify('Soğutucu zaten takılı. Macunu yenilemek için önce soğutucuyu sök.', true)
      return
    }
    setAlignedScrewId(null)
    setHoldingScrewMode(null)
    setSelectedCableId(null)
    setDiagnostics([])
    setPasteModeActive(true)
    playSound('click', settings)
  }, [notify, settings])

  const handlePowerPress = useCallback(() => {
    setAlignedScrewId(null)
    setPasteModeActive(false)
    const res = pressPowerButton(liveState.current)
    commit(res.next)
    if (res.issues.length > 0) {
      setDiagnostics(res.issues)
      setDiagStageSummary(res.stageSummary)
      playSound('error', settings)
      notify(
        res.stage === 'no_power'
          ? `Güç gelmedi: ${res.issues.length} eksik tespit edildi.`
          : `Güç hattı bağlı ancak POST başarısız: ${res.issues.length} eksik/hata var.`,
        true
      )
    } else {
      setDiagnostics([])
      setDiagStageSummary('')
      setBiosOpen(true)
      playSound('power', settings)
      notify('Güç verildi! POST başarılı — UEFI BIOS açıldı.', false)
    }
  }, [commit, notify, settings])

  const handleAimPaste = useCallback(
    (x: number, y: number) => {
      try {
        const next = aimPaste(liveState.current, x, y)
        if (next !== liveState.current) {
          commit(next, false)
        }
      } catch {
        // Ignore while CPU not ready
      }
    },
    [commit]
  )

  const pickUp = useCallback((part: InspectablePart) => {
    if (liveState.current.partsInstalled[part]) return
    setHoldingScrewMode(null)
    setHoldingPaste(false)
    setDraggedItem(null)
    setHeldPart(part)
  }, [])

  const handleSceneClick = useCallback(
    (ev: TrainingClickEvent) => {
      if (ev.type === 'pcieCover') {
        runAction(removePcieCover, 'PCIe arka kasa kapağı çıkarıldı.', 'remove')
      } else if (ev.type === 'powerButton') {
        handlePowerPress()
      } else if (ev.type === 'tray') {
        setPasteModeActive(false)
        setTab('screws')
        notify('Vida tepsisi açıldı. İlgili parçayı taktıktan sonra vidaları deliklere yerleştirebilirsin.', false)
      } else if (ev.type === 'screwdriver') {
        setPasteModeActive(false)
        setScrewdriverMode((v) => !v)
        setTab('screws')
        playSound('click', settings)
      } else if (ev.type === 'pasteSyringe') {
        openPasteMode()
      } else if (ev.type === 'cpuLever') {
        runAction(
          toggleCpuLever,
          liveState.current.cpuLeverOpen ? 'CPU soket mandalı kapatıldı.' : 'CPU soket mandalı açıldı.',
          'click'
        )
      } else if (ev.type === 'ramLatch') {
        const slotName = ev.slot === 'ram_a2' ? 'DIMM A2' : 'DIMM B2'
        const willOpen = !liveState.current.ramLatchesOpen[ev.slot]
        runAction(
          (s) => toggleRamLatch(s, ev.slot),
          `${slotName} bellek çentikleri ${willOpen ? 'açıldı' : 'kapatıldı'}.`,
          'click'
        )
      } else if (ev.type === 'pcieLatch') {
        const willOpen = !liveState.current.pcieLatchOpen
        runAction(
          togglePcieLatch,
          willOpen ? 'PCIe x16 kilitleme çentiği açıldı!' : 'PCIe x16 kilitleme çentiği kapatıldı.',
          'click'
        )
      } else if (ev.type === 'cables') {
        setPasteModeActive(false)
        if (liveState.current.partsInstalled.psu) focusCamera(PSU_CABLE_VIEW)
        setTab('cables')
        playSound('click', settings)
      } else if (ev.type === 'tablePart') {
        if (ev.partId === 'cpu' || ev.partId === 'psu') pickUp(ev.partId)
        else mountPart(ev.partId)
      } else if (ev.type === 'screw') {
        if (!liveState.current.screws[ev.screwId].placed) {
          placeAndFocusScrew(ev.screwId)
        } else if (alignedScrewId !== ev.screwId) {
          focusScrew(ev.screwId, true)
          playSound('click', settings)
        }
      } else if (ev.type === 'header') {
        if (!selectedCableId) {
          const hdr = getHeaderDef(ev.headerId)
          notify(`${hdr.label} (${hdr.location}) — Bağlamak için önce Kablolar sekmesinden bir kablo seç.`, false)
          setTab('cables')
          return
        }
        const cable = getCableDef(selectedCableId)
        if (
          runAction(
            (s) => connectCable(s, selectedCableId, ev.headerId),
            `${cable.label} bağlandı!${!cable.requiresPolarity && cable.category === 'front' ? ' (Anahtar kablolarında polarite aranmaz)' : ''}`,
            'mount'
          )
        ) {
          setSelectedCableId(null)
        }
      } else if (ev.type === 'cable') {
        const cable = getCableDef(ev.cableId)
        runAction((s) => disconnectCable(s, ev.cableId), `${cable.label} çıkarıldı.`, 'remove')
      }
    },
    [alignedScrewId, focusCamera, focusScrew, handlePowerPress, mountPart, notify, openPasteMode, pickUp, placeAndFocusScrew, runAction, selectedCableId, settings]
  )

  const partsDone = TRAINING_PARTS.filter((p) => state.partsInstalled[p.id]).length
  const screwsDone = SCREWS.filter((s) => isScrewSecured(state.screws[s.id])).length
  const cablesDone = CABLES.filter((c) => state.cables[c.id].connected).length

  const alignedScrewDef = alignedScrewId ? getScrewDef(alignedScrewId) : null
  const alignedScrewStatus = alignedScrewId ? state.screws[alignedScrewId] : null
  const alignedScrewStripped = alignedScrewStatus ? isScrewStripped(alignedScrewStatus) : false
  const alignedScrewSeated = alignedScrewStatus ? isScrewSecured(alignedScrewStatus) : false
  const pasteInfo = evaluatePaste(state)
  const powerDiag = useMemo(() => diagnosePowerStage(state), [state])
  const expectedCoolerScrewId = useMemo(() => nextCoolerScrew(state), [state])

  // Derive the active educational stage (1..12) from live progress for progressive guidance
  const currentMission = useMemo(() => {
    for (const p of MANUAL_PAGES) {
      const checks = manualPageChecks(state, p.index)
      const firstOpen = checks.find((c) => !c.done)
      if (firstOpen) {
        return {
          done: false,
          pageIndex: p.index,
          title: p.title,
          nextStep: firstOpen.label,
          camera: p.camera,
        }
      }
    }
    return {
      done: true,
      pageIndex: MANUAL_PAGES.length - 1,
      title: 'Montaj Tamamlandı',
      nextStep: 'Tüm donanım, vida ve kablolar tamam. UEFI BIOS açılışı doğrulandı.',
      camera: CAMERA_GENERAL,
    }
  }, [state])

  const frontStage = currentMission.camera === JFP1_CAMERA
  const caseStage = currentMission.camera === CASE_IO_VIEW
  const approachedFront = useRef(false)
  useEffect(() => {
    if (!frontStage || !state.sidePanelOpen) {
      approachedFront.current = false
      return
    }
    // A seated screw stays targeted after release. Wait for release so that
    // holding past the seat still strips the last drive screw as usual.
    if (approachedFront.current || manualOpen || holdingScrewMode || heldPart || pasteModeActive || draggedItem) return
    if (alignedScrewId && state.screws[alignedScrewId].progress < 1) return
    approachedFront.current = true
    showFrontPanel()
  }, [frontStage, state.sidePanelOpen, state.screws, manualOpen, holdingScrewMode, alignedScrewId, heldPart, pasteModeActive, draggedItem, showFrontPanel])

  const approachedCase = useRef(false)
  useEffect(() => {
    if (!caseStage || !state.sidePanelOpen) {
      approachedCase.current = false
      return
    }
    if (approachedCase.current || manualOpen || holdingScrewMode || heldPart || pasteModeActive || draggedItem) return
    if (alignedScrewId && state.screws[alignedScrewId].progress < 1) return
    approachedCase.current = true
    setTab('cables')
    setCableFilter('case')
    focusCamera(CASE_IO_VIEW)
  }, [caseStage, state.sidePanelOpen, state.screws, manualOpen, holdingScrewMode, alignedScrewId, heldPart, pasteModeActive, draggedItem, focusCamera])

  const openBooklet = (event: React.MouseEvent<HTMLButtonElement>) => {
    bookletTrigger.current = event.currentTarget
    setHoldingScrewMode(null)
    setHoldingPaste(false)
    setBookletPage(currentMission.pageIndex)
  }

  let latchHint: TrainingLatchId | null = null
  if (state.sidePanelOpen && state.partsInstalled.board && !alignedScrewId && !pasteModeActive && !draggedItem && !selectedCableId) {
    const cpuNeedsLever = !state.partsInstalled.cooler && state.cpuLeverOpen === state.partsInstalled.cpu
    const ramNeedsClip = (slot: 'ram_a2' | 'ram_b2') => !state.partsInstalled[slot] && !state.ramLatchesOpen[slot]
    const gpuNeedsLatch = state.pcieCoverRemoved && !state.partsInstalled.gpu && !state.pcieLatchOpen

    if (focusedPart === 'cpu' && cpuNeedsLever) latchHint = 'cpu'
    else if ((focusedPart === 'ram_a2' || focusedPart === 'ram_b2') && ramNeedsClip(focusedPart)) latchHint = focusedPart
    else if (focusedPart === 'gpu' && gpuNeedsLatch) latchHint = 'gpu'
    else if (!currentMission.done) {
      if (currentMission.pageIndex === 2 && cpuNeedsLever) latchHint = 'cpu'
      else if (currentMission.pageIndex === 3) {
        if (ramNeedsClip('ram_a2')) latchHint = 'ram_a2'
        else if (ramNeedsClip('ram_b2')) latchHint = 'ram_b2'
      } else if (currentMission.pageIndex === 7 && gpuNeedsLatch) latchHint = 'gpu'
    }
  }

  // Prioritize screw groups: installed with pending screws first, then installed & secured, then collapsed uninstalled list
  const screwPartition = useMemo(() => {
    const screwParts: TrainingPartId[] = ['board', 'cooler', 'ssd', 'hdd', 'gpu', 'psu']
    const pending: TrainingPartId[] = []
    const secured: TrainingPartId[] = []
    const uninstalled: TrainingPartId[] = []
    for (const pid of screwParts) {
      if (!state.partsInstalled[pid]) {
        uninstalled.push(pid)
        continue
      }
      if (isPartSecured(state, pid)) secured.push(pid)
      else pending.push(pid)
    }
    return { pending, secured, uninstalled }
  }, [state.partsInstalled, state.screws])

  const cableCategoryCounts = useMemo(() => {
    const cats = ['all', 'front', 'case', 'power', 'drive', 'fan'] as const
    const map = {} as Record<(typeof cats)[number], { done: number; total: number }>
    for (const k of cats) {
      const subset = k === 'all' ? CABLES : CABLES.filter((c) => c.category === k)
      map[k] = {
        total: subset.length,
        done: subset.filter((c) => state.cables[c.id].connected).length,
      }
    }
    return map
  }, [state.cables])

  const filteredCables = CABLES.filter((c) => cableFilter === 'all' || c.category === cableFilter)
  const loosePower = state.partsInstalled.psu && CABLES.some(c => isPsuCable(c.id) && !state.cables[c.id].connected)
  const showCableLabels = state.sidePanelOpen && !alignedScrewId && !pasteModeActive &&
    (Boolean(selectedCableId) || draggedItem?.kind === 'cable' || (tab === 'cables' && !loosePower && !caseDetail))

  const selectedCableDef = selectedCableId ? getCableDef(selectedCableId) : null
  const pickerHeaders = useMemo(() => {
    if (!selectedCableDef) return []
    if (showAllHeaders) return HEADERS
    return HEADERS.filter((h) => h.category === selectedCableDef.category)
  }, [selectedCableDef, showAllHeaders])

  const renderPartPrepControls = (partId: TrainingPartId, installed: boolean) => {
    const inspectButton = !installed && (partId === 'cpu' || partId === 'psu') && (
      <button type="button" className="secondary" data-testid={`inspect-${partId}`} onClick={() => pickUp(partId)}>
        <Icon k="box" size={14} />
        Eline al
      </button>
    )
    if (partId === 'board' && !installed) return <small>6 yükseltici kasada hazır.</small>

    if (partId === 'cpu' && !state.partsInstalled.cooler) {
      return (
        <div className="train-prep-row">
          {inspectButton}
          <button
            type="button"
            className={state.cpuLeverOpen ? (installed ? 'primary' : 'secondary') : 'subtle'}
            data-testid="act-cpu-lever"
            onClick={() => handleSceneClick({ type: 'cpuLever' })}
          >
            {state.cpuLeverOpen ? 'Mandalı Kapat' : 'Soket Mandalını Aç'}
          </button>
          {!installed && (
            <button
              type="button"
              className={state.cpuRotation === 0 ? 'secondary' : 'subtle'}
              data-testid="act-rotate-cpu"
              onClick={() =>
                runAction(
                  rotateCpu,
                  `İşlemci yön açısı ${(state.cpuRotation + 90) % 360}° (${(state.cpuRotation + 90) % 360 === 0 ? 'Üçgen hizalı!' : 'Tekrar çevir'})`,
                  'click'
                )
              }
            >
              <Icon k="rotateCw" size={12} />
              <span>Yön: {state.cpuRotation}° {state.cpuRotation === 0 ? '✓' : '→ 0°'}</span>
            </button>
          )}
        </div>
      )
    }

    if (partId === 'ram_a2' && !installed) {
      return (
        <div className="train-prep-row">
          <button
            type="button"
            className={state.ramLatchesOpen.ram_a2 ? 'secondary' : 'subtle'}
            data-testid="act-latch-ram_a2"
            onClick={() => handleSceneClick({ type: 'ramLatch', slot: 'ram_a2' })}
          >
            {state.ramLatchesOpen.ram_a2 ? '✓ A2 Çentikleri Açık' : 'A2 Çentiklerini Aç'}
          </button>
          <button
            type="button"
            className={state.ramNotchAligned ? 'secondary' : 'subtle'}
            data-testid="act-align-ram"
            disabled={state.ramNotchAligned}
            onClick={() => runAction(alignRamNotch, 'RAM çentikleri DDR4 yuvalarıyla hizalandı.', 'click')}
          >
            {state.ramNotchAligned ? '✓ Çentik Hizalı' : 'RAM Çentiğini Hizala'}
          </button>
        </div>
      )
    }

    if (partId === 'ram_b2' && !installed) {
      return (
        <div className="train-prep-row">
          <button
            type="button"
            className={state.ramLatchesOpen.ram_b2 ? 'secondary' : 'subtle'}
            data-testid="act-latch-ram_b2"
            onClick={() => handleSceneClick({ type: 'ramLatch', slot: 'ram_b2' })}
          >
            {state.ramLatchesOpen.ram_b2 ? '✓ B2 Çentikleri Açık' : 'B2 Çentiklerini Aç'}
          </button>
          {state.partsInstalled.ram_a2 && !state.ramNotchAligned && (
            <button
              type="button"
              className="subtle"
              data-testid="act-align-ram"
              onClick={() => runAction(alignRamNotch, 'RAM çentikleri DDR4 yuvalarıyla hizalandı.', 'click')}
            >
              RAM Çentiğini Hizala
            </button>
          )}
        </div>
      )
    }

    if (partId === 'cooler' && !installed) {
      return (
        <div className="train-prep-row">
          <button
            type="button"
            className={pasteInfo.readyForCooler ? 'secondary' : pasteModeActive ? 'primary' : 'subtle'}
            data-testid="act-open-paste"
            onClick={openPasteMode}
          >
            <Icon k="droplet" size={12} />
            <span>
              {pasteInfo.readyForCooler
                ? `Macun İdeal (%${pasteInfo.amountPct})`
                : pasteModeActive
                ? 'Şırınga Aktif'
                : `Termal Macun (%${pasteInfo.amountPct})`}
            </span>
          </button>
        </div>
      )
    }

    if (partId === 'gpu' && !installed) {
      return (
        <div className="train-prep-row">
          <button
            type="button"
            className={state.pcieCoverRemoved ? 'secondary' : 'subtle'}
            data-testid="act-pcie-cover"
            disabled={state.pcieCoverRemoved}
            onClick={() => runAction(removePcieCover, 'Arka PCIe yuvası kapağı çıkarıldı.', 'remove')}
          >
            {state.pcieCoverRemoved ? '✓ PCIe Kapağı Söküldü' : 'PCIe Kapağını Çıkar'}
          </button>
          <button
            type="button"
            className={state.pcieLatchOpen ? 'secondary' : 'subtle'}
            data-testid="act-pcie-latch"
            onClick={() => handleSceneClick({ type: 'pcieLatch' })}
          >
            {state.pcieLatchOpen ? '✓ PCIe Çentiği Açık' : 'PCIe Çentiğini Aç'}
          </button>
        </div>
      )
    }

    if (partId === 'psu' && !installed) {
      return (
        <div className="train-prep-row">
          {inspectButton}
          <button
            type="button"
            className={state.psuFanDown ? 'secondary' : 'subtle'}
            data-testid="act-flip-psu"
            onClick={() =>
              runAction(
                flipPsuFan,
                !state.psuFanDown ? 'PSU fanı aşağı (doğru yön) çevrildi.' : 'PSU fanı yukarı çevrildi.',
                'click'
              )
            }
          >
            <Icon k="rotateCw" size={12} />
            <span>Fan Yönü: {state.psuFanDown ? '✓ Aşağı' : 'Yukarı (Çevir)'}</span>
          </button>
        </div>
      )
    }

    return null
  }

  return (
    <>
    <div ref={assemblyRef} className="training-shell" data-appearance={appearance}>
      <div className="training-topbar">
        <div className="row training-heading" style={{ gap: 10 }}>
          <button type="button" className="menu-back-btn" onClick={onBackMenu}>
            <Icon k="arrowLeft" size={14} />
            <span>Menü</span>
          </button>
          <h1 className="training-title">3D Montaj Eğitimi</h1>
        </div>

        <div className="training-metrics" aria-label="Montaj ilerlemesi">
          <span className={'train-kpi ' + (partsDone === TRAINING_PARTS.length ? 'done' : '')}>
            Parça <b>{partsDone}/{TRAINING_PARTS.length}</b>
          </span>
          <span className={'train-kpi ' + (screwsDone === SCREWS.length ? 'done' : '')}>
            Vida <b>{screwsDone}/{SCREWS.length}</b>
          </span>
          <span className={'train-kpi ' + (cablesDone === CABLES.length ? 'done' : '')}>
            Kablo <b>{cablesDone}/{CABLES.length}</b>
          </span>
          <span
            className={
              'train-post-tag ' +
              (state.bootSuccess
                ? 'good'
                : powerDiag.stage === 'power_no_post'
                ? 'warn'
                : '')
            }
            title={powerDiag.summary}
          >
            {state.bootSuccess ? 'POST · BIOS' : powerDiag.stage === 'power_no_post' ? 'Güç Hattı Var' : 'POST Bekliyor'}
          </span>
        </div>

        <div className="row training-actions">
          <label className="training-appearance">
            <span>Görünüm</span>
            <select
              value={appearance}
              onChange={(event) => {
                const next = event.currentTarget.value === 'classic' ? 'classic' : 'workshop'
                setAppearance(next)
                try {
                  localStorage.setItem(APPEARANCE_KEY, next)
                } catch {
                  // The appearance can still be changed for this session.
                }
              }}
            >
              <option value="workshop">Atölye</option>
              <option value="classic">Klasik</option>
            </select>
          </label>
          <button
            type="button"
            className={manualOpen ? 'primary subtle' : 'secondary subtle'}
            data-testid="toggle-manual-btn"
            aria-expanded={manualOpen}
            onClick={openBooklet}
          >
            <Icon k="book" size={14} />
            <span>Kılavuz</span>
          </button>
          <button
            type="button"
            className={'power-btn ' + (state.poweredOn ? 'on' : '')}
            data-testid="training-power-btn"
            onClick={handlePowerPress}
          >
            <Icon k="power" size={14} />
            <span>{state.bootSuccess ? 'UEFI BIOS' : 'Güç Düğmesi'}</span>
          </button>
          {onToggleSound && (
            <button
              type="button"
              className="icon-tool-btn"
              data-testid="training-sound-btn"
              aria-label={settings.soundEnabled ? 'Sesi kapat' : 'Sesi aç'}
              title={settings.soundEnabled ? 'Sesi kapat' : 'Sesi aç'}
              onClick={onToggleSound}
            >
              <Icon k={settings.soundEnabled ? 'volumeOn' : 'volumeOff'} size={16} />
            </button>
          )}
          {onOpenSettings && (
            <button
              type="button"
              className="icon-tool-btn"
              data-testid="training-settings-btn"
              aria-label="Ayarlar ve grafik kalitesi"
              title="Ayarlar (Grafik, Tema, Ses)"
              onClick={onOpenSettings}
            >
              <Icon k="settings" size={16} />
            </button>
          )}
          <button type="button" className="subtle" onClick={() => setConfirmReset(true)}>
            Sıfırla
          </button>
        </div>
      </div>

        {saveStatus !== 'ready' && (
          <div className="warning" role="alert" data-testid="training-save-protected">
            {saveStatus === 'unreadable'
              ? 'Eğitim kaydı okunamadı. Mevcut kayıt korunuyor ve bu oturumdaki ilerleme geçici. Yeni bir kayıt için Sıfırla’yı seç.'
              : 'Eğitim kaydına erişilemedi. Bu oturumdaki ilerleme geçici. Erişim geri geldiğinde menüden eğitimi tekrar açıp kaydını yükleyebilirsin.'}
          </div>
        )}

        {saveConflict && <div className="warning" role="alert">{SAVE_CONFLICT}</div>}

        {saveStatus === 'ready' && !saveConflict && saveFailed && (
          <div className="warning row" data-testid="training-save-warning">
            <span role="alert">Montaj ilerlemesi kaydedilemedi. Sayfayı kapatmadan önce tekrar kaydetmeyi dene.</span>
            <button type="button" className="subtle" onClick={() => persistTraining(liveState.current)}>
              Kaydetmeyi tekrar dene
            </button>
          </div>
        )}

        <div className="training-grid">
        <div className="training-stage">
          <div className="training-canvas-wrap">
            <TrainingScene
              workshop={workshop}
              heldPart={heldPart}
              state={state}
              boardHeld={boardHeld && !sceneUnavailable}
              onPickBoard={pickBoard}
              onPlaceBoard={placeBoard}
              onCancelBoard={cancelBoard}
              settings={settings}
              screwdriverMode={screwdriverMode}
              alignedScrewId={alignedScrewId}
              pasteModeActive={pasteModeActive}
              draggedItem={draggedItem}
              selectedCableId={selectedCableId}
              showCableLabels={showCableLabels}
              cameraFocus={cameraFocus}
              latchHint={latchHint}
              onSceneClick={handleSceneClick}
              onSelectCable={setSelectedCableId}
              frontDetail={frontDetail}
              caseDetail={caseDetail}
              contextLost={sceneUnavailable}
              onContextLostChange={setSceneUnavailable}
              onExitFront={() => {
                setCableFilter('all')
                focusCamera(CAMERA_INTERIOR)
                if (frontStage || currentMission.pageIndex === 7) setTab('parts')
              }}
              onFlipFront={id => runAction(
                s => toggleCablePolarity(s, id),
                state.cablePolarity[id] === 'normal' ? '− solda, + sağda.' : '+ solda, − sağda.'
              )}
              onDropPart={(partId) => {
                setDraggedItem(null)
                if (partId === 'board') {
                  pickBoard()
                  return
                }
                const part = getPartDef(partId)
                if (
                  runAction(
                    (s) => installTrainingPart(s, partId),
                    partId === 'ram_a2' || partId === 'ram_b2'
                      ? `${part.name} sürüklenip yerleştirildi ve çentikler kilitlendi!`
                      : partId === 'gpu'
                      ? `${part.name} PCIe x16 yuvasına oturdu ve çentik kilitlendi!`
                      : `${part.name} kasaya sürüklenip yerleştirildi.`,
                    'mount'
                  )
                ) {
                  if (partId === 'cooler') setPasteModeActive(false)
                  if (partId === 'psu') focusCamera(PSU_CABLE_VIEW, partId)
                }
              }}
              onDropCableOnHeader={(cableId, headerId, reversed) => {
                setDraggedItem(null)
                const cDef = getCableDef(cableId)
                if (
                  runAction(
                    (s) => connectCable(s, cableId, headerId, reversed),
                    `${cDef.label} bağlandı!${
                      !cDef.requiresPolarity && cDef.category === 'front'
                        ? ' (Anahtar kablosunda polarite aranmaz)'
                        : ''
                    }`,
                    'mount'
                  )
                ) {
                  setSelectedCableId(null)
                }
              }}
              onDropMiss={(msg) => {
                setDraggedItem(null)
                notify(msg, true)
              }}
              onAimPaste={handleAimPaste}
              onClearFocus={clearCameraFocus}
              onScrewPointerDown={(mode) => setHoldingScrewMode(mode)}
              onScrewPointerStop={() => setHoldingScrewMode(null)}
              onPastePointerDown={() => setHoldingPaste(true)}
              onPastePointerStop={() => setHoldingPaste(false)}
            />

            <div className="viewport-head" style={frontDetail || (boardHeld && !sceneUnavailable) ? { display: 'none' } : undefined}>
              <span className={'live ' + (state.poweredOn ? 'powered' : '')}>
                <i />
                {pasteModeActive
                  ? 'TERMAL MACUN · YAKIN ÇEKİM'
                  : alignedScrewId
                  ? 'TORNAVİDA HİZALI · YAKIN ÇEKİM'
                  : state.poweredOn
                  ? 'SİSTEM AÇIK · BIOS HAZIR'
                  : 'MONTAJ TEZGÂHI'}
              </span>
              <div className="wb-cam-group" role="group" aria-label="Kamera açıları">
                <button
                  type="button"
                  className="subtle"
                  data-testid="train-cam-general"
                  onClick={() => focusCamera(CAMERA_GENERAL)}
                >
                  <Icon k="rotateCcw" size={12} />
                  <span>Genel</span>
                </button>
                <button
                  type="button"
                  className="subtle"
                  data-testid="train-cam-interior"
                  onClick={() => focusCamera(CAMERA_INTERIOR)}
                >
                  <Icon k="eye" size={12} />
                  <span>İç</span>
                </button>
                <button
                  type="button"
                  className="subtle"
                  data-testid="train-cam-psu"
                  onClick={() => focusCamera(CAMERA_PSU_REAR)}
                >
                  <span>PSU Arka</span>
                </button>
                <button
                  type="button"
                  className="subtle"
                  data-testid="train-cam-jfp1"
                  onClick={showFrontPanel}
                >
                  <span>JFP1</span>
                </button>
              </div>
              <button
                type="button"
                className="secondary subtle"
                data-testid="viewport-side-panel"
                onClick={handleSidePanel}
                aria-pressed={state.sidePanelOpen}
              >
                <Icon k="layers" size={14} />
                {state.sidePanelOpen ? 'Camı kapat' : 'Camı aç'}
              </button>
            </div>

            {/* Close-up Screwdriver HUD */}
            {alignedScrewDef && alignedScrewStatus && (
              <div
                className={'screw-hud ' + (alignedScrewStripped ? 'screw-stripped' : alignedScrewSeated ? 'screw-seated' : '')}
                data-testid="screw-hud"
                onContextMenu={(e) => e.preventDefault()}
              >
                <div className="row">
                  <div>
                    <small>{alignedScrewDef.location}</small>
                    <b>{alignedScrewDef.label}</b>
                  </div>
                  <span className="pill" data-testid="screw-progress">
                    {alignedScrewStripped ? 'Yalama' : `%${Math.floor(alignedScrewStatus.progress * 100)}`}
                  </span>
                </div>

                <div className="meter">
                  <div style={{ width: `${Math.round(alignedScrewStatus.progress * 100)}%` }} />
                </div>

                <div className="screw-feedback" role="status" data-testid="screw-feedback">
                  {alignedScrewStripped && <span>Vida yalama oldu. Vidayı değiştir ve yeniden sık.</span>}
                  {alignedScrewSeated && <span>{SCREW_SEATED_NOTICE}</span>}
                </div>

                <div className="screw-hints">
                  <span><b>Sol tık / Space-Enter:</b> Sık</span>
                  <span><b>Sağ tık basılı:</b> Sök</span>
                  <span><b>Orta tuşla sürükle:</b> Kamerayı döndür</span>
                </div>

                <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                  <button
                    type="button"
                    className="primary"
                    data-testid="screw-hold-tighten"
                    disabled={alignedScrewStripped}
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                      if (e.button !== 0) return
                      e.preventDefault()
                      setHoldingScrewMode('tighten')
                    }}
                    onPointerUp={(e) => { if (e.button !== 1) setHoldingScrewMode(null) }}
                    onPointerCancel={() => setHoldingScrewMode(null)}
                    onPointerLeave={() => setHoldingScrewMode(null)}
                    onKeyDown={(e) => {
                      if (e.key === ' ' || e.key === 'Enter') {
                        e.preventDefault()
                        if (!e.repeat) setHoldingScrewMode('tighten')
                      }
                    }}
                    onKeyUp={(e) => {
                      if (e.key === ' ' || e.key === 'Enter') {
                        e.preventDefault()
                        setHoldingScrewMode(null)
                      }
                    }}
                    onBlur={() => setHoldingScrewMode(null)}
                  >
                    <Icon k="rotateCw" size={14} />
                    <span>Sık (Basılı Tut)</span>
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    data-testid="screw-hold-loosen"
                    disabled={alignedScrewStripped}
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                      if (e.button !== 0) return
                      e.preventDefault()
                      setHoldingScrewMode('loosen')
                    }}
                    onPointerUp={(e) => { if (e.button !== 1) setHoldingScrewMode(null) }}
                    onPointerCancel={() => setHoldingScrewMode(null)}
                    onPointerLeave={() => setHoldingScrewMode(null)}
                    onKeyDown={(e) => {
                      if (e.key === ' ' || e.key === 'Enter') {
                        e.preventDefault()
                        if (!e.repeat) setHoldingScrewMode('loosen')
                      }
                    }}
                    onKeyUp={(e) => {
                      if (e.key === ' ' || e.key === 'Enter') {
                        e.preventDefault()
                        setHoldingScrewMode(null)
                      }
                    }}
                    onBlur={() => setHoldingScrewMode(null)}
                  >
                    <Icon k="rotateCcw" size={14} />
                    <span>Sök (Basılı Tut)</span>
                  </button>
                  {alignedScrewStripped && alignedScrewId && (
                    <button
                      type="button"
                      className="primary"
                      data-testid="screw-replace"
                      onClick={() => runAction(
                        (s) => replaceStrippedScrew(s, alignedScrewId),
                        'Yeni vida deliğe yerleştirildi.',
                        'mount'
                      )}
                    >
                      Vidayı Değiştir
                    </button>
                  )}
                  <button
                    type="button"
                    className="subtle"
                    data-testid="screw-unalign"
                    onClick={() => {
                      setHoldingScrewMode(null)
                      setAlignedScrewId(null)
                    }}
                  >
                    Çek (Esc)
                  </button>
                </div>
              </div>
            )}

            {/* Close-up Thermal Paste Syringe HUD */}
            {pasteModeActive && (
              <div className="screw-hud paste-hud" data-testid="paste-hud">
                <div className="row">
                  <div>
                    <small>
                      Konum: {pasteInfo.isCentered ? 'Tam Orta ✓ (Eşit yayılım)' : 'Merkezden Sapmış — Tam ortaya hizala!'}
                    </small>
                    <b data-testid="paste-status">{pasteInfo.label}</b>
                  </div>
                  <span
                    className={
                      'paste-badge ' +
                      (pasteInfo.status === 'ideal'
                        ? 'ideal'
                        : pasteInfo.status === 'too_much'
                        ? 'bad'
                        : 'warn')
                    }
                    data-testid="paste-amount"
                  >
                    %{pasteInfo.amountPct}
                  </span>
                </div>

                {/* 3-Zone Quantity Bar: Az (0-44%) | İdeal (45-85%) | Fazla (86-135%) */}
                <div className="paste-meter">
                  <div className="paste-zones">
                    <span className="paste-zone low" style={{ width: '33.3%' }}>Az</span>
                    <span className="paste-zone ideal" style={{ width: '29.6%' }}>İdeal</span>
                    <span className="paste-zone high" style={{ width: '37.1%' }}>Fazla</span>
                  </div>
                  <div
                    className="paste-marker"
                    style={{ left: `${Math.min(100, (state.pasteAmount / 1.35) * 100)}%` }}
                  />
                </div>

                <small>{pasteInfo.advice}</small>

                <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                  <button
                    type="button"
                    className="secondary"
                    data-testid="paste-center-btn"
                    disabled={state.pasteAmount >= 0.05 || pasteInfo.isCentered}
                    onClick={() =>
                      runAction(
                        (s) => aimPaste(s, 0, 0),
                        'Şırınga ucu işlemcinin tam ortasına hizalandı.',
                        'click'
                      )
                    }
                  >
                    <Icon k="target" size={14} />
                    <span>Ortala</span>
                  </button>

                  <button
                    type="button"
                    className="primary"
                    data-testid="paste-hold-btn"
                    disabled={state.pasteAmount >= 1.35}
                    onPointerDown={(e) => {
                      e.preventDefault()
                      setHoldingPaste(true)
                    }}
                    onPointerUp={() => setHoldingPaste(false)}
                    onPointerCancel={() => setHoldingPaste(false)}
                    onPointerLeave={() => setHoldingPaste(false)}
                    onKeyDown={(e) => {
                      if (e.key === ' ' || e.key === 'Enter') {
                        e.preventDefault()
                        if (!e.repeat) setHoldingPaste(true)
                      }
                    }}
                    onKeyUp={(e) => {
                      if (e.key === ' ' || e.key === 'Enter') {
                        e.preventDefault()
                        setHoldingPaste(false)
                      }
                    }}
                    onBlur={() => setHoldingPaste(false)}
                  >
                    <Icon k="droplet" size={14} />
                    <span>Sık (Basılı Tut)</span>
                  </button>

                  <button
                    type="button"
                    className="subtle"
                    data-testid="paste-clean-btn"
                    disabled={state.pasteAmount <= 0}
                    onClick={() =>
                      runAction(cleanPaste, 'İşlemci yüzeyi izopropil alkolle temizlendi.', 'remove')
                    }
                  >
                    <Icon k="trash" size={13} />
                    <span>Temizle</span>
                  </button>

                  <button
                    type="button"
                    className="subtle"
                    data-testid="paste-exit-btn"
                    onClick={() => {
                      setHoldingPaste(false)
                      setPasteModeActive(false)
                    }}
                  >
                    <Icon k="check" size={13} />
                    <span>Bırak (Esc)</span>
                  </button>
                </div>
              </div>
            )}

            {/* In-Stage POST Diagnostic Overlay — visible immediately on top of 3D stage without scrolling */}
            {diagnostics.length > 0 && !alignedScrewId && !pasteModeActive && (
              <div
                className="panel diagnostic-panel train-diag-overlay"
                data-testid="training-diagnostic-list"
                role="region"
                aria-label="POST açılış teşhisi"
              >
                <div className="train-diag-head">
                  <div className="row" style={{ gap: 8 }}>
                    <Icon k="alert" size={15} />
                    <h3>POST Teşhisi — {diagnostics.length} Eksik</h3>
                  </div>
                  <button type="button" className="subtle" onClick={() => setDiagnostics([])}>
                    <Icon k="close" size={13} />
                    <span>Kapat</span>
                  </button>
                </div>
                {diagStageSummary && <p className="diag-stage-note">{diagStageSummary}</p>}
                <div className="diag-items">
                  {diagnostics.map((d) => (
                    <div key={d.id} className="diag-row">
                      <div>
                        <div className="row" style={{ gap: 6 }}>
                          <span className={`diag-cat-tag cat-${d.category}`}>{d.category}</span>
                          <b>{d.title}</b>
                        </div>
                        <small>{d.location}</small>
                      </div>
                      <button
                        type="button"
                        className="subtle"
                        onClick={() => {
                        if (d.camera === JFP1_CAMERA) {
                          showFrontPanel()
                          const plug = CABLES.find(c => c.category === 'front' && d.id === `cable_${c.id}`)
                          if (plug) setSelectedCableId(plug.id)
                          return
                        }
                        setDiagnostics([])
                          focusCamera(d.camera)
                          if (d.category === 'vida') setTab('screws')
                          else if (d.category === 'kablo') setTab('cables')
                          else setTab('parts')
                        }}
                      >
                        <Icon k="eye" size={12} />
                        <span>Göster</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {!frontDetail && !boardHeld && !alignedScrewId && !pasteModeActive && diagnostics.length === 0 && (
              <button type="button" className="manual-floating-pill" data-testid="open-manual-pill" onClick={openBooklet}>
                <Icon k="book" size={14} /> Kılavuz
              </button>
            )}
          </div>
          {workshop && (
            <details className="training-bench-reference">
              <summary>Tezgâh referansı</summary>
              <img
                src={benchPhoto}
                alt="Antistatik mat üzerinde açık beyaz kasa, anakart, bellek, tornavida ve manyetik vida kabı"
                width={1100}
                height={733}
                loading="lazy"
                decoding="async"
              />
            </details>
          )}
        </div>

        {/* Right Control Station with Live Mission Guide + Progressive Tabs */}
        <aside className="panel training-drawer">
          {/* Contextual Active Stage Briefing */}
          <div className={'train-mission ' + (currentMission.done ? 'done' : '')} data-testid="training-mission-bar">
            <div className="train-mission-head">
              <span className="train-stage-badge">
                {currentMission.done ? 'TAMAMLANDI' : `AŞAMA ${currentMission.pageIndex + 1}/${MANUAL_PAGES.length}`}
              </span>
              <div className="row" style={{ gap: 4 }}>
                <button
                  type="button"
                  className="subtle train-mini-btn"
                  title="Bu aşamanın bölgesine kamerayı odakla"
                  onClick={() => frontStage ? showFrontPanel() : focusCamera(
                    currentMission.pageIndex === 1 && !state.partsInstalled.board && !boardHeld
                      ? BOARD_PICKUP_CAMERA : currentMission.camera
                  )}
                >
                  <Icon k="eye" size={12} />
                  <span>Odakla</span>
                </button>
                {currentMission.done ? (
                  <button
                    type="button"
                    className="primary train-mini-btn"
                    onClick={() => setBiosOpen(true)}
                  >
                    BIOS
                  </button>
                ) : (
                  <button
                    type="button"
                    className="subtle train-mini-btn"
                    title="Bu aşamanın kılavuz sayfasını aç"
                    onClick={openBooklet}
                  >
                    <Icon k="book" size={12} />
                    <span>Kılavuz</span>
                  </button>
                )}
              </div>
            </div>
            <strong>{currentMission.title}</strong>
            <p>{frontStage && frontDetail && selectedCableDef?.category === 'front'
              ? `${selectedCableDef.shortLabel} fişini ${getHeaderDef(selectedCableDef.targetHeaderId).label} çiftine tak.`
              : currentMission.nextStep}</p>
          </div>

          <div className="drawer-tabs" role="tablist" aria-label="Montaj aşamaları">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'parts'}
              className={tab === 'parts' ? 'active' : ''}
              data-testid="tab-parts"
              onClick={() => {
                if (frontDetail) focusCamera(CAMERA_INTERIOR)
                setSelectedCableId(null)
                setTab('parts')
              }}
            >
              1. Parçalar ({partsDone}/9)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'screws'}
              className={tab === 'screws' ? 'active' : ''}
              data-testid="tab-screws"
              onClick={() => {
                setPasteModeActive(false)
                setSelectedCableId(null)
                if (frontDetail) focusCamera(CAMERA_INTERIOR)
                setTab('screws')
              }}
            >
              2. Vidalar ({screwsDone}/{SCREWS.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'cables'}
              className={tab === 'cables' ? 'active' : ''}
              data-testid="tab-cables"
              onClick={() => {
                setPasteModeActive(false)
                setAlignedScrewId(null)
                if (frontStage || cableFilter === 'front') showFrontPanel()
                else if (caseStage || cableFilter === 'case') focusCamera(CASE_IO_VIEW)
                else if (loosePower) focusCamera(PSU_CABLE_VIEW)
                setTab('cables')
              }}
            >
              3. Kablolar ({cablesDone}/{CABLES.length})
            </button>
          </div>

          {tab === 'parts' && (
            <div className="drawer-section">
              {/* Single-row Chassis Side Panel Access Control */}
              <div className="train-panel-bar">
                <div className="row" style={{ gap: 8 }}>
                  <Icon k="layers" size={14} />
                  <span>Yan Cam Kapak: <b>{state.sidePanelOpen ? 'Açık' : 'Kapalı'}</b></span>
                </div>
                <button
                  type="button"
                  className={state.sidePanelOpen ? 'subtle' : 'primary'}
                  data-testid="act-side-panel"
                  onClick={handleSidePanel}
                >
                  {state.sidePanelOpen ? 'Kapat' : 'Kapağı Aç'}
                </button>
              </div>

              <div className="part-cards">
                {TRAINING_PARTS.map((p) => {
                  const installed = state.partsInstalled[p.id]
                  const screws = getScrewsForPart(p.id)
                  const securedCount = screws.filter(
                    (s) => isScrewSecured(state.screws[s.id])
                  ).length
                  const needsScrews = installed && screws.length > 0 && securedCount < screws.length
                  const prepControls = renderPartPrepControls(p.id, installed)
                  return (
                    <div
                      key={p.id}
                    draggable={!installed && p.id !== 'board'}
                      onDragStart={(e) => {
                      if (installed || p.id === 'board') return
                        e.dataTransfer.setData('text/plain', `part:${p.id}`)
                        e.dataTransfer.effectAllowed = 'move'
                        setDraggedItem({ kind: 'part', partId: p.id })
                      }}
                      onDragEnd={() => setDraggedItem(null)}
                      className={
                        'train-card train-part-card ' +
                        (installed ? 'installed ' : 'draggable-card ') +
                        (draggedItem?.kind === 'part' && draggedItem.partId === p.id ? 'selected' : '')
                      }
                    >
                      <div className="train-card-top">
                        {workshop && (
                          <img
                            className="training-part-photo"
                            src={partPhotos[p.id]}
                            alt=""
                            width={64}
                            height={44}
                            loading="lazy"
                            decoding="async"
                            draggable={false}
                          />
                        )}
                        <div className="train-card-info">
                          <b>{p.name}</b>
                          <small>{p.spec}</small>
                        </div>
                        <div className="train-card-actions">
                          {!installed ? (
                            <button
                              type="button"
                              className="buy"
                              data-testid={`install-${p.id}`}
                          disabled={p.id === 'board' && boardHeld && !sceneUnavailable}
                              onClick={() => mountPart(p.id)}
                            >
                          {p.id === 'board' && !sceneUnavailable ? (boardHeld ? 'Elde' : 'Anakartı tut') : 'Tak'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="subtle"
                              data-testid={`remove-${p.id}`}
                              onClick={() =>
                                runAction((s) => removeTrainingPart(s, p.id), `${p.name} masaya geri alındı.`, 'remove')
                              }
                            >
                              Çıkar
                            </button>
                          )}
                        </div>
                      </div>

                      {prepControls}

                      {screws.length > 0 && installed && (
                        <div className="train-screw-inline">
                          <small className={securedCount === screws.length ? 'text-good' : 'text-warn'}>
                            Vidalar: {securedCount}/{screws.length}
                          </small>
                          {needsScrews && (
                            <button
                              type="button"
                              className="subtle train-mini-btn"
                              onClick={() => {
                                setPasteModeActive(false)
                                setTab('screws')
                              }}
                            >
                              <Icon k="wrench" size={11} />
                              <span>Vidala</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {tab === 'screws' && (
            <div className="drawer-section">
              <div className="tool-toggle-box">
                <div>
                  <b>Yıldız Tornavida</b>
                  <small>Vidayı sık ve oturduğu anda bırak. Yalama olan vidayı hizalayıp değiştir.</small>
                </div>
                <button
                  type="button"
                  className={screwdriverMode ? 'primary' : 'secondary'}
                  data-testid="toggle-screwdriver"
                  onClick={() => {
                    const next = !screwdriverMode
                    setScrewdriverMode(next)
                    if (!next) {
                      setAlignedScrewId(null)
                      setHoldingScrewMode(null)
                    }
                    playSound('click', settings)
                  }}
                >
                  <Icon k="wrench" size={13} />
                  <span>{screwdriverMode ? 'Elde' : 'Al'}</span>
                </button>
              </div>

              {screwPartition.pending.length === 0 && screwPartition.secured.length === 0 && (
                <div className="train-empty-note">
                  Henüz vidalanacak parça takılı değil. Önce <b>1. Parçalar</b> sekmesinden bir parça yerleştir.
                </div>
              )}

              <div className="screw-groups">
                {[...screwPartition.pending, ...screwPartition.secured].map((partId) => {
                  const list = getScrewsForPart(partId)
                  const doneCount = list.filter((s) => isScrewSecured(state.screws[s.id])).length
                  const allDone = doneCount === list.length
                  return (
                    <div key={partId} className={'screw-group ' + (allDone ? 'is-secured' : '')}>
                      <div className="row">
                        <b>{getPartDef(partId).name}</b>
                        <span className={'screw-count-tag ' + (allDone ? 'good' : 'warn')}>
                          {doneCount}/{list.length}
                        </span>
                      </div>
                      {partId === 'cooler' && !allDone && expectedCoolerScrewId && (
                        <small className="screw-order-hint">
                          Çapraz sıra (1→2→3→4) · Sıradaki: <b>{getScrewDef(expectedCoolerScrewId).label}</b>
                        </small>
                      )}
                      {list.map((sc) => {
                        const st = state.screws[sc.id]
                        const pct = Math.floor(st.progress * 100)
                        const isNextCooler = partId === 'cooler' && expectedCoolerScrewId === sc.id
                        return (
                          <div
                            key={sc.id}
                            className={
                              'screw-row ' +
                              (alignedScrewId === sc.id ? 'aligned ' : '') +
                              (isNextCooler ? 'next-expected' : '')
                            }
                          >
                            <div>
                              <span>{sc.label}</span>
                              <small>
                                {!st.placed
                                  ? 'Vida tepsisinde'
                                  : isScrewStripped(st)
                                  ? 'Yalama · Değiştir'
                                  : isScrewSecured(st)
                                  ? '✓ Sıkılı (%100)'
                                  : `Kısmen sıkılı (%${pct})`}
                              </small>
                            </div>
                            {!st.placed ? (
                              <button
                                type="button"
                                className="buy"
                                data-testid={`place-screw-${sc.id}`}
                                onClick={() => placeAndFocusScrew(sc.id)}
                              >
                                    {partId === 'board' ? 'Vidayı seç' : 'Deliğe Koy'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                className={alignedScrewId === sc.id ? 'primary' : 'secondary'}
                                data-testid={`align-screw-${sc.id}`}
                                onClick={() => {
                                  focusScrew(sc.id, true)
                                  playSound('click', settings)
                                }}
                              >
                                    {partId === 'board'
                                      ? (alignedScrewId === sc.id ? 'Seçili' : 'Vidayı seç')
                                      : (alignedScrewId === sc.id ? 'Hizalı' : 'Hizala')}
                              </button>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )
                })}
              </div>

              {screwPartition.uninstalled.length > 0 && (
                <div className="train-uninstalled-note">
                  <small>
                    Takılı olmayan parçalar:{' '}
                    {screwPartition.uninstalled
                      .map((pid) => {
                        const shortNames: Record<TrainingPartId, string> = {
                          board: 'Anakart',
                          cpu: 'İşlemci',
                          ram_a2: 'RAM A2',
                          ram_b2: 'RAM B2',
                          cooler: 'Soğutucu',
                          ssd: 'SSD',
                          hdd: 'HDD',
                          gpu: 'Ekran Kartı',
                          psu: 'PSU',
                        }
                        return shortNames[pid]
                      })
                      .join(', ')}
                  </small>
                </div>
              )}
            </div>
          )}

          {tab === 'cables' && (
            <div className="drawer-section">
              <div className="cable-filters" role="group" aria-label="Kablo kategorileri">
                {(
                  [
                    ['all', 'Tümü'],
                    ['front', 'Ön Panel'],
                    ['case', 'Kasa'],
                    ['power', 'Güç'],
                    ['drive', 'Disk'],
                    ['fan', 'Fan'],
                  ] as const
                ).map(([key, label]) => {
                  const cnt = cableCategoryCounts[key]
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={cableFilter === key}
                      className={
                        (cableFilter === key ? 'active ' : '') +
                        (cnt.done === cnt.total ? 'cat-done' : '')
                      }
                      onClick={() => {
                        if (key === 'front') showFrontPanel()
                        else {
                          if (key === 'case') focusCamera(CASE_IO_VIEW)
                          else if (frontDetail || caseDetail) focusCamera(loosePower ? PSU_CABLE_VIEW : CAMERA_INTERIOR)
                          setCableFilter(key)
                        }
                      }}
                    >
                      {label} <span>{cnt.done}/{cnt.total}</span>
                    </button>
                  )
                })}
              </div>

              {selectedCableId && selectedCableDef && !frontDetail && (
                <div className="target-picker" data-testid="header-picker">
                  <div className="row">
                    <b>Hedef Başlık: {selectedCableDef.shortLabel}</b>
                    <div className="row" style={{ gap: 4 }}>
                      <button
                        type="button"
                        className="subtle train-mini-btn"
                        onClick={() => setShowAllHeaders((v) => !v)}
                      >
                        {showAllHeaders ? 'İlgili' : 'Tümü'}
                      </button>
                      <button
                        type="button"
                        className="subtle train-mini-btn"
                        onClick={() => {
                          setSelectedCableId(null)
                          setShowAllHeaders(false)
                        }}
                      >
                        İptal
                      </button>
                    </div>
                  </div>
                  <small>{sceneUnavailable ? 'Bağlamak için aşağıdaki yuvayı seç.' : '3D sahnedeki başlığa veya aşağıdaki yuvaya tıkla:'}</small>
                  <div className="header-btn-grid">
                    {pickerHeaders.map((h) => {
                      const alreadyConnected = CABLES.some(
                        (cDef) => cDef.targetHeaderId === h.id && state.cables[cDef.id].connected
                      )
                      const partMissing = Boolean(h.requiresPart && !state.partsInstalled[h.requiresPart])
                      return (
                        <button
                          key={h.id}
                          type="button"
                          className="subtle"
                          data-testid={`target-header-${h.id}`}
                          disabled={alreadyConnected || partMissing}
                          onClick={() => {
                            if (
                              runAction(
                                (s) => connectCable(s, selectedCableId, h.id),
                                `${selectedCableDef.label} bağlandı!${
                                  !selectedCableDef.requiresPolarity && selectedCableDef.category === 'front'
                                    ? ' (Anahtar kablosunda polarite aranmaz)'
                                    : ''
                                }`,
                                'mount'
                              )
                            ) {
                              setSelectedCableId(null)
                              setShowAllHeaders(false)
                            }
                          }}
                        >
                          {alreadyConnected ? `✓ ${h.label}` : partMissing ? `${h.label} (Parça yok)` : h.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              <small className="drag-tip">{sceneUnavailable
                ? 'Fişi seç ve hedef yuvaya tıkla. LED’lerde + ve − yönünü kontrol et.'
                : frontDetail
                ? 'LED fişlerinde + solda, − sağda olmalı. İki anahtar fişini de her iki yönde takabilirsin.'
                : caseDetail
                ? 'Sarkan fişi tut ve vurgulanan sokete sürükle. R ile yönünü çevir, Esc ile bırakmadan iptal et.'
                : loosePower
                ? 'PSU’dan sarkan ucu tut, işaretli sokete sürükle ve “Bırak” yazınca bırak. Esc ile iptal edebilirsin.'
                : 'Kabloyu 3D başlık etiketine sürükle veya seçip hedef yuvaya tıkla.'}</small>
              <div className="cable-list">
                {filteredCables.map((c) => {
                  const connected = state.cables[c.id].connected
                  const pol = state.cablePolarity[c.id]
                  const isSel = selectedCableId === c.id
                  return (
                    <div
                      key={c.id}
                      draggable={!connected && (!isCaseCable(c.id) || sceneUnavailable)}
                      onDragStart={(e) => {
                        if (connected || (isCaseCable(c.id) && !sceneUnavailable)) return
                        if (c.category === 'front' && !frontDetail) focusCamera(JFP1_CAMERA)
                        e.dataTransfer.setData('text/plain', `cable:${c.id}`)
                        e.dataTransfer.effectAllowed = 'move'
                        setDraggedItem({ kind: 'cable', cableId: c.id })
                      }}
                      onDragEnd={() => setDraggedItem(null)}
                      className={
                        'train-card ' +
                        (connected ? 'installed ' : 'draggable-card ') +
                        (isSel ? 'selected' : '')
                      }
                    >
                      <div>
                        <b style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span className="color-dot" style={{ background: c.color }} />
                          {c.label}
                        </b>
                        <small>{c.targetDesc}</small>
                        {c.requiresPolarity ? (
                          <button
                            type="button"
                            className={'pol-btn ' + (pol === 'reversed' ? 'bad' : '')}
                            data-testid={`polarity-${c.id}`}
                            disabled={connected}
                            onClick={() =>
                              runAction(
                                (s) => toggleCablePolarity(s, c.id),
                                `${c.shortLabel} polaritesi ${pol === 'normal' ? 'Ters (−/+)' : 'Düz (+/−)'} olarak çevrildi.`,
                                'click'
                              )
                            }
                          >
                            Polarite: {pol === 'normal' ? '+ Sol / − Sağ (Düz)' : '− Sol / + Sağ (Ters!)'}
                          </button>
                        ) : c.category === 'front' ? (
                          <small className="polarity-exempt-note">Anahtar kablosunda polarite aranmaz</small>
                        ) : null}
                      </div>

                      {connected ? (
                        <button
                          type="button"
                          className="subtle"
                          data-testid={`disconnect-${c.id}`}
                          onClick={() =>
                            runAction((s) => disconnectCable(s, c.id), `${c.label} çıkarıldı.`, 'remove')
                          }
                        >
                          Çıkar
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={isSel ? 'primary' : 'buy'}
                          data-testid={`select-cable-${c.id}`}
                          onClick={() => {
                            setSelectedCableId(isSel ? null : c.id)
                            setShowAllHeaders(false)
                            const camIdx =
                              c.category === 'front'
                                ? 6
                                : c.category === 'case'
                                ? 9
                                : c.category === 'power'
                                ? 10
                                : 11
                            focusCamera(isPsuCable(c.id) ? PSU_CABLE_VIEW : MANUAL_PAGES[camIdx].camera)
                          }}
                        >
                          {isSel ? 'Seçildi' : 'Seç'}
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </aside>
      </div>

      {heldPart && (
        <PartInspection
          part={heldPart}
          initialAngle={inspectionAngle(state, heldPart)}
          workshop={workshop}
          onCancel={() => setHeldPart(null)}
          onConfirm={(angle) => {
            const saved = runAction(
              (s) => confirmOrientation(s, heldPart, angle),
              heldPart === 'cpu' ? 'İşlemci yönü kaydedildi.' : 'PSU fan yönü kaydedildi.'
            )
            if (saved) setHeldPart(null)
          }}
        />
      )}

      <BiosOverlay
          open={biosOpen && !confirmReset}
        state={state}
        onClose={() => setBiosOpen(false)}
          onReset={() => setConfirmReset(true)}
        onBackMenu={onBackMenu}
      />
        <Modal
          open={confirmReset}
          labelledBy="training-reset-title"
          onClose={() => { if (!resetting.current) setConfirmReset(false) }}
        >
          <h2 id="training-reset-title">Montaj eğitimini sıfırla</h2>
          <p>Mevcut montaj ilerlemesi silinecek ve eğitim ilk adımdan başlayacak.</p>
          <div className="actions">
            <button type="button" className="subtle" data-autofocus
              onClick={() => { if (!resetting.current) setConfirmReset(false) }}>
              Vazgeç
            </button>
            <button type="button" className="danger" data-testid="confirm-reset-training" onClick={async () => {
              if (!await tryResetTraining()) return
              setTab('parts')
              setCableFilter('all')
              setSelectedCableId(null)
              setShowAllHeaders(false)
              setDraggedItem(null)
              setBoardHeld(false)
              setScrewdriverMode(false)
              focusCamera(CAMERA_GENERAL)
              setDiagnostics([])
              setDiagStageSummary('')
              setBiosOpen(false)
              setConfirmReset(false)
              notify('3D Montaj Eğitimi sıfırlandı.', false)
            }}>
              Evet, Sıfırla
            </button>
          </div>
        </Modal>
    </div>
    {bookletPage !== null && <TrainingManual state={state} initialPage={bookletPage} onClose={closeBooklet} />}
    </>
  )
}

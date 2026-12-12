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
import { usePerfCommitCounter } from '../sceneUtils'
import { playSound } from '../sound'
import { type Settings, type ThemeId } from '../storage'
import { BiosOverlay } from './BiosOverlay'
import { TrainingManual } from './TrainingManual'
import { TrainingScene, type TrainingClickEvent, type TrainingDragItem } from './TrainingScene'
import {
  CABLES,
  HEADERS,
  MANUAL_PAGES,
  SCREWS,
  TRAINING_PARTS,
  getCableDef,
  getHeaderDef,
  getPartDef,
  getScrewDef,
  type CableId,
  type CameraPreset,
  type ScrewId,
  type TrainingPartId,
} from './trainingData'
import {
  aimPaste,
  alignMotherboard,
  alignRamNotch,
  cleanPaste,
  connectCable,
  diagnosePowerStage,
  disconnectCable,
  evaluatePaste,
  flipPsuFan,
  getScrewsForPart,
  installTrainingPart,
  manualPageChecks,
  nextCoolerScrew,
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
  type DiagnosticIssue,
  type TrainingState,
} from './trainingEngine'
import { loadTraining, resetTraining, saveTraining } from './trainingStorage'
import './trainingWorkshop.css'

type DrawerTab = 'parts' | 'screws' | 'cables'
type TrainingAppearance = 'workshop' | 'classic'

const APPEARANCE_KEY = 'kasa-acik.training.appearance'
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
const CAMERA_JFP1: CameraPreset = { pos: [0.1, -0.46, 1.48], target: [0.1, -0.49, -0.3] }

export function TrainingView({
  settings,
  onBackMenu,
  onToggleSound,
  onOpenSettings,
  notify,
}: {
  settings: Settings
  onBackMenu: () => void
  onToggleSound?: () => void
  onOpenSettings?: () => void
  notify: (msg: string, bad?: boolean) => void
  theme?: ThemeId
  onChangeTheme?: (t: ThemeId) => void
}) {
  usePerfCommitCounter('train')
  const [state, setState] = useState<TrainingState>(loadTraining)
  const [appearance, setAppearance] = useState(loadAppearance)
  const workshop = appearance === 'workshop'
  const liveState = useRef(state)
  liveState.current = state

  const [tab, setTab] = useState<DrawerTab>('parts')
  const [manualOpen, setManualOpen] = useState(false)
  const [screwdriverMode, setScrewdriverMode] = useState(false)
  const [alignedScrewId, setAlignedScrewId] = useState<ScrewId | null>(null)
  const [holdingScrewMode, setHoldingScrewMode] = useState<'tighten' | 'loosen' | null>(null)

  const [pasteModeActive, setPasteModeActive] = useState(false)
  const [holdingPaste, setHoldingPaste] = useState(false)

  const [selectedCableId, setSelectedCableId] = useState<CableId | null>(null)
  const [showAllHeaders, setShowAllHeaders] = useState(false)
  const [draggedItem, setDraggedItem] = useState<TrainingDragItem | null>(null)
  const [cableFilter, setCableFilter] = useState<'all' | 'front' | 'case' | 'power' | 'drive' | 'fan'>('all')
  const [cameraFocus, setCameraFocus] = useState<{ preset: CameraPreset; seq: number } | null>(null)
  const [diagnostics, setDiagnostics] = useState<DiagnosticIssue[]>([])
  const [diagStageSummary, setDiagStageSummary] = useState('')
  const [biosOpen, setBiosOpen] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const isHoldingRef = useRef(false)
  isHoldingRef.current = Boolean(holdingScrewMode || holdingPaste)

  const commit = useCallback((next: TrainingState, saveNow = true) => {
    liveState.current = next
    setState(next)
    if (saveNow) saveTraining(next)
  }, [])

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

  const focusCamera = useCallback((preset: CameraPreset) => {
    setAlignedScrewId(null)
    setHoldingScrewMode(null)
    setPasteModeActive(false)
    setHoldingPaste(false)
    setCameraFocus((prev) => ({ preset, seq: (prev?.seq ?? 0) + 1 }))
  }, [])

  const handleSidePanel = useCallback(() => {
    if (
      runAction(
        toggleSidePanel,
        liveState.current.sidePanelOpen ? 'Yan kapak kapatıldı.' : 'Yan cam kapak açıldı.',
        'mount'
      )
    ) {
      setAlignedScrewId(null)
      setHoldingScrewMode(null)
      setPasteModeActive(false)
      setHoldingPaste(false)
    }
  }, [runAction])

  const focusScrew = useCallback((id: ScrewId, align: boolean) => {
    const { pos: [x, y, z], normal: [nx, , nz] } = getScrewDef(id)
    const distance = 1.24
    focusCamera({
      pos: [x + nx * distance + nz * 0.27, y + 0.21, z + nz * distance - nx * 0.30],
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
    const stopAllHolds = () => {
      if (!isHoldingRef.current) return
      isHoldingRef.current = false
      setHoldingScrewMode(null)
      setHoldingPaste(false)
      saveTraining(liveState.current)
    }
    window.addEventListener('pointerup', stopAllHolds)
    window.addEventListener('pointercancel', stopAllHolds)
    window.addEventListener('blur', stopAllHolds)
    return () => {
      window.removeEventListener('pointerup', stopAllHolds)
      window.removeEventListener('pointercancel', stopAllHolds)
      window.removeEventListener('blur', stopAllHolds)
    }
  }, [])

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
        commit(next, false)

        if (now - lastTickSound >= 145) {
          lastTickSound = now
          playSound('screwTick', settings)
        }

        if (!next.screws[alignedScrewId].placed) {
          saveTraining(next)
          setHoldingScrewMode(null)
          setAlignedScrewId(null)
          playSound('remove', settings)
          notify(`${getScrewDef(alignedScrewId).label} tamamen söküldü ve vida tepsisine döndü.`, false)
          return
        }
        if (next.screws[alignedScrewId].progress >= 1 && prev.screws[alignedScrewId].progress < 1) {
          saveTraining(next)
          setHoldingScrewMode(null)
          playSound('mount', settings)
          notify(`${getScrewDef(alignedScrewId).label} yüzeye tamamen oturdu (%100).`, false)
          return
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
      saveTraining(liveState.current)
    }
  }, [holdingScrewMode, alignedScrewId, commit, notify, settings])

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
          saveTraining(next)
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
      saveTraining(liveState.current)
    }
  }, [holdingPaste, pasteModeActive, commit, notify, settings])

  // Escape cancels screwdriver alignment, paste close-up mode, selected cable, diagnostics, or open manual
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return
      if (e.key === 'Escape') {
        setAlignedScrewId(null)
        setHoldingScrewMode(null)
        setPasteModeActive(false)
        setHoldingPaste(false)
        setSelectedCableId(null)
        setManualOpen(false)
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
  }, [])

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
      setManualOpen(false)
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
        setTab('cables')
        playSound('click', settings)
      } else if (ev.type === 'tablePart') {
        const part = getPartDef(ev.partId)
        runAction((s) => installTrainingPart(s, ev.partId), `${part.name} kasaya yerleştirildi.`, 'mount')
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
    [alignedScrewId, focusScrew, handlePowerPress, notify, openPasteMode, placeAndFocusScrew, runAction, selectedCableId, settings]
  )

  const partsDone = TRAINING_PARTS.filter((p) => state.partsInstalled[p.id]).length
  const screwsDone = SCREWS.filter((s) => state.screws[s.id].placed && state.screws[s.id].progress >= 1).length
  const cablesDone = CABLES.filter((c) => state.cables[c.id].connected).length

  const alignedScrewDef = alignedScrewId ? getScrewDef(alignedScrewId) : null
  const alignedScrewStatus = alignedScrewId ? state.screws[alignedScrewId] : null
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
      const list = getScrewsForPart(pid)
      const allDone = list.every((s) => state.screws[s.id].placed && state.screws[s.id].progress >= 1)
      if (allDone) secured.push(pid)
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
  const showCableLabels = tab === 'cables' || Boolean(selectedCableId)

  const selectedCableDef = selectedCableId ? getCableDef(selectedCableId) : null
  const pickerHeaders = useMemo(() => {
    if (!selectedCableDef) return []
    if (showAllHeaders) return HEADERS
    return HEADERS.filter((h) => h.category === selectedCableDef.category)
  }, [selectedCableDef, showAllHeaders])

  const renderPartPrepControls = (partId: TrainingPartId, installed: boolean) => {
    if (partId === 'board' && !installed) {
      return (
        <div className="train-prep-row">
          <button
            type="button"
            className={state.boardAligned ? 'secondary' : 'subtle'}
            data-testid="act-align-board"
            disabled={state.boardAligned}
            onClick={() =>
              runAction(alignMotherboard, 'Anakart delikleri 6 kasa yükselticisiyle hizalandı.', 'click')
            }
          >
            {state.boardAligned ? '✓ Yükselticiler Hizalı' : 'Delikleri Hizala'}
          </button>
        </div>
      )
    }

    if (partId === 'cpu' && !state.partsInstalled.cooler) {
      return (
        <div className="train-prep-row">
          <button
            type="button"
            className={state.cpuLeverOpen ? (installed ? 'primary' : 'secondary') : 'subtle'}
            data-testid="act-cpu-lever"
            onClick={() =>
              runAction(
                toggleCpuLever,
                state.cpuLeverOpen ? 'CPU soket mandalı kapatıldı.' : 'CPU soket mandalı açıldı.',
                'click'
              )
            }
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
            onClick={() =>
              runAction(
                (s) => toggleRamLatch(s, 'ram_a2'),
                state.ramLatchesOpen.ram_a2 ? 'DIMM A2 çentikleri kapatıldı.' : 'DIMM A2 çentikleri açıldı!',
                'click'
              )
            }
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
            onClick={() =>
              runAction(
                (s) => toggleRamLatch(s, 'ram_b2'),
                state.ramLatchesOpen.ram_b2 ? 'DIMM B2 çentikleri kapatıldı.' : 'DIMM B2 çentikleri açıldı!',
                'click'
              )
            }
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
            onClick={() =>
              runAction(
                togglePcieLatch,
                state.pcieLatchOpen ? 'PCIe x16 çentiği kapatıldı.' : 'PCIe x16 kilitleme çentiği açıldı!',
                'click'
              )
            }
          >
            {state.pcieLatchOpen ? '✓ PCIe Çentiği Açık' : 'PCIe Çentiğini Aç'}
          </button>
        </div>
      )
    }

    if (partId === 'psu' && !installed) {
      return (
        <div className="train-prep-row">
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
    <div className="training-shell" data-appearance={appearance}>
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
            onClick={() => {
              setManualOpen((v) => !v)
              if (!manualOpen) setDiagnostics([])
            }}
          >
            <Icon k="book" size={14} />
            <span>Kılavuz ({state.manualPage + 1}/{MANUAL_PAGES.length})</span>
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
          {confirmReset ? (
            <div className="row" style={{ gap: 6 }}>
              <button
                type="button"
                className="danger"
                data-testid="confirm-reset-training"
                onClick={() => {
                  const fresh = resetTraining()
                  commit(fresh, true)
                  setAlignedScrewId(null)
                  setPasteModeActive(false)
                  setSelectedCableId(null)
                  setDiagnostics([])
                  setBiosOpen(false)
                  setConfirmReset(false)
                  notify('3D Montaj Eğitimi sıfırlandı.', false)
                }}
              >
                Evet, Sıfırla
              </button>
              <button type="button" className="subtle" onClick={() => setConfirmReset(false)}>
                Vazgeç
              </button>
            </div>
          ) : (
            <button type="button" className="subtle" onClick={() => setConfirmReset(true)}>
              Sıfırla
            </button>
          )}
        </div>
      </div>

      <div className="training-grid">
        <div className="training-stage">
          <div className="training-canvas-wrap">
            <TrainingScene
              workshop={workshop}
              state={state}
              settings={settings}
              screwdriverMode={screwdriverMode}
              alignedScrewId={alignedScrewId}
              pasteModeActive={pasteModeActive}
              draggedItem={draggedItem}
              selectedCableId={selectedCableId}
              showCableLabels={showCableLabels}
              cameraFocus={cameraFocus}
              onSceneClick={handleSceneClick}
              onDropPart={(partId) => {
                setDraggedItem(null)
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
                }
              }}
              onDropCableOnHeader={(cableId, headerId) => {
                setDraggedItem(null)
                const cDef = getCableDef(cableId)
                if (
                  runAction(
                    (s) => connectCable(s, cableId, headerId),
                    `${cDef.label} sürüklenerek bağlandı!${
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
              onClearFocus={() => setCameraFocus(null)}
              onScrewPointerDown={(mode) => setHoldingScrewMode(mode)}
              onScrewPointerStop={() => setHoldingScrewMode(null)}
              onPastePointerDown={() => setHoldingPaste(true)}
              onPastePointerStop={() => setHoldingPaste(false)}
            />

            <div className="viewport-head">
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
                  onClick={() => focusCamera(CAMERA_JFP1)}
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
                className="screw-hud"
                data-testid="screw-hud"
                onContextMenu={(e) => e.preventDefault()}
              >
                <div className="row">
                  <div>
                    <small>{alignedScrewDef.location}</small>
                    <b>{alignedScrewDef.label}</b>
                  </div>
                  <span className="pill" data-testid="screw-progress">
                    %{Math.round(alignedScrewStatus.progress * 100)}
                  </span>
                </div>

                <div className="meter">
                  <div style={{ width: `${Math.round(alignedScrewStatus.progress * 100)}%` }} />
                </div>

                <div className="screw-hints">
                  <span><b>Sol tık / Space-Enter:</b> Sık</span>
                  <span><b>Sağ tık basılı:</b> Sök</span>
                </div>

                <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                  <button
                    type="button"
                    className="primary"
                    data-testid="screw-hold-tighten"
                    disabled={alignedScrewStatus.progress >= 1}
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                      e.preventDefault()
                      setHoldingScrewMode('tighten')
                    }}
                    onPointerUp={() => setHoldingScrewMode(null)}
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
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                      e.preventDefault()
                      setHoldingScrewMode('loosen')
                    }}
                    onPointerUp={() => setHoldingScrewMode(null)}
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

            <TrainingManual
              state={state}
              open={manualOpen}
              suppressed={Boolean(alignedScrewId || pasteModeActive || diagnostics.length > 0)}
              onToggleOpen={() => setManualOpen((v) => !v)}
              onChangePage={(idx) => commit({ ...liveState.current, manualPage: idx })}
              onShowSlot={focusCamera}
            />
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
                  onClick={() => focusCamera(currentMission.camera)}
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
                    onClick={() => {
                      commit({ ...liveState.current, manualPage: currentMission.pageIndex })
                      setDiagnostics([])
                      setManualOpen(true)
                    }}
                  >
                    <Icon k="book" size={12} />
                    <span>Kılavuz</span>
                  </button>
                )}
              </div>
            </div>
            <strong>{currentMission.title}</strong>
            <p>{currentMission.nextStep}</p>
          </div>

          <div className="drawer-tabs" role="tablist" aria-label="Montaj aşamaları">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'parts'}
              className={tab === 'parts' ? 'active' : ''}
              data-testid="tab-parts"
              onClick={() => setTab('parts')}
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
                setTab('cables')
              }}
            >
              3. Kablolar ({cablesDone}/15)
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
                    (s) => state.screws[s.id].placed && state.screws[s.id].progress >= 1
                  ).length
                  const needsScrews = installed && screws.length > 0 && securedCount < screws.length
                  const prepControls = renderPartPrepControls(p.id, installed)
                  return (
                    <div
                      key={p.id}
                      draggable={!installed}
                      onDragStart={(e) => {
                        if (installed) return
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
                              onClick={() => {
                                if (
                                  runAction(
                                    (s) => installTrainingPart(s, p.id),
                                    p.id === 'ram_a2' || p.id === 'ram_b2'
                                      ? `${p.name} yerleştirildi ve yuva çentikleri kilitlendi!`
                                      : p.id === 'gpu'
                                      ? `${p.name} PCIe x16 yuvasına oturdu ve çentik kilitlendi!`
                                      : `${p.name} yerleştirildi.`,
                                    'mount'
                                  )
                                ) {
                                  if (p.id === 'cooler') setPasteModeActive(false)
                                }
                              }}
                            >
                              Tak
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
                  <small>Vidayı deliğe koy, tornavidayı hizala ve basılı tut.</small>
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
                  const doneCount = list.filter((s) => state.screws[s.id].placed && state.screws[s.id].progress >= 1).length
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
                        const pct = Math.round(st.progress * 100)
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
                                  : pct >= 100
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
                                Deliğe Koy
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
                                {alignedScrewId === sc.id ? 'Hizalı' : 'Hizala'}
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
                      onClick={() => setCableFilter(key)}
                    >
                      {label} <span>{cnt.done}/{cnt.total}</span>
                    </button>
                  )
                })}
              </div>

              {selectedCableId && selectedCableDef && (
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
                  <small>3D sahnedeki başlığa veya aşağıdaki yuvaya tıkla:</small>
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

              <small className="drag-tip">Kabloyu 3D başlık etiketine sürükle veya seçip hedef yuvaya tıkla.</small>
              <div className="cable-list">
                {filteredCables.map((c) => {
                  const connected = state.cables[c.id].connected
                  const pol = state.cablePolarity[c.id]
                  const isSel = selectedCableId === c.id
                  return (
                    <div
                      key={c.id}
                      draggable={!connected}
                      onDragStart={(e) => {
                        if (connected) return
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
                                ? 8
                                : c.category === 'case'
                                ? 9
                                : c.category === 'power'
                                ? 10
                                : 11
                            focusCamera(MANUAL_PAGES[camIdx].camera)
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

      <BiosOverlay
        open={biosOpen}
        state={state}
        onClose={() => setBiosOpen(false)}
        onReset={() => {
          const fresh = resetTraining()
          commit(fresh, true)
          setBiosOpen(false)
          setDiagnostics([])
          setAlignedScrewId(null)
          setPasteModeActive(false)
          setSelectedCableId(null)
        }}
        onBackMenu={onBackMenu}
      />
    </div>
  )
}

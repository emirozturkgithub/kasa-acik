import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  categoryLabels,
  fmt,
  labels,
  parts,
  ramSlots,
  slotCategory,
  slots,
  sockets,
  type Slot,
} from './catalog'
import {
  activeOrder, performanceRules,
  analyzeRam,
  evaluateBuild,
  evaluatePowerState,
  isBuildCompatibleWithPart,
  issue,
  meetsOrderRamPlacement,
  missingSlots,
  orderNeedsA2B2,
  type Action,
  type Build,
  type Game,
} from './game'
import {
  createThermalPasteModel,
  disposeModel,
  dropZones,
  marker,
  model,
  mount,
} from './models'
import {
  collectAnimatedNodes,
  isPerfOverlayEnabled,
  PerfBadge,
  PerfProbe,
  usePageVisible,
  type AnimatedNodes,
  type PerfSnapshot,
} from './sceneUtils'
import { getGraphicsConfig, type GraphicsPresetConfig, type Settings } from './storage'
import { Icon } from './components/Icons'
import Illustration from './Illustration'

type Pins = Partial<Record<Slot, HTMLButtonElement | null>>
type RaycastSlotFn = (clientX: number, clientY: number, partId: string) => Slot | null
type CameraPresetKey = 'front' | 'rear' | 'closeup'

interface WorkbenchCameraTarget {
  pos: [number, number, number]
  target: [number, number, number]
}

const CAMERA_PRESETS: Record<CameraPresetKey, WorkbenchCameraTarget> = {
  front: { pos: [3.4, 2.05, 6.9], target: [0, -0.1, 0] },
  rear: { pos: [-4.2, -0.35, 1.35], target: [-0.95, -0.65, 0] },
  closeup: { pos: [0.35, 0.72, 3.25], target: [-0.25, 0.48, -0.18] },
}

interface CachedSlotEntry {
  partId: string
  group: T.Group
  anim: AnimatedNodes
}

function visible(slot: Slot, b: Build): boolean {
  if (slot === 'case') return !b.case
  if (!b.case || b[slot]) return false
  if (slot === 'board' || slot === 'psu') return true
  if (!b.board) return false
  if (slot === 'cooler') return Boolean(b.cpu)
  return true
}

const DropZoneGuide = React.memo(function DropZoneGuide({
  slot,
  activePartId,
  hovered,
  compatible,
  sameCategory,
  meshRef,
  onHover,
  onClick,
}: {
  slot: Slot
  activePartId: string
  hovered: boolean
  compatible: boolean
  sameCategory: boolean
  meshRef: (el: T.Mesh | null) => void
  onHover: (slot: Slot | null) => void
  onClick: (slot: Slot) => void
}) {
  const zone = dropZones[slot]
  const boxGeo = useMemo(() => new T.BoxGeometry(...zone.size), [zone.size])
  const edgesGeo = useMemo(() => new T.EdgesGeometry(boxGeo), [boxGeo])

  useEffect(() => {
    return () => {
      boxGeo.dispose()
      edgesGeo.dispose()
    }
  }, [boxGeo, edgesGeo])

  const hasActivePart = Boolean(activePartId)
  const isIncompatibleMatch = hasActivePart && sameCategory && !compatible
  const color = isIncompatibleMatch
    ? '#f87171'
    : hovered && (!hasActivePart || compatible)
    ? '#6effef'
    : compatible
    ? '#52d896'
    : '#7393b0'
  const fillOpacity = isIncompatibleMatch
    ? hovered
      ? 0.28
      : 0.14
    : hovered
    ? compatible || !hasActivePart
      ? 0.34
      : 0.08
    : compatible
    ? 0.18
    : hasActivePart
    ? 0.02
    : 0.05
  const edgeOpacity = isIncompatibleMatch
    ? hovered
      ? 0.95
      : 0.65
    : hovered
    ? compatible || !hasActivePart
      ? 0.95
      : 0.3
    : compatible
    ? 0.72
    : hasActivePart
    ? 0.12
    : 0.25

  return (
    <group position={zone.pos}>
      <mesh
        ref={meshRef}
        geometry={boxGeo}
        userData={{ dropSlot: slot }}
        onPointerOver={(e) => {
          e.stopPropagation()
          onHover(slot)
        }}
        onPointerOut={(e) => {
          e.stopPropagation()
          onHover(null)
        }}
        onClick={(e) => {
          e.stopPropagation()
          onClick(slot)
        }}
      >
        <meshBasicMaterial color={color} transparent opacity={fillOpacity} depthWrite={false} />
      </mesh>
      <lineSegments geometry={edgesGeo}>
        <lineBasicMaterial color={color} transparent opacity={edgeOpacity} />
      </lineSegments>
    </group>
  )
})

interface SceneProps {
  active: boolean
  pageVisible: boolean
  game: Game
  gfx: GraphicsPresetConfig
  activePartId: string
  hoveredSlot: Slot | null
  poweredOn: boolean
  fanAnimations: boolean
  dragging: boolean
  cameraCmd: { preset: CameraPresetKey; seq: number }
  lastInstalled: { slot: Slot; at: number } | null
  pinSlots: Slot[]
  pins: React.MutableRefObject<Pins>
  raycastRef: React.MutableRefObject<RaycastSlotFn | null>
  perfEnabled: boolean
  onPerfSample: (snap: PerfSnapshot) => void
  onContextLost: () => void
  onInspectSlot: (slot: Slot | null) => void
  onHoverSlot: (slot: Slot | null) => void
  onDropZoneClick: (slot: Slot) => void
}

function Scene({
  active,
  pageVisible,
  game,
  gfx,
  activePartId,
  hoveredSlot,
  poweredOn,
  fanAnimations,
  dragging,
  cameraCmd,
  lastInstalled,
  pinSlots,
  pins,
  raycastRef,
  perfEnabled,
  onPerfSample,
  onContextLost,
  onInspectSlot,
  onHoverSlot,
  onDropZoneClick,
}: SceneProps) {
  const { camera, gl, size, invalidate } = useThree()
  const orbit = useRef<OrbitControls>()
  const point = useMemo(() => new T.Vector3(), [])
  const raycaster = useMemo(() => new T.Raycaster(), [])
  const ndc = useMemo(() => new T.Vector2(), [])
  const prevCoords = useRef<Partial<Record<Slot, [number, number]>>>({})
  const dropZoneRefs = useRef<Partial<Record<Slot, T.Mesh | null>>>({})
  const deskRef = useRef<T.Mesh>(null)

  // Persistent root group + incremental per-slot cache (only changed slots rebuild!)
  const pcRoot = useMemo(() => new T.Group(), [])
  const slotCacheRef = useRef<Partial<Record<Slot, CachedSlotEntry>>>({})
  const pasteGroupRef = useRef<T.Group | null>(null)
  const fansRef = useRef<T.Object3D[]>([])
  const rgbMatsRef = useRef<T.MeshStandardMaterial[]>([])

  // Camera damping & smooth preset lerp for demand-driven rendering
  const dampingRef = useRef(false)
  const prevCamPos = useRef(new T.Vector3())
  const prevTargetPos = useRef(new T.Vector3())
  const lerpRef = useRef<{ pos: T.Vector3; target: T.Vector3; active: boolean }>({
    pos: new T.Vector3(...CAMERA_PRESETS.front.pos),
    target: new T.Vector3(...CAMERA_PRESETS.front.target),
    active: false,
  })
  const firstMountRef = useRef(true)

  const openSlots = useMemo(() => slots.filter((s) => visible(s, game.build)), [game.build])
  const activePartCat = activePartId ? parts[activePartId]?.slot : undefined

  // Incremental slot sync: rebuilds ONLY the slot(s) that actually changed
  useEffect(() => {
    const cache = slotCacheRef.current
    for (const s of slots) {
      const wantId = game.build[s]
      const existing = cache[s]
      if (existing && existing.partId === wantId) continue
      if (existing) {
        pcRoot.remove(existing.group)
        disposeModel(existing.group)
        delete cache[s]
      }
      if (wantId) {
        const grp = model(s, wantId, true)
        grp.position.set(...mount[s])
        pcRoot.add(grp)
        cache[s] = {
          partId: wantId,
          group: grp,
          anim: collectAnimatedNodes(grp),
        }
      }
    }

    const wantPaste = Boolean(game.build.cpu && game.thermalPaste && !game.build.cooler)
    if (wantPaste && !pasteGroupRef.current) {
      const pg = createThermalPasteModel(true)
      pasteGroupRef.current = pg
      pcRoot.add(pg)
    } else if (!wantPaste && pasteGroupRef.current) {
      pcRoot.remove(pasteGroupRef.current)
      disposeModel(pasteGroupRef.current)
      pasteGroupRef.current = null
    }

    // Rebuild flat animated-node lists (zero .traverse() in useFrame!)
    const allFans: T.Object3D[] = []
    const allRgb: T.MeshStandardMaterial[] = []
    for (const s of slots) {
      const entry = cache[s]
      if (!entry) continue
      for (const f of entry.anim.fans) allFans.push(f)
      for (const m of entry.anim.rgbMaterials) allRgb.push(m)
    }
    fansRef.current = allFans
    rgbMatsRef.current = allRgb

    const staticIntensity = poweredOn ? 0.9 : 0.16
    for (const m of allRgb) {
      m.emissiveIntensity = staticIntensity
    }

    prevCoords.current = {}
    invalidate()
  }, [game.build, game.thermalPaste, pcRoot, poweredOn, invalidate])

  // Dispose all cached slot models only when Scene unmounts
  useEffect(() => {
    return () => {
      for (const s of slots) {
        const entry = slotCacheRef.current[s]
        if (entry) {
          pcRoot.remove(entry.group)
          disposeModel(entry.group)
          delete slotCacheRef.current[s]
        }
      }
      if (pasteGroupRef.current) {
        pcRoot.remove(pasteGroupRef.current)
        disposeModel(pasteGroupRef.current)
        pasteGroupRef.current = null
      }
    }
  }, [pcRoot])

  // Update RGB intensity immediately on power / settings change
  useEffect(() => {
    const intensity = poweredOn ? 0.9 : 0.16
    for (const m of rgbMatsRef.current) {
      m.emissiveIntensity = intensity
    }
    invalidate()
  }, [poweredOn, fanAnimations, gfx.rgbPulse, invalidate])

  // Proper WebGL context loss cleanup
  useEffect(() => {
    const canvas = gl.domElement
    const handleLost = (e: Event) => {
      e.preventDefault()
      onContextLost()
    }
    canvas.addEventListener('webglcontextlost', handleLost)
    return () => canvas.removeEventListener('webglcontextlost', handleLost)
  }, [gl, onContextLost])

  useEffect(() => {
    raycastRef.current = (clientX: number, clientY: number, partId: string): Slot | null => {
      const rect = gl.domElement.getBoundingClientRect()
      if (!rect.width || !rect.height) return null
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1
      camera.updateMatrixWorld()
      raycaster.setFromCamera(ndc, camera)

      const part = parts[partId]
      const targetCat = part?.slot
      const zoneMeshes = openSlots
        .map((s) => dropZoneRefs.current[s])
        .filter((m): m is T.Mesh => Boolean(m))

      if (zoneMeshes.length > 0) {
        const hits = raycaster.intersectObjects(zoneMeshes, false)
        if (hits.length > 0) {
          if (targetCat) {
            const matched = hits.find((h) => slotCategory(h.object.userData.dropSlot as Slot) === targetCat)
            if (matched) return matched.object.userData.dropSlot as Slot
          }
          return hits[0].object.userData.dropSlot as Slot
        }
      }

      if (part && targetCat && targetCat !== 'ram') {
        const fallbackTargets: T.Object3D[] = [pcRoot]
        if (deskRef.current) fallbackTargets.push(deskRef.current)
        const bodyHits = raycaster.intersectObjects(fallbackTargets, true)
        if (bodyHits.length > 0) {
          const singleSlot = openSlots.find((s) => slotCategory(s) === targetCat)
          if (singleSlot) return singleSlot
        }
      }
      return null
    }
    return () => {
      raycastRef.current = null
    }
  }, [gl, camera, ndc, raycaster, openSlots, pcRoot, raycastRef])

  useEffect(() => {
    const c = new OrbitControls(camera, gl.domElement)
    c.enablePan = false
    c.enableDamping = true
    c.dampingFactor = 0.08
    c.minDistance = 2.6
    c.maxDistance = 12
    // Full 360° azimuth orbit enabled so players can inspect PSU rear panel, I/O shield, and dual-tower cooler cleanly
    c.minPolarAngle = 0.22
    c.maxPolarAngle = Math.PI * 0.52

    const onControlStart = () => {
      lerpRef.current.active = false
      dampingRef.current = true
      invalidate()
    }
    const onControlChange = () => {
      dampingRef.current = true
      invalidate()
    }
    c.addEventListener('change', onControlChange)
    c.addEventListener('start', onControlStart)
    orbit.current = c
    return () => {
      c.removeEventListener('change', onControlChange)
      c.removeEventListener('start', onControlStart)
      c.dispose()
    }
  }, [camera, gl, invalidate])

  useEffect(() => {
    if (orbit.current) {
      orbit.current.enabled = !dragging && active
    }
  }, [dragging, active])

  useEffect(() => {
    const preset = CAMERA_PRESETS[cameraCmd.preset]
    if (firstMountRef.current) {
      firstMountRef.current = false
      camera.position.set(...preset.pos)
      orbit.current?.target.set(...preset.target)
      orbit.current?.update()
      prevCamPos.current.copy(camera.position)
      if (orbit.current) prevTargetPos.current.copy(orbit.current.target)
      prevCoords.current = {}
      invalidate()
      return
    }
    lerpRef.current = {
      pos: new T.Vector3(...preset.pos),
      target: new T.Vector3(...preset.target),
      active: true,
    }
    prevCoords.current = {}
    invalidate()
  }, [cameraCmd, camera, invalidate])

  // Trigger a render whenever visibility, size, hover, active part, or lastInstalled updates
  useEffect(() => {
    if (!active || !pageVisible) return
    prevCoords.current = {}
    invalidate()
  }, [active, pageVisible, size.width, size.height, activePartId, hoveredSlot, lastInstalled, pinSlots, invalidate])

  useFrame((state, rawDt) => {
    if (!active || !pageVisible) return
    const dt = Math.min(0.05, rawDt)
    let needsMoreFrames = false

    const c = orbit.current
    if (c && lerpRef.current.active) {
      const alpha = Math.min(1, dt * 7.5)
      camera.position.lerp(lerpRef.current.pos, alpha)
      c.target.lerp(lerpRef.current.target, alpha)
      c.update()
      if (
        camera.position.distanceTo(lerpRef.current.pos) < 0.02 &&
        c.target.distanceTo(lerpRef.current.target) < 0.02
      ) {
        camera.position.copy(lerpRef.current.pos)
        c.target.copy(lerpRef.current.target)
        c.update()
        lerpRef.current.active = false
        dampingRef.current = false
      } else {
        needsMoreFrames = true
      }
    } else if (c && dampingRef.current) {
      prevCamPos.current.copy(camera.position)
      prevTargetPos.current.copy(c.target)
      c.update()
      const moved =
        camera.position.distanceToSquared(prevCamPos.current) > 1e-7 ||
        c.target.distanceToSquared(prevTargetPos.current) > 1e-7
      if (moved) {
        needsMoreFrames = true
      } else {
        dampingRef.current = false
      }
    }

    camera.updateMatrixWorld()

    // Fan & RGB animations (direct pre-collected arrays — ZERO scene traversal!)
    if (poweredOn && fanAnimations) {
      const fans = fansRef.current
      for (let i = 0; i < fans.length; i++) {
        fans[i].rotation.z -= dt * 11
      }
      if (gfx.rgbPulse) {
        const pulse = 0.85 + Math.sin(state.clock.elapsedTime * 2.8) * 0.28
        const rgbs = rgbMatsRef.current
        for (let i = 0; i < rgbs.length; i++) {
          rgbs[i].emissiveIntensity = pulse
        }
      }
      if (fans.length > 0 || (gfx.rgbPulse && rgbMatsRef.current.length > 0)) {
        needsMoreFrames = true
      }
    }

    // Quick pop-in scale animation on newly installed part (stops cleanly after 240ms)
    if (lastInstalled) {
      const entry = slotCacheRef.current[lastInstalled.slot]
      if (entry) {
        const elapsed = (performance.now() - lastInstalled.at) / 240
        if (elapsed < 1) {
          const ease = 1 - Math.pow(1 - elapsed, 3)
          entry.group.scale.setScalar(0.93 + 0.07 * ease)
          needsMoreFrames = true
        } else if (entry.group.scale.x !== 1) {
          entry.group.scale.setScalar(1)
        }
      }
    }

    // Update 2D projected pin coordinates only when changed; hide behind-camera pins
    for (const slot of pinSlots) {
      const node = pins.current[slot]
      if (!node) continue
      point.set(...marker[slot]).project(camera)
      if (point.z > 1) {
        node.style.visibility = 'hidden'
        node.style.opacity = '0'
        node.style.pointerEvents = 'none'
        continue
      }
      const x = Math.round((point.x * 0.5 + 0.5) * size.width * 10) / 10
      const y = Math.round((0.5 - point.y * 0.5) * size.height * 10) / 10
      const prev = prevCoords.current[slot]
      if (!prev || Math.abs(prev[0] - x) >= 0.25 || Math.abs(prev[1] - y) >= 0.25) {
        prevCoords.current[slot] = [x, y]
        node.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`
      }
      node.style.visibility = 'visible'
      node.style.opacity = '1'
      node.style.pointerEvents = 'auto'
    }

    if (needsMoreFrames) {
      invalidate()
    }
  })

  const handleMeshClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation()
      if (activePartId) {
        const targetCat = parts[activePartId]?.slot
        if (targetCat && targetCat !== 'ram') {
          const directSlot = openSlots.find((s) => slotCategory(s) === targetCat)
          if (directSlot) {
            onDropZoneClick(directSlot)
            return
          }
        }
      }
      let obj: T.Object3D | null = e.object
      while (obj) {
        if (obj.userData.slot) {
          onInspectSlot(obj.userData.slot as Slot)
          return
        }
        obj = obj.parent
      }
    },
    [activePartId, openSlots, onDropZoneClick, onInspectSlot]
  )

  return (
    <>
      <ambientLight intensity={poweredOn ? 1.85 : 1.65} />
      <directionalLight position={[4, 6, 5]} intensity={gfx.rimLight ? 3 : 3.4} />
      {gfx.rimLight && (
        <directionalLight color="#43cdef" position={[-4, 2, -3]} intensity={poweredOn ? 2.4 : 1.9} />
      )}
      {poweredOn && gfx.pointLight && (
        <pointLight color="#53ebdc" position={[0, 0.3, 1.4]} intensity={2.2} distance={6} />
      )}
      <primitive object={pcRoot} onClick={handleMeshClick} />

      {openSlots.map((slot) => (
        <DropZoneGuide
          key={slot}
          slot={slot}
          activePartId={activePartId}
          hovered={hoveredSlot === slot}
          compatible={Boolean(activePartId && !issue(game, activePartId, slot))}
          sameCategory={Boolean(activePartCat && slotCategory(slot) === activePartCat)}
          meshRef={(el) => {
            dropZoneRefs.current[slot] = el
          }}
          onHover={onHoverSlot}
          onClick={onDropZoneClick}
        />
      ))}

      <mesh
        ref={deskRef}
        position={[0, -1.82, 0]}
        onClick={() => {
          if (activePartId && !game.build.case && parts[activePartId]?.slot === 'case') {
            onDropZoneClick('case')
          } else {
            onInspectSlot(null)
          }
        }}
      >
        <boxGeometry args={[5.6, 0.16, 3.1]} />
        <meshStandardMaterial color="#273b51" />
      </mesh>
      <gridHelper args={[12, gfx.gridDivisions, '#375366', '#243747']} position={[0, -1.731, 0]} />

      {perfEnabled && <PerfProbe onSample={onPerfSample} />}
    </>
  )
}

const baseSlots: Slot[] = ['case', 'board', 'cpu', 'cooler', 'gpu', 'ssd', 'psu']

export default function Workbench({
  active,
  game,
  settings,
  act,
  notify,
  shop,
  bench,
}: {
  active: boolean
  game: Game
  settings: Settings
  act: (a: Action, msg: string) => boolean
  notify: (msg: string, bad?: boolean) => void
  shop: () => void
  bench: () => void
}) {
  const [selected, setSelected] = useState('')
  const [draggedPart, setDraggedPart] = useState('')
  const [hoveredSlot, setHoveredSlot] = useState<Slot | null>(null)
  const [cameraCmd, setCameraCmd] = useState<{ preset: CameraPresetKey; seq: number }>({
    preset: 'front',
    seq: 0,
  })
  const [inspected, setInspected] = useState<Slot | null>(null)
  const [lastInstalled, setLastInstalled] = useState<{ slot: Slot; at: number } | null>(null)
  const [contextLost, setContextLost] = useState(false)
  const [perfSnap, setPerfSnap] = useState<PerfSnapshot | null>(null)
  const [leftOpen, setLeftOpen] = useState(true)
  const [rightOpen, setRightOpen] = useState(true)
  const [confirmClearBuild, setConfirmClearBuild] = useState(false)
  const [isStackedLayout, setIsStackedLayout] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 1040px)').matches
      : false
  )
  const focusMode = !leftOpen && !rightOpen
  const leftHidden = !isStackedLayout && !leftOpen
  const rightHidden = !isStackedLayout && !rightOpen

  const setCameraPreset = useCallback((preset: CameraPresetKey) => {
    setCameraCmd((prev) => ({ preset, seq: prev.seq + 1 }))
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(max-width: 1040px)')
    const onChange = (e: MediaQueryListEvent) => setIsStackedLayout(e.matches)
    setIsStackedLayout(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    if (Object.keys(game.build).length === 0) {
      setConfirmClearBuild(false)
    }
  }, [game.build])

  // Hardening: clear interrupted drags cleanly on blur or window dragend
  useEffect(() => {
    if (!draggedPart) return
    const clearDrag = () => {
      setDraggedPart('')
      setHoveredSlot(null)
    }
    window.addEventListener('blur', clearDrag)
    window.addEventListener('dragend', clearDrag)
    return () => {
      window.removeEventListener('blur', clearDrag)
      window.removeEventListener('dragend', clearDrag)
    }
  }, [draggedPart])

  const pageVisible = usePageVisible()
  const perfEnabled = useMemo(isPerfOverlayEnabled, [])
  const gfx = useMemo(() => getGraphicsConfig(settings.graphicsQuality), [settings.graphicsQuality])

  const pins = useRef<Pins>({})
  const raycastRef = useRef<RaycastSlotFn | null>(null)
  const owned = useMemo(() => Object.entries(game.inventory), [game.inventory])
  const ramInfo = useMemo(() => analyzeRam(game.build), [game.build])
  const missing = useMemo(() => missingSlots(game.build), [game.build])
  const liveEval = useMemo(() => evaluateBuild(game.build, game.thermalPaste), [game.build, game.thermalPaste])
  const powerState = useMemo(
    () => evaluatePowerState(game.build, game.thermalPaste, game.poweredOn),
    [game.build, game.thermalPaste, game.poweredOn]
  )
  const baseDone = baseSlots.filter((s) => Boolean(game.build[s])).length
  const totalInstalled = baseDone + (ramInfo.stickCount > 0 ? 1 : 0)
  const activePartId = draggedPart || selected
  const activePart = activePartId ? parts[activePartId] : null
  const order = activeOrder(game)
  const isSandbox = game.mode === 'sandbox'
  const canApplyPaste = Boolean(game.build.cpu && !game.build.cooler && !game.thermalPaste)
  const ramWarn = ramInfo.stickCount > 0 && !ramInfo.isDualChannel

  // Keep 3D viewport clean: hide secondary A1/B1 RAM pins once optimal A2+B2 is installed unless holding RAM
  const pinSlots = useMemo(() => {
    const isHoldingRam = activePart?.slot === 'ram'
    return slots.filter((s) => {
      if (!visible(s, game.build)) return false
      if ((s === 'ramA1' || s === 'ramB1') && ramInfo.isOptimal && !isHoldingRam) return false
      return true
    })
  }, [game.build, ramInfo.isOptimal, activePart?.slot])

  const stepsList = [
    { key: 'case', label: 'Kasa', done: Boolean(game.build.case), warn: false },
    { key: 'psu', label: 'PSU', done: Boolean(game.build.psu), warn: false },
    { key: 'board', label: 'Anakart', done: Boolean(game.build.board), warn: false },
    {
      key: 'cpu',
      label: canApplyPaste ? 'Macun!' : 'CPU+Macun',
      done: Boolean(game.build.cpu && (game.thermalPaste || game.build.cooler)),
      warn: canApplyPaste,
    },
    { key: 'cooler', label: 'Soğutucu', done: Boolean(game.build.cooler), warn: false },
    { key: 'ram', label: 'RAM', done: ramInfo.stickCount > 0, warn: ramWarn },
    { key: 'gpu', label: 'GPU', done: Boolean(game.build.gpu), warn: false },
    { key: 'ssd', label: 'SSD', done: Boolean(game.build.ssd), warn: false },
  ]
  const currentStepIdx = stepsList.findIndex((st) => !st.done)

  // Compact order constraint tags for Career mode
  const orderHints = useMemo(() => {
    if (isSandbox) return []
    const req = order.requirements
    const list: Array<{ label: string; ok: boolean }> = []
    if (req.requireDualChannel || orderNeedsA2B2(order)) {
      list.push({ label: orderNeedsA2B2(order) ? 'A2+B2' : 'Çift Kanal', ok: meetsOrderRamPlacement(game.build, order, ramInfo) })
    }
    if (req.minRamGb) list.push({ label: `${req.minRamGb}GB+ RAM`, ok: ramInfo.totalGb >= req.minRamGb })
    for (const rule of performanceRules(req)) {
      list.push({ label: rule.label.replace(' veya üstü', '+'), ok: rule.accepts(parts[game.build[rule.cat] ?? '']) })
    }
    if (req.requireLiquidCooling) {
      const cooler = game.build.cooler ? parts[game.build.cooler] : null
      list.push({ label: 'Sıvı Soğ.', ok: Boolean(cooler?.isLiquid) })
    }
    if (req.minStorageGb) {
      const ssd = game.build.ssd ? parts[game.build.ssd] : null
      list.push({
        label: req.minStorageGb >= 1000 ? `${req.minStorageGb / 1000}TB+` : `${req.minStorageGb}GB+`,
        ok: (ssd?.storageGb ?? 0) >= req.minStorageGb,
      })
    }
    return list
  }, [isSandbox, order, ramInfo, game.build])

  const isTouch =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches

  // Clear stale selection if inventory no longer contains selected part
  useEffect(() => {
    if (selected && !(game.inventory[selected] > 0)) {
      setSelected('')
    }
  }, [game.inventory, selected])

  useEffect(() => {
    if (active) {
      const id = requestAnimationFrame(() => window.dispatchEvent(new Event('resize')))
      return () => cancelAnimationFrame(id)
    }
  }, [active])

  useEffect(() => {
    if (inspected && !game.build[inspected]) {
      setInspected(null)
    }
  }, [game.build, inspected])

  // Clean separated shortcuts: R = Reset camera, H = 3D Focus, T = Thermal Paste, P = Power, Esc = Cancel
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (document.querySelector('[role="dialog"]')) return
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.key === 'Escape') {
        setSelected('')
        setInspected(null)
        setConfirmClearBuild(false)
      } else if (e.key === 'h' || e.key === 'H') {
        if (isStackedLayout) return
        setLeftOpen((l) => {
          const next = l || rightOpen ? false : true
          setRightOpen(next)
          return next
        })
      } else if (e.key === 'r' || e.key === 'R') {
        setCameraPreset('front')
      } else if (e.key === 't' || e.key === 'T') {
        if (game.build.cpu && !game.build.cooler && !game.thermalPaste) {
          act({ type: 'paste' }, 'İşlemciye termal macun sürüldü.')
        }
      } else if (e.key === 'p' || e.key === 'P') {
        if (game.build.psu && game.build.board) {
          act({ type: 'togglePower' }, game.poweredOn ? 'Sistem gücü kapatıldı.' : 'Sistem gücü açıldı!')
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, game.build, game.thermalPaste, game.poweredOn, act, rightOpen, isStackedLayout, setCameraPreset])

  const install = useCallback(
    (slot: Slot, id = selected) => {
      if (!id) {
        notify('Önce envanterden bir parça seç veya sürükle.')
        return
      }
      const partName = parts[id]?.name ?? id
      if (act({ type: 'install', id, slot }, `${partName} (${sockets[slot]}) takıldı.`)) {
        setLastInstalled({ slot, at: performance.now() })
        setInspected(slot)
        setHoveredSlot(null)
        const remaining = (game.inventory[id] ?? 0) - 1
        if (!(slotCategory(slot) === 'ram' && remaining > 0)) {
          setSelected('')
        }
      }
    },
    [selected, notify, act, game.inventory]
  )

  const removeSlot = useCallback(
    (slot: Slot) => {
      const id = game.build[slot]
      if (!id) return
      const partName = parts[id]?.name ?? id
      if (act({ type: 'remove', slot }, `${partName} envantere döndü.`)) {
        if (inspected === slot) setInspected(null)
      }
    },
    [game.build, act, inspected]
  )

  const handleDropZoneClick = useCallback(
    (slot: Slot) => {
      if (selected) install(slot, selected)
      else notify(`${sockets[slot]} — Önce envanterden uygun bir parça seç.`)
    },
    [selected, install, notify]
  )

  const handleContextLost = useCallback(() => setContextLost(true), [])

  const inspectedPart = inspected && game.build[inspected] ? parts[game.build[inspected]!] : null

  return (
    <section
      className={'workbench-shell ' + (active ? 'is-active' : 'is-hidden')}
      aria-hidden={!active}
      ref={(el) => {
        if (el) el.inert = !active
      }}
    >
      {/* Compact Industrial Workbench Command Toolbar */}
      <div className="wb-topbar">
        <div className="wb-topbar-left">
          {active ? <h1 className="wb-heading">3D Tezgâh</h1> : <div className="workbench-hidden-title">3D Tezgâh</div>}
          <span className="wb-stage-count">{totalInstalled}/8</span>
          {!isSandbox && (
            <div className="wb-order-inline">
              <span className="serial">#{String(order.id).padStart(4, '0')}</span>
              <b>≥ {fmt(order.minimum)}</b>
              {orderHints.map((h) => (
                <span key={h.label} className={'wb-req-tag ' + (h.ok ? 'ok' : '')}>
                  {h.ok ? <Icon k="check" size={11} /> : null}
                  {h.label}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="wb-topbar-actions">
          {canApplyPaste && (
            <button
              type="button"
              className="wb-paste-cta"
              data-testid="wb-apply-paste"
              title="İşlemciye termal macun sür (Kısayol: T)"
              onClick={() => act({ type: 'paste' }, 'İşlemciye termal macun sürüldü!')}
            >
              <Icon k="droplet" size={14} />
              <span>Macun Sür (T)</span>
            </button>
          )}
          <button
            type="button"
            className={'power-btn ' + (game.poweredOn ? 'on' : '')}
            title={`${powerState.detail} (Kısayol: P)`}
            onClick={() =>
              act(
                { type: 'togglePower' },
                game.poweredOn
                  ? 'Sistem gücü kapatıldı.'
                  : missing.length === 0
                  ? 'Sistem gücü açıldı! POST başarılı, UstaBench’e hazır.'
                  : `Güç verildi ancak POST için eksik bileşenler var: ${missing.join(', ')}.`
              )
            }
          >
            <Icon k="power" size={14} />
            <span>{game.poweredOn ? 'Güç Açık (P)' : 'Gücü Aç (P)'}</span>
          </button>
          <span
            className={
              'wb-status-chip ' +
              (powerState.stage === 'post_ok'
                ? 'good'
                : powerState.stage === 'power_no_post'
                ? 'warn'
                : '')
            }
            title={powerState.detail}
            data-testid="power-state-pill"
          >
            {powerState.label}
          </span>
          <button
            type="button"
            className={focusMode ? 'primary subtle' : 'secondary subtle'}
            data-testid="toggle-focus-mode"
            title="Panelleri gizle / göster (Kısayol: H)"
            onClick={() => {
              const next = focusMode
              setLeftOpen(next)
              setRightOpen(next)
            }}
          >
            <Icon k="focus" size={14} />
            <span>{focusMode ? 'Panelleri Aç (H)' : '3D Odak (H)'}</span>
          </button>
        </div>
      </div>

      {/* Slim Single-Line Guided Assembly Progress Rail */}
      <div className="wb-stepbar" aria-label="Montaj aşamaları">
        <div className="wb-steps">
          {stepsList.map((st, idx) => {
            const isCurrent = idx === currentStepIdx
            return (
              <span
                key={st.key}
                className={
                  'wb-step ' +
                  (st.done ? 'done ' : '') +
                  (st.warn ? 'warn ' : '') +
                  (isCurrent ? 'current' : '')
                }
              >
                <i aria-hidden="true">
                  {st.done ? <Icon k="check" size={10} /> : st.warn ? '!' : idx + 1}
                </i>
                <span>{st.label}</span>
              </span>
            )
          })}
        </div>
        {activePart && (
          <div className="wb-active-selection" role="status" aria-live="polite">
            <span>Seçili: <b>{activePart.name}</b></span>
            <button type="button" className="close-x" aria-label="Seçimi iptal et" onClick={() => setSelected('')}>
              <Icon k="close" size={12} />
            </button>
          </div>
        )}
      </div>

      <div className="wb-floating-stage">
        <div
          className="viewport wb-stage-viewport"
          onDragOver={(e) => {
            e.preventDefault()
            e.dataTransfer.dropEffect = 'move'
            const direct = (e.target as Element).closest<HTMLButtonElement>('[data-pin]')?.dataset.pin as
              | Slot
              | undefined
            if (direct) {
              setHoveredSlot((prev) => (prev === direct ? prev : direct))
              return
            }
            const hit = raycastRef.current?.(e.clientX, e.clientY, activePartId) ?? null
            setHoveredSlot((prev) => (prev === hit ? prev : hit))
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setHoveredSlot(null)
            }
          }}
          onDrop={(e) => {
            e.preventDefault()
            const id = e.dataTransfer.getData('text/plain') || activePartId
            setDraggedPart('')
            setHoveredSlot(null)
            if (!parts[id]) return

            const direct = (e.target as Element).closest<HTMLButtonElement>('[data-pin]')?.dataset.pin as
              | Slot
              | undefined
            if (direct) {
              install(direct, id)
              return
            }

            const rayHit = raycastRef.current?.(e.clientX, e.clientY, id)
            if (rayHit) {
              install(rayHit, id)
              return
            }

            let near: Slot | undefined
            let distance = 46
            for (const s of slots) {
              const el = pins.current[s]
              if (!el) continue
              const r = el.getBoundingClientRect()
              const d = Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2)
              if (d < distance) {
                distance = d
                near = s
              }
            }
            if (near) install(near, id)
            else notify('Parçayı kasanın içine veya işaretli montaj bölgesine bırak.')
          }}
        >
          {contextLost ? (
            <div className="webgl-fallback">
              <p>3D WebGL bağlamı kesildi. Aşağıdaki yuvalardan montaja devam edebilirsin.</p>
              <button type="button" className="secondary" onClick={() => setContextLost(false)}>
                3D Sahneyi Yenile
              </button>
            </div>
          ) : (
            <Canvas
              key={gfx.antialias ? 'wb-aa' : 'wb-noaa'}
              frameloop={active && pageVisible ? 'demand' : 'never'}
              camera={{ position: CAMERA_PRESETS.front.pos, fov: 40 }}
              dpr={gfx.dpr}
              gl={{
                antialias: gfx.antialias,
                powerPreference: settings.graphicsQuality === 'low' ? 'low-power' : 'default',
              }}
              fallback={
                <div className="webgl-fallback">
                  <p>3D görüntü için WebGL gerekiyor. Aşağıdaki yuvalardan montaj yapabilirsin.</p>
                </div>
              }
            >
              <Scene
                active={active}
                pageVisible={pageVisible}
                game={game}
                gfx={gfx}
                activePartId={activePartId}
                hoveredSlot={hoveredSlot}
                poweredOn={game.poweredOn}
                fanAnimations={settings.fanAnimations}
                dragging={Boolean(draggedPart)}
                cameraCmd={cameraCmd}
                lastInstalled={lastInstalled}
                pinSlots={pinSlots}
                pins={pins}
                raycastRef={raycastRef}
                perfEnabled={perfEnabled}
                onPerfSample={setPerfSnap}
                onContextLost={handleContextLost}
                onInspectSlot={setInspected}
                onHoverSlot={setHoveredSlot}
                onDropZoneClick={handleDropZoneClick}
              />
            </Canvas>
          )}

          <div className="viewport-head">
            <span className={'live ' + (game.poweredOn ? (powerState.postOk ? 'powered' : 'warn-live') : '')}>
              <i />
              {powerState.stage === 'post_ok'
                ? 'SİSTEM AÇIK · POST TAMAM'
                : powerState.stage === 'power_no_post'
                ? 'GÜÇ AÇIK · POST EKSİK'
                : 'CANLI TEZGÂH'}
            </span>
            <div className="wb-cam-group" role="group" aria-label="Kamera açıları">
              <button
                type="button"
                className={'subtle ' + (cameraCmd.preset === 'front' ? 'cam-active' : '')}
                data-testid="wb-cam-front"
                onClick={() => setCameraPreset('front')}
                title="Ön başlangıç açısı (Kısayol: R)"
              >
                <Icon k="rotateCcw" size={12} />
                <span>Ön (R)</span>
              </button>
              <button
                type="button"
                className={'subtle ' + (cameraCmd.preset === 'closeup' ? 'cam-active' : '')}
                data-testid="wb-cam-closeup"
                onClick={() => setCameraPreset('closeup')}
                title="İşlemci, soğutucu ve RAM yakın çekim"
              >
                <Icon k="eye" size={12} />
                <span>İç Yakın</span>
              </button>
              <button
                type="button"
                className={'subtle ' + (cameraCmd.preset === 'rear' ? 'cam-active' : '')}
                data-testid="wb-cam-rear"
                onClick={() => setCameraPreset('rear')}
                title="Kasa arkası ve PSU panelini incele"
              >
                <span>Arka · PSU</span>
              </button>
            </div>
          </div>

          {perfEnabled && <PerfBadge snap={perfSnap} />}

          {pinSlots.map((s) => {
            const isMatch = Boolean(activePartId && !issue(game, activePartId, s))
            const isIncompat = Boolean(
              activePart && slotCategory(s) === activePart.slot && issue(game, activePartId, s)
            )
            const isRamRec = (s === 'ramA2' || s === 'ramB2') && !game.build[s]
            const isHover = hoveredSlot === s
            return (
              <button
                key={s}
                type="button"
                data-pin={s}
                aria-label={sockets[s]}
                style={{ opacity: 0, visibility: 'hidden' }}
                ref={(n) => {
                  pins.current[s] = n
                }}
                className={
                  'pin ' +
                  (isMatch ? 'match ' : '') +
                  (isIncompat ? 'incompat ' : '') +
                  (isRamRec ? 'pin-rec ' : '') +
                  (isHover ? 'pin-hover' : '')
                }
                onClick={() => install(s)}
              >
                {s === 'case' ? '+ Tezgâh' : labels[s]}
              </button>
            )
          })}

          {inspected && inspectedPart && (
            <div className="inspector-chip" data-testid="wb-inspector-chip">
              <div className="inspector-meta">
                <small>{sockets[inspected]}</small>
                <b>{inspectedPart.name}</b>
                <span className="inspector-specs">
                  {inspectedPart.socket ? `${inspectedPart.socket} · ` : ''}
                  {inspectedPart.ddr ? `${inspectedPart.ddr} · ` : ''}
                  {inspectedPart.wattage ? `${inspectedPart.wattage} W PSU` : `${inspectedPart.tdp} W TDP`}
                  {inspectedPart.points > 0 ? ` · +${fmt(inspectedPart.points)} p` : ''}
                </span>
              </div>
              <button type="button" className="subtle inspector-remove" onClick={() => removeSlot(inspected)}>
                Sök
              </button>
              <button
                type="button"
                className="close-x"
                aria-label="İncelemeyi kapat"
                onClick={() => setInspected(null)}
              >
                <Icon k="close" size={13} />
              </button>
            </div>
          )}

          <div className="camera-note">
            360° Döndür <span>/</span> R: Sıfırla <span>/</span> T: Macun <span>/</span> P: Güç <span>/</span> H: Odak
          </div>
        </div>

        {/* Left Collapsible Industrial Inventory Drawer */}
        <aside
          className={'panel inventory wb-drawer wb-drawer-left wb-glass ' + (leftHidden ? 'is-collapsed' : '')}
          aria-hidden={leftHidden}
          ref={(el) => {
            if (el) el.inert = leftHidden
          }}
        >
          <div className="wb-drawer-head">
            <div className="row" style={{ gap: 6 }}>
              <h2>Envanter</h2>
              <span className="wb-count-tag">{owned.length}</span>
            </div>
            <button
              type="button"
              className="subtle wb-collapse-btn"
              data-testid="toggle-left-drawer"
              aria-label="Envanter çekmecesini daralt"
              onClick={() => setLeftOpen(false)}
            >
              <Icon k="chevronLeft" size={14} />
            </button>
          </div>

          <p className="wb-drawer-tip">
            {isTouch
              ? 'Parçayı seçip kasa içindeki yuvaya dokun.'
              : 'Kasaya sürükle veya seçip yuvaya tıkla.'}
          </p>

          {!owned.length && (
            <div className="wb-empty-inv">
              <p>Envanter boş. Mağazadan uyumlu parça tedarik et veya takılı bir parçayı sök.</p>
              <button type="button" className="primary" onClick={shop}>
                <Icon k="shop" size={14} />
                <span>Parça Mağazası</span>
              </button>
            </div>
          )}

          <div className="inv-list">
            {owned.map(([id, n]) => {
              const part = parts[id]
              if (!part) return null
              const compat = isBuildCompatibleWithPart(game.build, part)
              const canMountNow = slots.some((s) => slotCategory(s) === part.slot && !issue(game, id, s))
              return (
                <button
                  key={id}
                  type="button"
                  data-part={id}
                  className={
                    'inv ' +
                    (selected === id ? 'selected ' : '') +
                    (!compat.ok ? 'inv-incompat ' : canMountNow ? 'inv-ready' : '')
                  }
                  draggable={!isTouch}
                  aria-pressed={selected === id}
                  title={!compat.ok ? compat.reason : undefined}
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/plain', id)
                    e.dataTransfer.effectAllowed = 'move'
                    setDraggedPart(id)
                    setSelected(id)
                  }}
                  onDragEnd={() => {
                    setDraggedPart('')
                    setHoveredSlot(null)
                  }}
                  onClick={() => setSelected(selected === id ? '' : id)}
                >
                  <Illustration slot={part.slot} partId={id} />
                  <span>
                    <b>{part.name}</b>
                    <small>
                      {categoryLabels[part.slot]} · ×{n}
                      {part.socket ? ` · ${part.socket}` : part.ddr ? ` · ${part.ddr}` : ''}
                    </small>
                    {!compat.ok ? (
                      <em className="inv-status bad">Uyumsuz</em>
                    ) : canMountNow ? (
                      <em className="inv-status ready">Takılabilir</em>
                    ) : null}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="inv-actions">
            {owned.length > 0 && (
              <button type="button" onClick={shop} className="secondary">
                <span>Mağazaya git</span>
                <Icon k="external" size={13} />
              </button>
            )}
            {Object.keys(game.build).length > 0 &&
              (confirmClearBuild ? (
                <div className="confirm-box wb-confirm-box" role="group" aria-label="Kasayı boşaltma onayı">
                  <span>Takılı tüm parçalar ve macun temizlensin mi?</span>
                  <div className="row" style={{ gap: 6 }}>
                    <button
                      type="button"
                      className="danger"
                      data-testid="confirm-clear-build"
                      onClick={() => {
                        setConfirmClearBuild(false)
                        act({ type: 'clearBuild' }, 'Kasada takılı tüm parçalar envantere alındı.')
                      }}
                    >
                      Evet, Boşalt
                    </button>
                    <button type="button" className="subtle" onClick={() => setConfirmClearBuild(false)}>
                      Vazgeç
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  data-testid="clear-build-btn"
                  onClick={() => setConfirmClearBuild(true)}
                  className="subtle"
                >
                  <Icon k="trash" size={13} />
                  <span>Kasayı Boşalt</span>
                </button>
              ))}
          </div>
        </aside>

        {leftHidden && (
          <button
            type="button"
            className="wb-edge-tab wb-edge-left wb-glass"
            data-testid="reopen-left-drawer"
            onClick={() => setLeftOpen(true)}
          >
            <Icon k="chevronRight" size={13} />
            <span>Envanter ({owned.length})</span>
          </button>
        )}

        {/* Right Collapsible Industrial Slots & Telemetry Drawer */}
        <aside
          className={'panel mounted wb-drawer wb-drawer-right wb-glass ' + (rightHidden ? 'is-collapsed' : '')}
          aria-hidden={rightHidden}
          ref={(el) => {
            if (el) el.inert = rightHidden
          }}
        >
          <div className="wb-drawer-head">
            <div>
              <h2>Yuvalar &amp; RAM</h2>
              <small>{ramInfo.label}</small>
            </div>
            <button
              type="button"
              className="subtle wb-collapse-btn"
              data-testid="toggle-right-drawer"
              aria-label="Yuvalar çekmecesini daralt"
              onClick={() => setRightOpen(false)}
            >
              <Icon k="chevronRight" size={14} />
            </button>
          </div>

          <div className="wb-telemetry-mini">
            <span
              className={
                'ram-badge ' +
                (ramInfo.isOptimal
                  ? 'good'
                  : ramInfo.isDualChannel
                  ? 'ok'
                  : ramInfo.stickCount > 0
                  ? 'warn'
                  : '')
              }
            >
              {ramInfo.isOptimal ? '★ A2+B2 Çift Kanal' : ramInfo.label}
            </span>
            <span
              className={'wb-watt-chip ' + (liveEval.psuWattage > 0 && !liveEval.psuOk ? 'bad' : '')}
              title="Sistem tahmini güç tüketimi / PSU kapasitesi"
            >
              {liveEval.totalTdp}W{liveEval.psuWattage > 0 ? ` / ${liveEval.psuWattage}W` : ''}
            </span>
          </div>

          <div className="ram-grid wb-ram-grid">
            {ramSlots.map((rs) => {
              const id = game.build[rs]
              const part = id ? parts[id] : null
              const isPrimary = rs === 'ramA2' || rs === 'ramB2'
              const isMatch = Boolean(activePartId && !issue(game, activePartId, rs))
              const isInspected = inspected === rs
              return (
                <div
                  key={rs}
                  className={
                    'ram-slot-card ' +
                    (part ? 'filled ' : '') +
                    (isMatch ? 'match ' : '') +
                    (isInspected ? 'inspected' : '')
                  }
                >
                  <button
                    type="button"
                    data-slot={rs}
                    className="slot-main"
                    title={part && !selected ? 'Takılı parçayı incele (sökmek için Sök düğmesini kullan)' : undefined}
                    onClick={() => {
                      if (selected) install(rs)
                      else if (part) setInspected(rs)
                      else install(rs)
                    }}
                  >
                    <div className="row">
                      <b>{labels[rs]}</b>
                      {isPrimary && <span className="rec-tag">★</span>}
                    </div>
                    <small>{part ? `${part.ramGb} GB` : 'Boş'}</small>
                  </button>
                  {part && (
                    <button
                      type="button"
                      className="slot-remove"
                      aria-label={`${labels[rs]} sök`}
                      onClick={() => removeSlot(rs)}
                    >
                      Sök
                    </button>
                  )}
                </div>
              )
            })}
          </div>

          <div className="row mounted-head">
            <h3>Temel Yuvalar</h3>
            <span className="muted" style={{ fontSize: 11 }}>{baseDone} / 7</span>
          </div>

          <div className="slot-grid wb-slot-grid">
            {baseSlots.map((s) => {
              const id = game.build[s]
              const part = id ? parts[id] : null
              const isMatch = Boolean(activePartId && !issue(game, activePartId, s))
              const isInspected = inspected === s
              return (
                <div
                  key={s}
                  className={
                    'slot-card ' +
                    (part ? 'filled ' : '') +
                    (isMatch ? 'match ' : '') +
                    (isInspected ? 'inspected' : '')
                  }
                >
                  <button
                    type="button"
                    data-slot={s}
                    className="slot-main"
                    title={part && !selected ? 'Takılı parçayı incele (sökmek için Sök düğmesini kullan)' : undefined}
                    onClick={() => {
                      if (selected) install(s)
                      else if (part) setInspected(s)
                      else install(s)
                    }}
                  >
                    <b>{labels[s]}</b>
                    <small>
                      {part
                        ? part.name
                        : s === 'cooler' && game.build.cpu && !game.thermalPaste
                        ? 'Önce macun (T)'
                        : sockets[s]}
                    </small>
                  </button>
                  {part && (
                    <button
                      type="button"
                      className="slot-remove"
                      aria-label={`${labels[s]} sök`}
                      onClick={() => removeSlot(s)}
                    >
                      Sök
                    </button>
                  )}
                </div>
              )
            })}
          </div>

          {settings.showHints && missing.length > 0 && (
            <p className="hint-line">Eksik: {missing.join(', ')}</p>
          )}

          <div className="actions" style={{ marginTop: 8 }}>
            <button type="button" className="primary" style={{ width: '100%' }} onClick={bench}>
              <span>UstaBench&apos;e geç</span>
              <Icon k="arrow" size={14} />
            </button>
          </div>
        </aside>

        {rightHidden && (
          <button
            type="button"
            className="wb-edge-tab wb-edge-right wb-glass"
            data-testid="reopen-right-drawer"
            onClick={() => setRightOpen(true)}
          >
            <Icon k="chevronLeft" size={13} />
            <span>Yuvalar ({totalInstalled}/8)</span>
          </button>
        )}
      </div>
    </section>
  )
}

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  collectAnimatedNodes,
  isPerfOverlayEnabled,
  PerfBadge,
  PerfProbe,
  usePageVisible,
  type PerfSnapshot,
} from '../sceneUtils'
import { getGraphicsConfig, type GraphicsPresetConfig, type Settings } from '../storage'
import {
  CABLES,
  HEADERS,
  SCREWS,
  TRAINING_PARTS,
  getPartDef,
  type CableId,
  type CameraPreset,
  type HeaderId,
  type ScrewDef,
  type ScrewId,
  type TrainingPartId,
} from './trainingData'
import { evaluatePaste, type RamTrainingSlot, type TrainingState } from './trainingEngine'
import {
  buildConnectedCablesGroup,
  buildPartMesh,
  buildStaticBenches,
  buildTablePartObject,
  buildToolsGroup,
  buildTrainingCase,
  disposeTrainingGroup,
} from './trainingModels'

export type TrainingClickEvent =
  | { type: 'sidePanel' }
  | { type: 'pcieCover' }
  | { type: 'powerButton' }
  | { type: 'tray' }
  | { type: 'screwdriver' }
  | { type: 'pasteSyringe' }
  | { type: 'cables' }
  | { type: 'ramLatch'; slot: RamTrainingSlot }
  | { type: 'pcieLatch' }
  | { type: 'tablePart'; partId: TrainingPartId }
  | { type: 'screw'; screwId: ScrewId }
  | { type: 'header'; headerId: HeaderId }
  | { type: 'cable'; cableId: CableId }

export type TrainingDragItem =
  | { kind: 'part'; partId: TrainingPartId }
  | { kind: 'cable'; cableId: CableId }

type HeaderLabelRefs = Partial<Record<HeaderId, HTMLButtonElement | null>>

interface TrainingRaycastApi {
  raycastPart: (clientX: number, clientY: number, partId: TrainingPartId) => boolean
  raycastHeader: (clientX: number, clientY: number) => HeaderId | null
}

// ============================================================================
// Shared module-level GPU geometries & materials for screws, headers, latches,
// and thermal paste rig (eliminates ~150+ redundant WebGL resource allocations)
// ============================================================================
const SHARED_GEOS = {
  screwEmptyRing: new T.RingGeometry(0.022, 0.048, 16),
  screwHaloRing: new T.RingGeometry(0.052, 0.072, 20),
  screwShaft: new T.CylinderGeometry(0.017, 0.017, 0.12, 10),
  screwHead: new T.CylinderGeometry(0.041, 0.041, 0.028, 14),
  screwSlotH: new T.BoxGeometry(0.054, 0.012, 0.008),
  screwSlotV: new T.BoxGeometry(0.012, 0.054, 0.008),
  driverBit: new T.ConeGeometry(0.016, 0.07, 4),
  driverShaft: new T.CylinderGeometry(0.014, 0.014, 0.42, 10),
  driverCollar: new T.CylinderGeometry(0.044, 0.040, 0.055, 14),
  driverHandle: new T.CylinderGeometry(0.048, 0.042, 0.34, 14),
  headerSphere: new T.SphereGeometry(1, 12, 10),
  ramLatchBox: new T.BoxGeometry(0.072, 0.085, 0.11),
  pcieLatchBody: new T.BoxGeometry(0.11, 0.082, 0.11),
  pcieLatchWing: new T.BoxGeometry(0.055, 0.14, 0.088),
  pasteHitPlane: new T.PlaneGeometry(0.38, 0.38),
  pasteIdealRing: new T.RingGeometry(0.072, 0.084, 24),
  pasteMaxRing: new T.RingGeometry(0.138, 0.148, 24),
  pasteCrossH: new T.BoxGeometry(0.05, 0.005, 0.002),
  pasteCrossV: new T.BoxGeometry(0.005, 0.05, 0.002),
  pasteUnitBlob: new T.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2),
  syringeTip: new T.ConeGeometry(0.024, 0.11, 12),
  syringeBarrel: new T.CylinderGeometry(0.048, 0.048, 0.30, 14),
  syringeUnitPaste: new T.CylinderGeometry(0.036, 0.036, 1, 12),
  syringeFlange: new T.CylinderGeometry(0.075, 0.075, 0.02, 14),
  syringeRod: new T.CylinderGeometry(0.022, 0.022, 0.28, 10),
  syringeCap: new T.CylinderGeometry(0.058, 0.058, 0.025, 14),
}

const SHARED_MATS = {
  screwEmptyRing: new T.MeshBasicMaterial({ color: '#53ebdc', side: T.DoubleSide, transparent: true, opacity: 0.88 }),
  screwShaft: new T.MeshStandardMaterial({ color: '#b4c4d4', metalness: 0.75, roughness: 0.3 }),
  screwSlot: new T.MeshStandardMaterial({ color: '#18222e' }),
  screwHeadAligned: new T.MeshStandardMaterial({
    color: '#74fff0',
    emissive: '#53ebdc',
    emissiveIntensity: 0.7,
    metalness: 0.6,
    roughness: 0.28,
  }),
  screwHeadDone: new T.MeshStandardMaterial({
    color: '#8be8c2',
    emissive: '#1e5e46',
    emissiveIntensity: 0.35,
    metalness: 0.6,
    roughness: 0.28,
  }),
  screwHeadLoose: new T.MeshStandardMaterial({
    color: '#ffd166',
    emissive: '#664a12',
    emissiveIntensity: 0.35,
    metalness: 0.6,
    roughness: 0.28,
  }),
  haloAligned: new T.MeshBasicMaterial({ color: '#53ebdc', side: T.DoubleSide, transparent: true, opacity: 0.95 }),
  haloDone: new T.MeshBasicMaterial({ color: '#5ef0b4', side: T.DoubleSide, transparent: true, opacity: 0.55 }),
  haloLoose: new T.MeshBasicMaterial({ color: '#ffd166', side: T.DoubleSide, transparent: true, opacity: 0.55 }),
  driverBit: new T.MeshStandardMaterial({ color: '#d9e6f2', metalness: 0.9, roughness: 0.2 }),
  driverShaft: new T.MeshStandardMaterial({ color: '#cbd9e6', metalness: 0.85, roughness: 0.25 }),
  driverCollar: new T.MeshStandardMaterial({ color: '#182738', roughness: 0.5 }),
  driverHandle: new T.MeshStandardMaterial({
    color: '#53ebdc',
    emissive: '#1e6e68',
    emissiveIntensity: 0.3,
    roughness: 0.4,
  }),
  latchOpen: new T.MeshStandardMaterial({ color: '#6effef', emissive: '#53ebdc', emissiveIntensity: 0.75 }),
  latchClosed: new T.MeshStandardMaterial({ color: '#46eadb', emissive: '#1b5d5a', emissiveIntensity: 0.3 }),
  invisibleHit: new T.MeshBasicMaterial({ transparent: true, opacity: 0 }),
  pasteCross: new T.MeshBasicMaterial({ color: '#5ef0b4' }),
  pasteBlobNormal: new T.MeshStandardMaterial({
    color: '#b7c6d4',
    emissive: '#1b2b38',
    emissiveIntensity: 0.15,
    metalness: 0.45,
    roughness: 0.32,
  }),
  pasteBlobTooMuch: new T.MeshStandardMaterial({
    color: '#d4b8b8',
    emissive: '#702020',
    emissiveIntensity: 0.4,
    metalness: 0.45,
    roughness: 0.32,
  }),
  syringeTip: new T.MeshStandardMaterial({ color: '#25384b', roughness: 0.4 }),
  syringeBarrel: new T.MeshStandardMaterial({ color: '#d8e6f2', transparent: true, opacity: 0.62, roughness: 0.2 }),
  syringePaste: new T.MeshStandardMaterial({ color: '#9aaab8', metalness: 0.5, roughness: 0.35 }),
  syringeFlange: new T.MeshStandardMaterial({ color: '#53ebdc' }),
  syringeRod: new T.MeshStandardMaterial({ color: '#82b8ff' }),
  syringeCap: new T.MeshStandardMaterial({ color: '#53ebdc', emissive: '#257570', emissiveIntensity: 0.4 }),
}

const ScrewMeshAndDriver = React.memo(function ScrewMeshAndDriver({
  def,
  placed,
  progress,
  aligned,
  screwdriverMode,
  onClick,
}: {
  def: ScrewDef
  placed: boolean
  progress: number
  aligned: boolean
  screwdriverMode: boolean
  onClick: () => void
}) {
  const n = useMemo(() => new T.Vector3(...def.normal).normalize(), [def.normal])
  const quat = useMemo(() => new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), n), [n])

  const pullOut = placed ? (1 - progress) * 0.22 : 0.018
  const spinAngle = -progress * Math.PI * 10
  const pos: [number, number, number] = [
    def.pos[0] + n.x * pullOut,
    def.pos[1] + n.y * pullOut,
    def.pos[2] + n.z * pullOut,
  ]

  const headMat = aligned
    ? SHARED_MATS.screwHeadAligned
    : progress >= 1
    ? SHARED_MATS.screwHeadDone
    : SHARED_MATS.screwHeadLoose

  const haloMat = aligned
    ? SHARED_MATS.haloAligned
    : progress >= 1
    ? SHARED_MATS.haloDone
    : SHARED_MATS.haloLoose

  return (
    <group position={pos} quaternion={quat}>
      {!placed ? (
        <mesh
          geometry={SHARED_GEOS.screwEmptyRing}
          material={SHARED_MATS.screwEmptyRing}
          onClick={(e) => {
            e.stopPropagation()
            onClick()
          }}
        />
      ) : (
        <group
          rotation={[0, 0, spinAngle]}
          onClick={(e) => {
            e.stopPropagation()
            onClick()
          }}
        >
          <mesh
            position={[0, 0, -0.045]}
            rotation={[Math.PI / 2, 0, 0]}
            geometry={SHARED_GEOS.screwShaft}
            material={SHARED_MATS.screwShaft}
          />
          <mesh
            position={[0, 0, 0.02]}
            rotation={[Math.PI / 2, 0, 0]}
            geometry={SHARED_GEOS.screwHead}
            material={headMat}
          />
          <mesh position={[0, 0, 0.036]} geometry={SHARED_GEOS.screwSlotH} material={SHARED_MATS.screwSlot} />
          <mesh position={[0, 0, 0.036]} geometry={SHARED_GEOS.screwSlotV} material={SHARED_MATS.screwSlot} />
        </group>
      )}

      {placed && (aligned || screwdriverMode) && (
        <mesh position={[0, 0, 0.024]} geometry={SHARED_GEOS.screwHaloRing} material={haloMat} />
      )}

      {placed && aligned && (
        <group rotation={[0, 0, spinAngle]} position={[0, 0, 0.036]}>
          <mesh
            position={[0, 0, 0.035]}
            rotation={[Math.PI / 2, 0, 0]}
            geometry={SHARED_GEOS.driverBit}
            material={SHARED_MATS.driverBit}
          />
          <mesh
            position={[0, 0, 0.26]}
            rotation={[Math.PI / 2, 0, 0]}
            geometry={SHARED_GEOS.driverShaft}
            material={SHARED_MATS.driverShaft}
          />
          <mesh
            position={[0, 0, 0.49]}
            rotation={[Math.PI / 2, 0, 0]}
            geometry={SHARED_GEOS.driverCollar}
            material={SHARED_MATS.driverCollar}
          />
          <mesh
            position={[0, 0, 0.69]}
            rotation={[Math.PI / 2, 0, 0]}
            geometry={SHARED_GEOS.driverHandle}
            material={SHARED_MATS.driverHandle}
          />
        </group>
      )}
    </group>
  )
})

function DragPartDropZone3D({
  partId,
  hovered,
  meshRef,
}: {
  partId: TrainingPartId
  hovered: boolean
  meshRef: React.RefObject<T.Mesh>
}) {
  const zone = getPartDef(partId).dropZone
  const boxGeo = useMemo(() => new T.BoxGeometry(...zone.size), [zone.size])
  const edgesGeo = useMemo(() => new T.EdgesGeometry(boxGeo), [boxGeo])

  useEffect(() => {
    return () => {
      boxGeo.dispose()
      edgesGeo.dispose()
    }
  }, [boxGeo, edgesGeo])

  return (
    <group position={zone.pos}>
      <mesh ref={meshRef} geometry={boxGeo}>
        <meshBasicMaterial
          color={hovered ? '#7afff0' : '#53ebdc'}
          transparent
          opacity={hovered ? 0.36 : 0.18}
          depthWrite={false}
        />
      </mesh>
      <lineSegments geometry={edgesGeo}>
        <lineBasicMaterial color={hovered ? '#ffffff' : '#53ebdc'} transparent opacity={hovered ? 0.95 : 0.72} />
      </lineSegments>
    </group>
  )
}

function RamLatches3D({
  latchesOpen,
  onToggleLatch,
}: {
  latchesOpen: Record<RamTrainingSlot, boolean>
  onToggleLatch: (slot: RamTrainingSlot) => void
}) {
  const { invalidate } = useThree()
  const topA2 = useRef<T.Group>(null)
  const botA2 = useRef<T.Group>(null)
  const topB2 = useRef<T.Group>(null)
  const botB2 = useRef<T.Group>(null)

  useEffect(() => {
    invalidate()
  }, [latchesOpen.ram_a2, latchesOpen.ram_b2, invalidate])

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt)
    const speed = Math.min(1, dt * 11)
    const a2Target = latchesOpen.ram_a2 ? 0.78 : 0
    const b2Target = latchesOpen.ram_b2 ? 0.78 : 0

    let moving = false
    const step = (grp: T.Group | null, target: number) => {
      if (!grp) return
      const diff = target - grp.rotation.x
      if (Math.abs(diff) > 0.002) {
        grp.rotation.x += diff * speed
        moving = true
      } else if (grp.rotation.x !== target) {
        grp.rotation.x = target
      }
    }

    step(topA2.current, -a2Target)
    step(botA2.current, a2Target)
    step(topB2.current, -b2Target)
    step(botB2.current, b2Target)

    if (moving) invalidate()
  })

  const renderPair = (
    slot: RamTrainingSlot,
    worldX: number,
    topRef: React.RefObject<T.Group>,
    botRef: React.RefObject<T.Group>
  ) => {
    const mat = latchesOpen[slot] ? SHARED_MATS.latchOpen : SHARED_MATS.latchClosed
    return (
      <group key={slot}>
        <group
          ref={topRef}
          position={[worldX, 1.19, -0.32]}
          onClick={(e) => {
            e.stopPropagation()
            onToggleLatch(slot)
          }}
        >
          <mesh position={[0, 0.035, 0.02]} geometry={SHARED_GEOS.ramLatchBox} material={mat} />
        </group>
        <group
          ref={botRef}
          position={[worldX, 0.15, -0.32]}
          onClick={(e) => {
            e.stopPropagation()
            onToggleLatch(slot)
          }}
        >
          <mesh position={[0, -0.035, 0.02]} geometry={SHARED_GEOS.ramLatchBox} material={mat} />
        </group>
      </group>
    )
  }

  return (
    <>
      {renderPair('ram_a2', 0.16, topA2, botA2)}
      {renderPair('ram_b2', 0.40, topB2, botB2)}
    </>
  )
}

function PcieLatch3D({
  latchOpen,
  onToggle,
}: {
  latchOpen: boolean
  onToggle: () => void
}) {
  const { invalidate } = useThree()
  const latchRef = useRef<T.Group>(null)

  useEffect(() => {
    invalidate()
  }, [latchOpen, invalidate])

  useFrame((_, rawDt) => {
    if (!latchRef.current) return
    const target = latchOpen ? -0.82 : 0
    const diff = target - latchRef.current.rotation.z
    if (Math.abs(diff) > 0.002) {
      latchRef.current.rotation.z += diff * Math.min(1, Math.min(0.05, rawDt) * 11)
      invalidate()
    } else if (latchRef.current.rotation.z !== target) {
      latchRef.current.rotation.z = target
    }
  })

  const mat = latchOpen ? SHARED_MATS.latchOpen : SHARED_MATS.latchClosed

  return (
    <group
      ref={latchRef}
      position={[0.25, -0.25, -0.325]}
      onClick={(e) => {
        e.stopPropagation()
        onToggle()
      }}
    >
      <mesh position={[0.02, 0, 0]} geometry={SHARED_GEOS.pcieLatchBody} material={mat} />
      <mesh position={[0.07, -0.02, 0.01]} geometry={SHARED_GEOS.pcieLatchWing} material={mat} />
    </group>
  )
}

function ThermalPasteRig3D({
  pasteAmount,
  pasteX,
  pasteY,
  pasteModeActive,
  onAimPaste,
}: {
  pasteAmount: number
  pasteX: number
  pasteY: number
  pasteModeActive: boolean
  onAimPaste: (x: number, y: number) => void
}) {
  const lastAimTimeRef = useRef(0)
  const analysis = evaluatePaste({ pasteAmount, pasteX, pasteY })
  const ihsCenter: [number, number, number] = [-0.54, 0.76, -0.232]
  const localX = pasteX * 0.165
  const localY = pasteY * 0.165

  const blobRadius = pasteAmount > 0.01 ? 0.018 + Math.min(1.35, pasteAmount) * 0.115 : 0
  const blobHeight = pasteAmount > 0.01 ? 0.008 + Math.min(1.1, pasteAmount) * 0.032 : 0
  const plungerPush = Math.min(0.22, pasteAmount * 0.16)
  const innerPasteLen = Math.max(0.03, 0.24 - plungerPush * 0.8)

  const handlePlaneMove = (e: ThreeEvent<PointerEvent>) => {
    if (!pasteModeActive || pasteAmount >= 0.05) return
    e.stopPropagation()
    const now = performance.now()
    if (now - lastAimTimeRef.current < 28) return
    lastAimTimeRef.current = now
    const lx = (e.point.x - ihsCenter[0]) / 0.165
    const ly = (e.point.y - ihsCenter[1]) / 0.165
    onAimPaste(lx, ly)
  }

  return (
    <group position={ihsCenter}>
      {pasteModeActive && (
        <mesh
          position={[0, 0, 0.004]}
          geometry={SHARED_GEOS.pasteHitPlane}
          material={SHARED_MATS.invisibleHit}
          onPointerMove={handlePlaneMove}
        />
      )}

      {pasteModeActive && (
        <group position={[0, 0, 0.001]}>
          <mesh geometry={SHARED_GEOS.pasteIdealRing}>
            <meshBasicMaterial
              color={analysis.status === 'ideal' ? '#5ef0b4' : analysis.status === 'too_much' ? '#ff6b6b' : '#53ebdc'}
              side={T.DoubleSide}
              transparent
              opacity={0.9}
            />
          </mesh>
          <mesh geometry={SHARED_GEOS.pasteMaxRing}>
            <meshBasicMaterial
              color="#ff6b6b"
              side={T.DoubleSide}
              transparent
              opacity={pasteAmount > 0.85 ? 0.95 : 0.25}
            />
          </mesh>
          <mesh geometry={SHARED_GEOS.pasteCrossH} material={SHARED_MATS.pasteCross} />
          <mesh geometry={SHARED_GEOS.pasteCrossV} material={SHARED_MATS.pasteCross} />
        </group>
      )}

      {blobRadius > 0 && (
        <mesh
          position={[localX, localY, -0.003]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[blobRadius, Math.max(blobRadius * 0.28, blobHeight), blobRadius]}
          geometry={SHARED_GEOS.pasteUnitBlob}
          material={analysis.status === 'too_much' ? SHARED_MATS.pasteBlobTooMuch : SHARED_MATS.pasteBlobNormal}
        />
      )}

      {pasteModeActive && (
        <group position={[localX, localY, 0.025]} rotation={[0.42, -0.22, 0]}>
          <mesh
            position={[0, 0, 0.06]}
            rotation={[Math.PI / 2, 0, 0]}
            geometry={SHARED_GEOS.syringeTip}
            material={SHARED_MATS.syringeTip}
          />
          <mesh
            position={[0, 0, 0.26]}
            rotation={[Math.PI / 2, 0, 0]}
            geometry={SHARED_GEOS.syringeBarrel}
            material={SHARED_MATS.syringeBarrel}
          />
          <mesh
            position={[0, 0, 0.18 + plungerPush * 0.35]}
            rotation={[Math.PI / 2, 0, 0]}
            scale={[1, innerPasteLen, 1]}
            geometry={SHARED_GEOS.syringeUnitPaste}
            material={SHARED_MATS.syringePaste}
          />
          <mesh
            position={[0, 0, 0.41]}
            rotation={[Math.PI / 2, 0, 0]}
            geometry={SHARED_GEOS.syringeFlange}
            material={SHARED_MATS.syringeFlange}
          />
          <group position={[0, 0, -plungerPush]}>
            <mesh
              position={[0, 0, 0.54]}
              rotation={[Math.PI / 2, 0, 0]}
              geometry={SHARED_GEOS.syringeRod}
              material={SHARED_MATS.syringeRod}
            />
            <mesh
              position={[0, 0, 0.68]}
              rotation={[Math.PI / 2, 0, 0]}
              geometry={SHARED_GEOS.syringeCap}
              material={SHARED_MATS.syringeCap}
            />
          </group>
        </group>
      )}
    </group>
  )
}

function BoardAlignGhost3D({ aligned }: { aligned: boolean }) {
  const { invalidate } = useThree()
  const ref = useRef<T.Group>(null)

  useEffect(() => {
    invalidate()
  }, [aligned, invalidate])

  useFrame((_, rawDt) => {
    if (!ref.current) return
    const targetZ = aligned ? 0 : 0.21
    const diff = targetZ - ref.current.rotation.z
    if (Math.abs(diff) > 0.002) {
      ref.current.rotation.z += diff * Math.min(1, Math.min(0.05, rawDt) * 10)
      invalidate()
    } else if (ref.current.rotation.z !== targetZ) {
      ref.current.rotation.z = targetZ
    }
  })

  return (
    <group ref={ref} position={[-0.30, 0.38, -0.39]}>
      <mesh>
        <boxGeometry args={[2.04, 1.92, 0.04]} />
        <meshBasicMaterial
          color={aligned ? '#5ef0b4' : '#ffd166'}
          transparent
          opacity={aligned ? 0.16 : 0.11}
          depthWrite={false}
        />
      </mesh>
    </group>
  )
}

interface CachedPartObj {
  sig: string
  obj: T.Group
  fans: T.Object3D[]
}

function TrainingWorld({
  state,
  settings,
  gfx,
  pageVisible,
  screwdriverMode,
  alignedScrewId,
  pasteModeActive,
  draggedItem,
  hoveredDropPart,
  hoveredDropHeader,
  selectedCableId,
  showCableLabels,
  cameraFocus,
  headerLabelsRef,
  raycastRef,
  perfEnabled,
  onPerfSample,
  onContextLost,
  onSceneClick,
  onAimPaste,
  onClearFocus,
}: {
  state: TrainingState
  settings: Settings
  gfx: GraphicsPresetConfig
  pageVisible: boolean
  screwdriverMode: boolean
  alignedScrewId: ScrewId | null
  pasteModeActive: boolean
  draggedItem: TrainingDragItem | null
  hoveredDropPart: boolean
  hoveredDropHeader: HeaderId | null
  selectedCableId: CableId | null
  showCableLabels: boolean
  cameraFocus: { preset: CameraPreset; seq: number } | null
  headerLabelsRef: React.MutableRefObject<HeaderLabelRefs>
  raycastRef: React.MutableRefObject<TrainingRaycastApi | null>
  perfEnabled: boolean
  onPerfSample: (snap: PerfSnapshot) => void
  onContextLost: () => void
  onSceneClick: (ev: TrainingClickEvent) => void
  onAimPaste: (x: number, y: number) => void
  onClearFocus: () => void
}) {
  const { camera, gl, size, invalidate } = useThree()
  const orbit = useRef<OrbitControls>()
  const projVec = useMemo(() => new T.Vector3(), [])
  const raycaster = useMemo(() => new T.Raycaster(), [])
  const ndc = useMemo(() => new T.Vector2(), [])
  const prevLblCoords = useRef<Partial<Record<HeaderId, [number, number]>>>({})
  const dragZoneMeshRef = useRef<T.Mesh>(null)
  const dampingRef = useRef(false)
  const prevCamPos = useRef(new T.Vector3())
  const prevTargetPos = useRef(new T.Vector3())

  const lerpRef = useRef<{ pos: T.Vector3; target: T.Vector3; active: boolean }>({
    pos: new T.Vector3(1.6, 1.4, 7.6),
    target: new T.Vector3(1.1, -0.35, 0),
    active: false,
  })

  // Static workbenches — built ONCE, never rebuilt
  const staticBenches = useMemo(() => buildStaticBenches(), [])
  useEffect(() => () => disposeTrainingGroup(staticBenches), [staticBenches])

  const unplacedScrewCount = useMemo(
    () => SCREWS.filter((s) => !state.screws[s.id].placed).length,
    [state.screws]
  )
  const pendingCableIds = useMemo(
    () => CABLES.filter((c) => !state.cables[c.id].connected).map((c) => c.id),
    [state.cables]
  )

  const toolsGroup = useMemo(
    () =>
      buildToolsGroup({
        unplacedScrewCount,
        pendingCableIds,
        equippedScrewdriver: Boolean(alignedScrewId),
        pasteModeActive,
      }),
    [unplacedScrewCount, pendingCableIds, alignedScrewId, pasteModeActive]
  )
  useEffect(() => () => disposeTrainingGroup(toolsGroup), [toolsGroup])

  // Incremental per-part cache for BOTH table parts and installed parts!
  // Changing CPU lever only updates board; rotating CPU only updates CPU; etc.
  const tablePartsRoot = useMemo(() => new T.Group(), [])
  const installedPartsRoot = useMemo(() => new T.Group(), [])
  const tableCacheRef = useRef<Partial<Record<TrainingPartId, CachedPartObj>>>({})
  const installedCacheRef = useRef<Partial<Record<TrainingPartId, CachedPartObj>>>({})
  const installedFansRef = useRef<T.Object3D[]>([])

  useEffect(() => {
    const tCache = tableCacheRef.current
    const iCache = installedCacheRef.current

    for (const part of TRAINING_PARTS) {
      const id = part.id
      const isInstalled = state.partsInstalled[id]

      // Table part signature (only changes when this specific part's table visual changes)
      const tableSig = isInstalled
        ? ''
        : id === 'cpu'
        ? `t:${state.cpuRotation}`
        : id === 'ram_a2' || id === 'ram_b2'
        ? `t:${state.ramNotchAligned}`
        : id === 'psu'
        ? `t:${state.psuFanDown}`
        : 't:static'

      const curTable = tCache[id]
      if (curTable && curTable.sig !== tableSig) {
        tablePartsRoot.remove(curTable.obj)
        disposeTrainingGroup(curTable.obj)
        delete tCache[id]
      }
      if (tableSig && !tCache[id]) {
        const obj = buildTablePartObject(id, {
          cpuRotation: state.cpuRotation,
          ramNotchAligned: state.ramNotchAligned,
          psuFanDown: state.psuFanDown,
        })
        tablePartsRoot.add(obj)
        tCache[id] = { sig: tableSig, obj, fans: [] }
      }

      // Installed part signature (only changes when this specific installed part's visual changes)
      const instSig = !isInstalled
        ? ''
        : id === 'board'
        ? `i:${state.cpuLeverOpen}`
        : id === 'cpu'
        ? `i:${state.cpuRotation}`
        : id === 'ram_a2' || id === 'ram_b2' || id === 'cooler' || id === 'gpu'
        ? `i:${state.poweredOn}`
        : id === 'psu'
        ? `i:${state.psuFanDown}:${state.poweredOn}`
        : 'i:static'

      const curInst = iCache[id]
      if (curInst && curInst.sig !== instSig) {
        installedPartsRoot.remove(curInst.obj)
        disposeTrainingGroup(curInst.obj)
        delete iCache[id]
      }
      if (instSig && !iCache[id]) {
        const obj = buildPartMesh(id, {
          poweredOn: state.poweredOn,
          cpuLeverOpen: state.cpuLeverOpen,
          cpuRotation: state.cpuRotation,
          ramNotchAligned: state.ramNotchAligned,
          psuFanDown: state.psuFanDown,
          onTable: false,
        })
        obj.position.set(...part.mountPos)
        installedPartsRoot.add(obj)
        iCache[id] = { sig: instSig, obj, fans: collectAnimatedNodes(obj).fans }
      }
    }

    const fans: T.Object3D[] = []
    for (const part of TRAINING_PARTS) {
      const entry = iCache[part.id]
      if (entry) {
        for (const f of entry.fans) fans.push(f)
      }
    }
    installedFansRef.current = fans
    invalidate()
  }, [
    state.partsInstalled,
    state.poweredOn,
    state.cpuLeverOpen,
    state.cpuRotation,
    state.ramNotchAligned,
    state.psuFanDown,
    tablePartsRoot,
    installedPartsRoot,
    invalidate,
  ])

  useEffect(() => {
    return () => {
      for (const part of TRAINING_PARTS) {
        const t = tableCacheRef.current[part.id]
        if (t) {
          tablePartsRoot.remove(t.obj)
          disposeTrainingGroup(t.obj)
          delete tableCacheRef.current[part.id]
        }
        const i = installedCacheRef.current[part.id]
        if (i) {
          installedPartsRoot.remove(i.obj)
          disposeTrainingGroup(i.obj)
          delete installedCacheRef.current[part.id]
        }
      }
    }
  }, [tablePartsRoot, installedPartsRoot])

  const caseEntry = useMemo(() => {
    const obj = buildTrainingCase(state.sidePanelOpen, state.pcieCoverRemoved, state.poweredOn)
    return { obj, fans: collectAnimatedNodes(obj).fans }
  }, [state.sidePanelOpen, state.pcieCoverRemoved, state.poweredOn])
  useEffect(() => () => disposeTrainingGroup(caseEntry.obj), [caseEntry])

  const cablesGroup = useMemo(() => buildConnectedCablesGroup(state.cables), [state.cables])
  useEffect(() => () => disposeTrainingGroup(cablesGroup), [cablesGroup])

  const activeHeaders = useMemo(
    () => HEADERS.filter((h) => !h.requiresPart || state.partsInstalled[h.requiresPart]),
    [state.partsInstalled]
  )

  // Clean WebGL context loss handler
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
    raycastRef.current = {
      raycastPart: (clientX: number, clientY: number) => {
        const rect = gl.domElement.getBoundingClientRect()
        if (!rect.width || !rect.height) return false
        ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1
        ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1
        camera.updateMatrixWorld()
        raycaster.setFromCamera(ndc, camera)

        if (dragZoneMeshRef.current && raycaster.intersectObject(dragZoneMeshRef.current, false).length > 0) {
          return true
        }
        const targets: T.Object3D[] = [caseEntry.obj, installedPartsRoot]
        return raycaster.intersectObjects(targets, true).length > 0
      },
      raycastHeader: (clientX: number, clientY: number): HeaderId | null => {
        const rect = gl.domElement.getBoundingClientRect()
        if (!rect.width || !rect.height) return null
        camera.updateMatrixWorld()
        let bestId: HeaderId | null = null
        let bestDist = 72
        for (const h of activeHeaders) {
          projVec.set(h.pos[0], h.pos[1], h.pos[2] + 0.04).project(camera)
          if (projVec.z > 1) continue
          const sx = rect.left + (projVec.x * 0.5 + 0.5) * rect.width
          const sy = rect.top + (0.5 - projVec.y * 0.5) * rect.height
          const d = Math.hypot(clientX - sx, clientY - sy)
          if (d < bestDist) {
            bestDist = d
            bestId = h.id
          }
        }
        return bestId
      },
    }
    return () => {
      raycastRef.current = null
    }
  }, [gl, camera, ndc, raycaster, projVec, caseEntry, installedPartsRoot, activeHeaders, raycastRef])

  useEffect(() => {
    const c = new OrbitControls(camera, gl.domElement)
    c.enablePan = true
    c.enableDamping = true
    c.dampingFactor = 0.08
    c.minDistance = 0.7
    c.maxDistance = 14
    c.maxPolarAngle = Math.PI * 0.56
    c.target.set(1.1, -0.35, 0)
    c.update()

    const onControlStart = () => {
      lerpRef.current.active = false
      dampingRef.current = true
      invalidate()
    }
    const onControlChange = () => {
      dampingRef.current = true
      invalidate()
    }
    c.addEventListener('start', onControlStart)
    c.addEventListener('change', onControlChange)
    orbit.current = c
    return () => {
      c.removeEventListener('start', onControlStart)
      c.removeEventListener('change', onControlChange)
      c.dispose()
    }
  }, [camera, gl, invalidate])

  const cameraLocked = Boolean(alignedScrewId || pasteModeActive || draggedItem)

  useEffect(() => {
    if (orbit.current) {
      orbit.current.enabled = !cameraLocked
    }
  }, [cameraLocked])

  useEffect(() => {
    if (!alignedScrewId) return
    const def = SCREWS.find((s) => s.id === alignedScrewId)
    if (!def) return
    const n = new T.Vector3(...def.normal).normalize()
    const target = new T.Vector3(...def.pos).addScaledVector(n, 0.12)
    target.y -= 0.06
    const offset = new T.Vector3(0.26, 0.20, 0.24)
    if (Math.abs(n.x) > 0.5) offset.set(-0.2, 0.24, 0.42)
    const camPos = new T.Vector3(...def.pos).addScaledVector(n, 1.32).add(offset)
    lerpRef.current = { pos: camPos, target, active: true }
    invalidate()
  }, [alignedScrewId, invalidate])

  useEffect(() => {
    if (!pasteModeActive) return
    lerpRef.current = {
      pos: new T.Vector3(-0.34, 0.86, 0.72),
      target: new T.Vector3(-0.54, 0.70, -0.24),
      active: true,
    }
    invalidate()
  }, [pasteModeActive, invalidate])

  useEffect(() => {
    if (!cameraFocus || cameraLocked) return
    lerpRef.current = {
      pos: new T.Vector3(...cameraFocus.preset.pos),
      target: new T.Vector3(...cameraFocus.preset.target),
      active: true,
    }
    invalidate()
  }, [cameraFocus, cameraLocked, invalidate])

  // Re-project cable header labels & re-render on state/layout changes
  useEffect(() => {
    prevLblCoords.current = {}
    invalidate()
  }, [
    showCableLabels,
    size.width,
    size.height,
    state.cables,
    state.screws,
    state.pasteAmount,
    state.pasteX,
    state.pasteY,
    state.sidePanelOpen,
    state.pcieCoverRemoved,
    state.pcieLatchOpen,
    state.poweredOn,
    settings.fanAnimations,
    hoveredDropPart,
    hoveredDropHeader,
    selectedCableId,
    draggedItem,
    pageVisible,
    invalidate,
  ])

  useFrame((_, rawDt) => {
    if (!pageVisible) return
    const dt = Math.min(0.05, rawDt)
    const c = orbit.current
    if (!c) return

    let needsMoreFrames = false

    if (lerpRef.current.active) {
      const alpha = Math.min(1, dt * 6.8)
      camera.position.lerp(lerpRef.current.pos, alpha)
      c.target.lerp(lerpRef.current.target, alpha)
      c.update()
      if (
        camera.position.distanceTo(lerpRef.current.pos) < 0.025 &&
        c.target.distanceTo(lerpRef.current.target) < 0.025
      ) {
        camera.position.copy(lerpRef.current.pos)
        c.target.copy(lerpRef.current.target)
        c.update()
        lerpRef.current.active = false
        dampingRef.current = false
        if (!cameraLocked) onClearFocus()
      } else {
        needsMoreFrames = true
      }
    } else if (dampingRef.current) {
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

    // Spin pre-collected fans directly — ZERO scene graph traversal!
    if (state.poweredOn && settings.fanAnimations) {
      const step = dt * 12
      for (let i = 0; i < caseEntry.fans.length; i++) {
        caseEntry.fans[i].rotation.z -= step
      }
      const pFans = installedFansRef.current
      for (let i = 0; i < pFans.length; i++) {
        pFans[i].rotation.z -= step
      }
      if (caseEntry.fans.length > 0 || pFans.length > 0) {
        needsMoreFrames = true
      }
    }

    if (showCableLabels) {
      camera.updateMatrixWorld()
      for (const h of activeHeaders) {
        const node = headerLabelsRef.current[h.id]
        if (!node) continue
        projVec.set(h.pos[0], h.pos[1], h.pos[2] + 0.05).project(camera)
        if (projVec.z > 1) {
          node.style.opacity = '0'
          node.style.visibility = 'hidden'
          node.style.pointerEvents = 'none'
          node.tabIndex = -1
          continue
        }
        const x = Math.round((projVec.x * 0.5 + 0.5) * size.width * 10) / 10
        const y = Math.round((0.5 - projVec.y * 0.5) * size.height * 10) / 10
        const prev = prevLblCoords.current[h.id]
        if (!prev || Math.abs(prev[0] - x) >= 0.4 || Math.abs(prev[1] - y) >= 0.4) {
          prevLblCoords.current[h.id] = [x, y]
          node.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -120%)`
        }
        node.style.visibility = 'visible'
        node.style.pointerEvents = 'auto'
        node.style.opacity = '1'
        node.tabIndex = 0
      }
    }

    if (needsMoreFrames) {
      invalidate()
    }
  })

  const handleGroupClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      let cur: T.Object3D | null = e.object
      while (cur) {
        if (cur.userData.trainingClick) {
          e.stopPropagation()
          onSceneClick(cur.userData.trainingClick as TrainingClickEvent)
          return
        }
        cur = cur.parent
      }
    },
    [onSceneClick]
  )

  const activeScrews = useMemo(
    () => SCREWS.filter((s) => state.partsInstalled[s.part]),
    [state.partsInstalled]
  )

  return (
    <>
      <ambientLight intensity={state.poweredOn ? 1.75 : 1.55} />
      <directionalLight position={[4, 7, 6]} intensity={gfx.rimLight ? 2.7 : 3.2} />
      {gfx.rimLight && <directionalLight color="#43cdef" position={[-4, 2, -4]} intensity={1.8} />}
      {state.poweredOn && gfx.pointLight && (
        <pointLight color="#5ef0b4" position={[0, 0.3, 1.4]} intensity={2.2} distance={6} />
      )}

      <primitive object={staticBenches} />
      <primitive object={toolsGroup} onClick={handleGroupClick} />
      <primitive object={tablePartsRoot} onClick={handleGroupClick} />
      <primitive object={caseEntry.obj} onClick={handleGroupClick} />
      <primitive object={cablesGroup} onClick={handleGroupClick} />
      <primitive object={installedPartsRoot} onClick={handleGroupClick} />

      {state.sidePanelOpen && !state.partsInstalled.board && (
        <BoardAlignGhost3D aligned={state.boardAligned} />
      )}

      {draggedItem?.kind === 'part' && !state.partsInstalled[draggedItem.partId] && (
        <DragPartDropZone3D partId={draggedItem.partId} hovered={hoveredDropPart} meshRef={dragZoneMeshRef} />
      )}

      {state.partsInstalled.board && (
        <>
          <RamLatches3D
            latchesOpen={state.ramLatchesOpen}
            onToggleLatch={(slot) => onSceneClick({ type: 'ramLatch', slot })}
          />
          <PcieLatch3D
            latchOpen={state.pcieLatchOpen}
            onToggle={() => onSceneClick({ type: 'pcieLatch' })}
          />
        </>
      )}

      {state.partsInstalled.cpu && !state.partsInstalled.cooler && (
        <ThermalPasteRig3D
          pasteAmount={state.pasteAmount}
          pasteX={state.pasteX}
          pasteY={state.pasteY}
          pasteModeActive={pasteModeActive}
          onAimPaste={onAimPaste}
        />
      )}

      {activeScrews.map((s) => {
        const st = state.screws[s.id]
        return (
          <ScrewMeshAndDriver
            key={s.id}
            def={s}
            placed={st.placed}
            progress={st.progress}
            aligned={alignedScrewId === s.id}
            screwdriverMode={screwdriverMode}
            onClick={() => onSceneClick({ type: 'screw', screwId: s.id })}
          />
        )
      })}

      {activeHeaders.map((h) => {
        const activeCableId = draggedItem?.kind === 'cable' ? draggedItem.cableId : selectedCableId
        const isConnected = CABLES.some(
          (cDef) => cDef.targetHeaderId === h.id && state.cables[cDef.id].connected
        )
        const isExpected = activeCableId
          ? CABLES.find((c) => c.id === activeCableId)?.targetHeaderId === h.id
          : false
        const isDragHover = hoveredDropHeader === h.id
        const radius = isDragHover ? 0.052 : activeCableId ? 0.038 : 0.026
        return (
          <mesh
            key={h.id}
            position={[h.pos[0], h.pos[1], h.pos[2] + 0.035]}
            scale={[radius, radius, radius]}
            geometry={SHARED_GEOS.headerSphere}
            onClick={(e) => {
              e.stopPropagation()
              onSceneClick({ type: 'header', headerId: h.id })
            }}
          >
            <meshStandardMaterial
              color={isDragHover ? '#ffffff' : isConnected ? '#5ef0b4' : isExpected ? '#ffffff' : h.color}
              emissive={h.color}
              emissiveIntensity={isDragHover ? 1.2 : activeCableId ? 0.9 : 0.45}
              transparent
              opacity={isConnected ? 0.45 : 0.95}
            />
          </mesh>
        )
      })}

      <gridHelper args={[16, gfx.gridDivisions, '#375366', '#213445']} position={[1.8, -1.732, 0]} />
      {perfEnabled && <PerfProbe onSample={onPerfSample} />}
    </>
  )
}

export function TrainingScene({
  state,
  settings,
  screwdriverMode,
  alignedScrewId,
  pasteModeActive,
  draggedItem,
  selectedCableId,
  showCableLabels,
  cameraFocus,
  onSceneClick,
  onDropPart,
  onDropCableOnHeader,
  onDropMiss,
  onAimPaste,
  onClearFocus,
  onScrewPointerDown,
  onScrewPointerStop,
  onPastePointerDown,
  onPastePointerStop,
}: {
  state: TrainingState
  settings: Settings
  screwdriverMode: boolean
  alignedScrewId: ScrewId | null
  pasteModeActive: boolean
  draggedItem: TrainingDragItem | null
  selectedCableId: CableId | null
  showCableLabels: boolean
  cameraFocus: { preset: CameraPreset; seq: number } | null
  onSceneClick: (ev: TrainingClickEvent) => void
  onDropPart: (partId: TrainingPartId) => void
  onDropCableOnHeader: (cableId: CableId, headerId: HeaderId) => void
  onDropMiss: (msg: string) => void
  onAimPaste: (x: number, y: number) => void
  onClearFocus: () => void
  onScrewPointerDown: (mode: 'tighten' | 'loosen') => void
  onScrewPointerStop: () => void
  onPastePointerDown: () => void
  onPastePointerStop: () => void
}) {
  const [contextLost, setContextLost] = useState(false)
  const [hoveredDropPart, setHoveredDropPart] = useState(false)
  const [hoveredDropHeader, setHoveredDropHeader] = useState<HeaderId | null>(null)
  const [perfSnap, setPerfSnap] = useState<PerfSnapshot | null>(null)
  const headerLabelsRef = useRef<HeaderLabelRefs>({})
  const raycastRef = useRef<TrainingRaycastApi | null>(null)

  const pageVisible = usePageVisible()
  const perfEnabled = useMemo(isPerfOverlayEnabled, [])
  const gfx = useMemo(() => getGraphicsConfig(settings.graphicsQuality), [settings.graphicsQuality])
  const handleContextLost = useCallback(() => setContextLost(true), [])

  const activeHeaders = useMemo(
    () => HEADERS.filter((h) => !h.requiresPart || state.partsInstalled[h.requiresPart]),
    [state.partsInstalled]
  )

  return (
    <div
      className={
        'training-viewport ' +
        (alignedScrewId || pasteModeActive ? 'screw-locked ' : '') +
        (hoveredDropPart || hoveredDropHeader ? 'drop-ready' : '')
      }
      onDragOver={(e) => {
        if (!draggedItem) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        if (draggedItem.kind === 'part') {
          const hit = raycastRef.current?.raycastPart(e.clientX, e.clientY, draggedItem.partId) ?? false
          setHoveredDropPart((prev) => (prev === hit ? prev : hit))
          setHoveredDropHeader((prev) => (prev === null ? prev : null))
        } else {
          const direct = (e.target as Element).closest<HTMLButtonElement>('[data-header-id]')?.dataset
            .headerId as HeaderId | undefined
          const hitHdr = direct ?? raycastRef.current?.raycastHeader(e.clientX, e.clientY) ?? null
          setHoveredDropHeader((prev) => (prev === hitHdr ? prev : hitHdr))
          setHoveredDropPart((prev) => (prev === false ? prev : false))
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setHoveredDropPart(false)
          setHoveredDropHeader(null)
        }
      }}
      onDrop={(e) => {
        e.preventDefault()
        setHoveredDropPart(false)
        setHoveredDropHeader(null)
        const raw = e.dataTransfer.getData('text/plain')
        const item: TrainingDragItem | null =
          draggedItem ??
          (raw.startsWith('part:')
            ? { kind: 'part', partId: raw.slice(5) as TrainingPartId }
            : raw.startsWith('cable:')
            ? { kind: 'cable', cableId: raw.slice(6) as CableId }
            : null)
        if (!item) return

        if (item.kind === 'part') {
          const hit = raycastRef.current?.raycastPart(e.clientX, e.clientY, item.partId) ?? false
          if (hit) onDropPart(item.partId)
          else onDropMiss('Parçayı kasanın içindeki işaretli bölgeye sürükleyip bırak.')
        } else {
          const direct = (e.target as Element).closest<HTMLButtonElement>('[data-header-id]')?.dataset
            .headerId as HeaderId | undefined
          const hitHdr = direct ?? raycastRef.current?.raycastHeader(e.clientX, e.clientY) ?? null
          if (hitHdr) onDropCableOnHeader(item.cableId, hitHdr)
          else onDropMiss('Kabloyu anakart veya disk üzerindeki 3D başlık etiketine bırak.')
        }
      }}
      onContextMenu={(e) => {
        if (alignedScrewId || screwdriverMode || pasteModeActive) {
          e.preventDefault()
        }
      }}
      onPointerDown={(e) => {
        if ((e.target as Element).closest('button')) return
        if (alignedScrewId) {
          e.preventDefault()
          if (e.button === 0) onScrewPointerDown('tighten')
          else if (e.button === 2) onScrewPointerDown('loosen')
        } else if (pasteModeActive && e.button === 0) {
          e.preventDefault()
          onPastePointerDown()
        }
      }}
      onPointerUp={() => {
        onScrewPointerStop()
        onPastePointerStop()
      }}
      onPointerCancel={() => {
        onScrewPointerStop()
        onPastePointerStop()
      }}
      onPointerLeave={() => {
        onScrewPointerStop()
        onPastePointerStop()
      }}
    >
      {contextLost ? (
        <div className="webgl-fallback">
          <p>3D WebGL bağlamı kesildi. Sağdaki panelden devam edebilir veya sahneyi yenileyebilirsin.</p>
          <button className="secondary" onClick={() => setContextLost(false)}>
            3D Sahneyi Yenile
          </button>
        </div>
      ) : (
        <Canvas
          key={gfx.antialias ? 'tr-aa' : 'tr-noaa'}
          frameloop={pageVisible ? 'demand' : 'never'}
          camera={{ position: [1.6, 1.4, 7.6], fov: 42 }}
          dpr={gfx.dpr}
          gl={{
            antialias: gfx.antialias,
            powerPreference: settings.graphicsQuality === 'low' ? 'low-power' : 'default',
          }}
          fallback={
            <div className="webgl-fallback">
              <p>3D Montaj Eğitimi için WebGL gerekiyor. Sağdaki kontrol panelinden tüm adımları sürdürebilirsin.</p>
            </div>
          }
        >
          <TrainingWorld
            state={state}
            settings={settings}
            gfx={gfx}
            pageVisible={pageVisible}
            screwdriverMode={screwdriverMode}
            alignedScrewId={alignedScrewId}
            pasteModeActive={pasteModeActive}
            draggedItem={draggedItem}
            hoveredDropPart={hoveredDropPart}
            hoveredDropHeader={hoveredDropHeader}
            selectedCableId={selectedCableId}
            showCableLabels={showCableLabels}
            cameraFocus={cameraFocus}
            headerLabelsRef={headerLabelsRef}
            raycastRef={raycastRef}
            perfEnabled={perfEnabled}
            onPerfSample={setPerfSnap}
            onContextLost={handleContextLost}
            onSceneClick={onSceneClick}
            onAimPaste={onAimPaste}
            onClearFocus={onClearFocus}
          />
        </Canvas>
      )}

      {perfEnabled && <PerfBadge snap={perfSnap} />}

      {showCableLabels &&
        activeHeaders.map((h) => {
          const activeCableId = draggedItem?.kind === 'cable' ? draggedItem.cableId : selectedCableId
          const cable = CABLES.find((c) => c.targetHeaderId === h.id)
          const isConnected = cable ? state.cables[cable.id].connected : false
          const isExpected = activeCableId ? cable?.id === activeCableId : false
          const isHoverTarget = hoveredDropHeader === h.id
          return (
            <button
              key={h.id}
              type="button"
              data-header-id={h.id}
              data-testid={`label-3d-${h.id}`}
              tabIndex={-1}
              style={{ opacity: 0, visibility: 'hidden', pointerEvents: 'none', borderColor: h.color }}
              ref={(el) => {
                headerLabelsRef.current[h.id] = el
              }}
              className={
                'scene-3d-label ' +
                (isConnected ? 'connected ' : '') +
                (isExpected ? 'expected ' : '') +
                (isHoverTarget ? 'drag-target' : '')
              }
              onClick={() => onSceneClick({ type: 'header', headerId: h.id })}
            >
              {isConnected ? '✓ ' : ''}
              {cable ? cable.shortLabel : h.id}
            </button>
          )
        })}
    </div>
  )
}

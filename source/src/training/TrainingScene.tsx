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
  BOARD_CAMERA,
  CABLES,
  CASE_IO_VIEW,
  HEADERS,
  JFP1_CAMERA,
  PIN_PITCH,
  SCREWS,
  TRAINING_PARTS,
  getCableDef,
  getPartDef,
  isDragLead,
  type CableId,
  type CameraPreset,
  type HeaderId,
  type ScrewDef,
  type ScrewId,
  type TrainingPartId,
  type XYZ,
} from './trainingData'
import { BOARD_HOLD_Z, BOARD_TARGET, motherboardAlignment, type MotherboardPose } from './boardMount'
import { MotherboardPreview } from './MotherboardPreview'
import { evaluatePaste, isScrewSecured, isScrewStripped, type InspectablePart, type RamTrainingSlot, type ScrewStatus, type TrainingState } from './trainingEngine'
import {
  CPU_LEVER_OPEN_ANGLE,
  applyWorkshopFinish,
  buildConnectedCablesGroup,
  buildPartMesh,
  buildStaticBenches,
  buildTablePartObject,
  buildToolsGroup,
  buildTrainingCase,
  disposeTrainingGroup,
} from './trainingModels'
import { LooseCableLead, useCableLeads, type LeadControls } from './PsuLeads'
import { headerAnchor, pickHeader } from './psuCableMotion'
import { FrontPanel, frontPairAt } from './FrontPanel'
import type { FrontPlugId } from './trainingData'

export type TrainingClickEvent =
  | { type: 'pcieCover' }
  | { type: 'powerButton' }
  | { type: 'tray' }
  | { type: 'screwdriver' }
  | { type: 'pasteSyringe' }
  | { type: 'cables' }
  | { type: 'cpuLever' }
  | { type: 'ramLatch'; slot: RamTrainingSlot }
  | { type: 'pcieLatch' }
  | { type: 'tablePart'; partId: TrainingPartId }
  | { type: 'screw'; screwId: ScrewId }
  | { type: 'header'; headerId: HeaderId }
  | { type: 'cable'; cableId: CableId }

export type TrainingDragItem =
  | { kind: 'part'; partId: TrainingPartId }
  | { kind: 'cable'; cableId: CableId }

export type TrainingLatchId = 'cpu' | RamTrainingSlot | 'gpu'

const RAM_LATCH_X: Record<RamTrainingSlot, number> = { ram_a2: 0.16, ram_b2: 0.40 }
const RAM_LATCH_TOP_Y = 1.19
const RAM_LATCH_Z = -0.32
const PCIE_LATCH_POS: XYZ = [0.25, -0.25, -0.325]
const LATCH_ANCHORS: Record<TrainingLatchId, XYZ> = {
  cpu: [-0.24, 0.76, -0.28],
  ram_a2: [RAM_LATCH_X.ram_a2, RAM_LATCH_TOP_Y + 0.035, RAM_LATCH_Z + 0.07],
  ram_b2: [RAM_LATCH_X.ram_b2, RAM_LATCH_TOP_Y + 0.035, RAM_LATCH_Z + 0.07],
  gpu: [PCIE_LATCH_POS[0] + 0.05, PCIE_LATCH_POS[1], PCIE_LATCH_POS[2] + 0.07],
}
const OPEN_CPU_LEVER_ANCHOR: XYZ = [
  -0.24,
  0.52 + Math.cos(CPU_LEVER_OPEN_ANGLE) * 0.24,
  -0.28 + Math.sin(CPU_LEVER_OPEN_ANGLE) * 0.24,
]

type HeaderLabelRefs = Partial<Record<HeaderId, HTMLButtonElement | null>>

interface TrainingRaycastApi {
  invalidate: () => void
  raycastPart: (clientX: number, clientY: number, partId: TrainingPartId) => boolean
  raycastHeader: (clientX: number, clientY: number, radius?: number) => HeaderId | null
  hitTableBoard: (x: number, y: number) => boolean
  boardPoint: (x: number, y: number) => T.Vector3 | null
}

const BOARD_DRAG_PLANE = new T.Plane(new T.Vector3(0, 0, 1), -BOARD_HOLD_Z)
const START_BOARD_POSE: MotherboardPose = { x: BOARD_TARGET.x + 0.48, y: BOARD_TARGET.y - 0.18, angle: 0 }

// ============================================================================
// Shared module-level GPU geometries & materials for screws, headers, latches,
// and thermal paste rig (eliminates ~150+ redundant WebGL resource allocations)
// ============================================================================
const SHARED_GEOS = {
  screwEmptyRing: new T.RingGeometry(0.025, 0.045, 20),
  boardScrewHit: new T.CircleGeometry(0.077, 16),
  screwHaloRing: new T.RingGeometry(0.044, 0.050, 24),
  screwShaft: new T.CylinderGeometry(0.013, 0.013, 0.107, 12),
  screwHead: new T.CylinderGeometry(0.033, 0.037, 0.020, 20),
  screwSlotH: new T.BoxGeometry(0.044, 0.009, 0.001),
  screwSlotV: new T.BoxGeometry(0.009, 0.044, 0.001),
  screwRoundedSlot: new T.CircleGeometry(0.016, 12),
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
  boardScrewHit: new T.MeshBasicMaterial({ visible: false }),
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
  screwHeadStripped: new T.MeshStandardMaterial({
    color: '#e97c62', emissive: '#7d2416', emissiveIntensity: 0.42, metalness: 0.68, roughness: 0.48,
  }),
  haloAligned: new T.MeshBasicMaterial({ color: '#53ebdc', side: T.DoubleSide, transparent: true, opacity: 0.95 }),
  haloDone: new T.MeshBasicMaterial({ color: '#5ef0b4', side: T.DoubleSide, transparent: true, opacity: 0.55 }),
  haloLoose: new T.MeshBasicMaterial({ color: '#ffd166', side: T.DoubleSide, transparent: true, opacity: 0.55 }),
  haloStripped: new T.MeshBasicMaterial({ color: '#ff7660', side: T.DoubleSide, transparent: true, opacity: 0.95 }),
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
  screw,
  aligned,
  screwdriverMode,
  onClick,
}: {
  def: ScrewDef
  screw: ScrewStatus
  aligned: boolean
  screwdriverMode: boolean
  onClick: () => void
}) {
  const n = useMemo(() => new T.Vector3(...def.normal).normalize(), [def.normal])
  const quat = useMemo(() => new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), n), [n])
  const { placed, progress, overTighten = 0 } = screw
  const stripped = isScrewStripped(screw)
  const seated = isScrewSecured(screw)
  const scale = def.part === 'ssd' || def.part === 'hdd' ? 0.6 : 1

  const pullOut = placed ? (1 - progress) * 0.082 * scale : 0.005
  const spinAngle = -progress * Math.PI * 10
  const pos: [number, number, number] = [
    def.pos[0] + n.x * pullOut,
    def.pos[1] + n.y * pullOut,
    def.pos[2] + n.z * pullOut,
  ]

  const headMat = stripped ? SHARED_MATS.screwHeadStripped
    : seated ? SHARED_MATS.screwHeadDone
    : aligned ? SHARED_MATS.screwHeadAligned : SHARED_MATS.screwHeadLoose

  const haloMat = stripped ? SHARED_MATS.haloStripped
    : seated ? SHARED_MATS.haloDone
    : aligned ? SHARED_MATS.haloAligned : SHARED_MATS.haloLoose

  return (
    <group position={pos} quaternion={quat}>
      {def.part === 'board' && (
        <mesh position={[0, 0, 0.032]} geometry={SHARED_GEOS.boardScrewHit} material={SHARED_MATS.boardScrewHit}
          onClick={(event) => {
            event.stopPropagation()
            if (event.delta <= 4) onClick()
          }}
        />
      )}
      {!placed ? (
        <mesh
          geometry={SHARED_GEOS.screwEmptyRing}
          material={SHARED_MATS.screwEmptyRing}
          scale={scale}
          onClick={(e) => {
            e.stopPropagation()
            if (e.delta <= 4) onClick()
          }}
        />
      ) : (
        <group
          scale={scale}
          rotation={[0, 0, spinAngle]}
          onClick={(e) => {
            e.stopPropagation()
            if (e.delta <= 4) onClick()
          }}
        >
          <mesh
            position={[0, 0, -0.0535]}
            rotation={[Math.PI / 2, 0, 0]}
            geometry={SHARED_GEOS.screwShaft}
            material={SHARED_MATS.screwShaft}
          />
          <mesh
            position={[0, 0, 0.011]}
            rotation={[Math.PI / 2, 0, 0]}
            geometry={SHARED_GEOS.screwHead}
            material={headMat}
          />
          {stripped ? (
            <mesh position={[0, 0, 0.0215]} geometry={SHARED_GEOS.screwRoundedSlot} material={SHARED_MATS.screwSlot} />
          ) : (
            <>
              <mesh position={[0, 0, 0.0215]} geometry={SHARED_GEOS.screwSlotH} material={SHARED_MATS.screwSlot} />
              <mesh position={[0, 0, 0.0215]} geometry={SHARED_GEOS.screwSlotV} material={SHARED_MATS.screwSlot} />
            </>
          )}
        </group>
      )}

      {placed && (screwdriverMode || stripped) && (
        <mesh position={[0, 0, 0.024 * scale]} scale={scale} geometry={SHARED_GEOS.screwHaloRing} material={haloMat} />
      )}

      {placed && aligned && !stripped && (
        <group rotation={[0, 0, spinAngle - overTighten * Math.PI * 5]} position={[0, 0, 0.022 * scale]}>
          <mesh
            position={[0, 0, 0.035]}
            rotation={[-Math.PI / 2, 0, 0]}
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

    step(topA2.current, a2Target)
    step(botA2.current, -a2Target)
    step(topB2.current, b2Target)
    step(botB2.current, -b2Target)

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
          position={[worldX, RAM_LATCH_TOP_Y, RAM_LATCH_Z]}
          onClick={(e) => {
            e.stopPropagation()
            if (e.delta <= 4) onToggleLatch(slot)
          }}
        >
          <mesh position={[0, 0.035, 0.02]} geometry={SHARED_GEOS.ramLatchBox} material={mat} />
        </group>
        <group
          ref={botRef}
          position={[worldX, 0.15, RAM_LATCH_Z]}
          onClick={(e) => {
            e.stopPropagation()
            if (e.delta <= 4) onToggleLatch(slot)
          }}
        >
          <mesh position={[0, -0.035, 0.02]} geometry={SHARED_GEOS.ramLatchBox} material={mat} />
        </group>
      </group>
    )
  }

  return (
    <>
      {renderPair('ram_a2', RAM_LATCH_X.ram_a2, topA2, botA2)}
      {renderPair('ram_b2', RAM_LATCH_X.ram_b2, topB2, botB2)}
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
      position={PCIE_LATCH_POS}
      onClick={(e) => {
        e.stopPropagation()
        if (e.delta <= 4) onToggle()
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

interface CachedPartObj {
  sig: string
  obj: T.Group
  fans: T.Object3D[]
}

function TrainingWorld({
  state,
  heldPart,
  boardPose,
  settings,
  workshop,
  gfx,
  pageVisible,
  screwdriverMode,
  alignedScrewId,
  pasteModeActive,
  draggedItem,
  hoveredDropPart,
  hoveredDropHeader,
  leads,
  frontDetail,
  caseDetail,
  selectedCableId,
  showCableLabels,
  cameraFocus,
  latchHint,
  headerLabelsRef,
  latchLabelRef,
  raycastRef,
  perfEnabled,
  onPerfSample,
  onContextLost,
  onSceneClick,
  onAimPaste,
  onClearFocus,
}: {
  state: TrainingState
  heldPart: InspectablePart | null
  boardPose: MotherboardPose | null
  settings: Settings
  workshop: boolean
  gfx: GraphicsPresetConfig
  pageVisible: boolean
  screwdriverMode: boolean
  alignedScrewId: ScrewId | null
  pasteModeActive: boolean
  draggedItem: TrainingDragItem | null
  hoveredDropPart: boolean
  hoveredDropHeader: HeaderId | null
  leads: LeadControls
  frontDetail: boolean
  caseDetail: boolean
  selectedCableId: CableId | null
  showCableLabels: boolean
  cameraFocus: { preset: CameraPreset; seq: number } | null
  latchHint: TrainingLatchId | null
  headerLabelsRef: React.MutableRefObject<HeaderLabelRefs>
  latchLabelRef: React.RefObject<HTMLSpanElement>
  raycastRef: React.MutableRefObject<TrainingRaycastApi | null>
  perfEnabled: boolean
  onPerfSample: (snap: PerfSnapshot) => void
  onContextLost: () => void
  onSceneClick: (ev: TrainingClickEvent) => void
  onAimPaste: (x: number, y: number) => void
  onClearFocus: () => void
}) {
  const { camera, gl, size, invalidate } = useThree()
  const holdingBoard = boardPose !== null
  const orbit = useRef<OrbitControls>()
  const cpuLever = useRef<T.Object3D | null>(null)
  const latchAnchor = useMemo(() => new T.Vector3(), [])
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

  const staticBenches = useMemo(() => buildStaticBenches(workshop), [workshop])
  useEffect(() => () => disposeTrainingGroup(staticBenches), [staticBenches])

  const unplacedScrewCount = useMemo(
    () => SCREWS.filter((s) => !state.screws[s.id].placed).length,
    [state.screws]
  )
  const pendingCableIds = useMemo(
    () => CABLES.filter((c) => !isDragLead(c.id) && !state.cables[c.id].connected).map((c) => c.id),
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
  // Rotating the CPU only updates the CPU mesh; the socket lever animates in place.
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
      const tablePose = isInstalled || id === heldPart || (id === 'board' && holdingBoard)
        ? ''
        : id === 'cpu'
        ? `t:${state.cpuRotation}`
        : id === 'ram_a2' || id === 'ram_b2'
        ? `t:${state.ramNotchAligned}`
        : id === 'psu'
        ? `t:${state.psuFanDown}`
        : 't:static'
      const tableSig = tablePose && `${tablePose}:${workshop}`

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
        if (workshop) applyWorkshopFinish(obj, 'component')
        tablePartsRoot.add(obj)
        tCache[id] = { sig: tableSig, obj, fans: [] }
      }

      // Installed part signature (only changes when this specific installed part's visual changes)
      const installedPose = !isInstalled
        ? ''
        : id === 'cpu'
        ? `i:${state.cpuRotation}`
        : id === 'ram_a2' || id === 'ram_b2' || id === 'cooler' || id === 'gpu'
        ? `i:${state.poweredOn}`
        : id === 'psu'
        ? `i:${state.psuFanDown}:${state.poweredOn}`
        : 'i:static'
      const instSig = installedPose && `${installedPose}:${workshop}`

      const curInst = iCache[id]
      if (curInst && curInst.sig !== instSig) {
        installedPartsRoot.remove(curInst.obj)
        disposeTrainingGroup(curInst.obj)
        delete iCache[id]
      }
      if (instSig && !iCache[id]) {
        const obj = buildPartMesh(id, {
          poweredOn: state.poweredOn,
          cpuRotation: state.cpuRotation,
          ramNotchAligned: state.ramNotchAligned,
          psuFanDown: state.psuFanDown,
          onTable: false,
        })
        if (workshop) applyWorkshopFinish(obj, 'component')
        obj.position.set(...part.mountPos)
        installedPartsRoot.add(obj)
        iCache[id] = { sig: instSig, obj, fans: collectAnimatedNodes(obj).fans }
      }
      if (id === 'board') cpuLever.current = iCache.board?.obj.getObjectByName('cpuSocketLever') ?? null
      // Cut away the card in the front connector views. The board, pins and
      // seated plugs keep their assembly transforms and the GPU stays installed.
      if (id === 'gpu' && iCache.gpu) iCache.gpu.obj.visible = !frontDetail && !caseDetail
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
    frontDetail,
    caseDetail,
    heldPart,
    holdingBoard,
    state.poweredOn,
    state.cpuRotation,
    state.ramNotchAligned,
    state.psuFanDown,
    workshop,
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
    if (workshop) applyWorkshopFinish(obj, 'case')
    return { obj, fans: collectAnimatedNodes(obj).fans }
  }, [state.sidePanelOpen, state.pcieCoverRemoved, state.poweredOn, workshop])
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
    const point = new T.Vector3()
    const aim = (clientX: number, clientY: number) => {
      const rect = gl.domElement.getBoundingClientRect()
      if (!rect.width || !rect.height) return false
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, 1 - ((clientY - rect.top) / rect.height) * 2)
      camera.updateMatrixWorld()
      raycaster.setFromCamera(ndc, camera)
      return true
    }
    raycastRef.current = {
      invalidate,
      raycastPart: (clientX: number, clientY: number) => {
        if (!aim(clientX, clientY)) return false

        if (dragZoneMeshRef.current && raycaster.intersectObject(dragZoneMeshRef.current, false).length > 0) {
          return true
        }
        const targets: T.Object3D[] = [caseEntry.obj, installedPartsRoot]
        return raycaster.intersectObjects(targets, true).length > 0
      },
      raycastHeader: (clientX: number, clientY: number, radius = 72): HeaderId | null => {
        const rect = gl.domElement.getBoundingClientRect()
        camera.updateMatrixWorld()
        return pickHeader(camera, activeHeaders, rect, clientX, clientY, radius)
      },
      hitTableBoard: (x, y) => {
        if (!aim(x, y)) return false
        const click = raycaster.intersectObjects([tablePartsRoot, caseEntry.obj], true)[0]?.object.userData.trainingClick
        return click?.type === 'tablePart' && click.partId === 'board'
      },
      boardPoint: (x, y) => aim(x, y) ? raycaster.ray.intersectPlane(BOARD_DRAG_PLANE, point) : null,
    }
    return () => {
      raycastRef.current = null
    }
  }, [gl, camera, ndc, raycaster, caseEntry, tablePartsRoot, installedPartsRoot, activeHeaders, raycastRef, invalidate])

  useEffect(() => {
    const c = new OrbitControls(camera, gl.domElement)
    c.enablePan = true
    c.mouseButtons.MIDDLE = T.MOUSE.ROTATE
    c.enableDamping = true
    c.dampingFactor = 0.08
    c.minDistance = 0.7
    c.maxDistance = 14
    c.maxPolarAngle = Math.PI * 0.56
    c.target.set(1.1, -0.35, 0)
    c.update()

    const onControlStart = () => {
      if (lerpRef.current.active) {
        lerpRef.current.active = false
        onClearFocus()
      }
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
  }, [camera, gl, invalidate, onClearFocus])

  const screwAligned = Boolean(alignedScrewId)
  const cameraLocked = Boolean(heldPart || holdingBoard || pasteModeActive || draggedItem || leads.dragging || frontDetail)

  useEffect(() => {
    const controls = orbit.current
    if (!controls) return
    controls.enabled = !cameraLocked
    controls.enableZoom = !screwAligned
    controls.mouseButtons.LEFT = screwAligned ? null : T.MOUSE.ROTATE
    controls.mouseButtons.RIGHT = screwAligned ? null : T.MOUSE.PAN
    controls.touches.ONE = screwAligned ? null : T.TOUCH.ROTATE
    controls.touches.TWO = screwAligned ? null : T.TOUCH.DOLLY_PAN
  }, [cameraLocked, screwAligned])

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
    if (holdingBoard && orbit.current) {
      const controls = orbit.current
      controls.target.set(...BOARD_CAMERA.target)
      camera.position.set(...BOARD_CAMERA.pos)
        .sub(controls.target).multiplyScalar(Math.max(1, 0.92 * size.height / Math.max(1, size.width))).add(controls.target)
      const wasDamped = controls.enableDamping
      controls.enableDamping = false
      controls.update()
      controls.enableDamping = wasDamped
      lerpRef.current.active = false
      dampingRef.current = false
      if (cameraFocus) onClearFocus()
      invalidate()
      return
    }
    if (!cameraFocus && !frontDetail) return
    const preset = frontDetail ? JFP1_CAMERA : cameraFocus!.preset
    const pos = new T.Vector3(...preset.pos)
    if (frontDetail) pos.z = Math.max(pos.z, 0.98 * size.height / size.width - 0.26)
    if (preset === CASE_IO_VIEW) pos.z = Math.max(pos.z, 3.4 * size.height / size.width)
    lerpRef.current = {
      pos,
      target: new T.Vector3(...preset.target),
      active: true,
    }
    invalidate()
  }, [holdingBoard, cameraFocus, camera, frontDetail, size.height, size.width, invalidate, onClearFocus])

  // Re-project cable header labels & re-render on state/layout changes
  useEffect(() => {
    prevLblCoords.current = {}
    invalidate()
  }, [
    showCableLabels,
    frontDetail,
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
    state.cpuLeverOpen,
    latchHint,
    state.poweredOn,
    settings.fanAnimations,
    hoveredDropPart,
    hoveredDropHeader,
    leads.dragging,
    selectedCableId,
    draggedItem,
    pageVisible,
    invalidate,
  ])

  useFrame((_, rawDt) => {
    if (!pageVisible || heldPart) return
    const dt = Math.min(0.05, rawDt)
    const c = orbit.current
    if (!c) return

    let needsMoreFrames = false

    if (leads.drag.current) {
      if (lerpRef.current.active) onClearFocus()
      lerpRef.current.active = false
      dampingRef.current = false
    } else if (lerpRef.current.active) {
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
        onClearFocus()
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

    const lever = cpuLever.current
    if (lever) {
      const angle = state.cpuLeverOpen ? CPU_LEVER_OPEN_ANGLE : 0
      const difference = angle - lever.rotation.x
      if (Math.abs(difference) > 0.002) {
        lever.rotation.x += difference * dt * 11
        needsMoreFrames = true
      } else {
        lever.rotation.x = angle
      }
    }

    if (latchHint || showCableLabels || leads.ids.length) camera.updateMatrixWorld()
    const latchLabel = latchLabelRef.current
    if (latchHint && latchLabel) {
      latchAnchor.set(...(latchHint === 'cpu' && state.cpuLeverOpen ? OPEN_CPU_LEVER_ANCHOR : LATCH_ANCHORS[latchHint]))
      projVec.copy(latchAnchor).project(camera)
      const inView = Math.abs(projVec.x) < 1 && Math.abs(projVec.y) < 1 && Math.abs(projVec.z) < 1
      let visible = inView
      if (inView) {
        raycaster.setFromCamera(ndc.set(projVec.x, projVec.y), camera)
        const hit = raycaster.intersectObjects([caseEntry.obj, installedPartsRoot], true)[0]
        visible = !hit || hit.distance + 0.04 >= raycaster.ray.origin.distanceTo(latchAnchor)
      }
      latchLabel.style.visibility = visible ? 'visible' : 'hidden'
      if (visible) {
        const x = (0.5 + projVec.x * 0.5) * size.width
        const y = (0.5 - projVec.y * 0.5) * size.height
        latchLabel.style.transform = `translate3d(${x}px, ${y}px, 0)`
        latchLabel.classList.toggle('label-left', x > size.width * 0.72)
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
      for (const h of activeHeaders) {
        const node = headerLabelsRef.current[h.id]
        if (!node) continue
        headerAnchor(h, projVec).project(camera)
        if ((frontDetail && lerpRef.current.active) ||
            Math.abs(projVec.z) > 1 || Math.abs(projVec.x) > 1 || Math.abs(projVec.y) > 1) {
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
          if (frontDetail) {
            const pinX = projVec.x
            headerAnchor(h, projVec)
            projVec.x += PIN_PITCH
            const pitch = Math.abs(projVec.project(camera).x - pinX) * size.width / 2
            node.style.width = `${pitch * 2}px`
            node.style.height = `${pitch}px`
            node.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`
          } else {
            node.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -120%)`
          }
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
  }, -1)

  const handleGroupClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      let cur: T.Object3D | null = e.object
      while (cur) {
        if (cur.userData.trainingClick) {
          e.stopPropagation()
          const click = cur.userData.trainingClick as TrainingClickEvent
          if (e.delta <= 4) onSceneClick(click)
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
      <ambientLight intensity={workshop ? 1.2 : state.poweredOn ? 1.75 : 1.55} />
      <directionalLight position={[4, 7, 6]} intensity={workshop ? 2.2 : gfx.rimLight ? 2.7 : 3.2} />
      {gfx.rimLight && (
        <directionalLight
          color={workshop ? '#d2e7ef' : '#43cdef'}
          position={[-4, 2, -4]}
          intensity={workshop ? 0.85 : 1.8}
        />
      )}
      {state.poweredOn && gfx.pointLight && (
        <pointLight color="#5ef0b4" position={[0, 0.3, 1.4]} intensity={2.2} distance={6} />
      )}

      <primitive object={staticBenches} />
      <primitive object={toolsGroup} onClick={handleGroupClick} />
      <primitive object={tablePartsRoot} onClick={handleGroupClick} />
      <primitive object={caseEntry.obj} onClick={handleGroupClick} />
      <primitive object={cablesGroup} onClick={handleGroupClick} />
      {!frontDetail && leads.ids.map(id => <LooseCableLead key={id} id={id} controls={leads} />)}
      <primitive object={installedPartsRoot} onClick={handleGroupClick} />

      {boardPose && <MotherboardPreview pose={boardPose} workshop={workshop} />}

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
            screw={st}
            aligned={alignedScrewId === s.id}
            screwdriverMode={screwdriverMode}
            onClick={() => onSceneClick({ type: 'screw', screwId: s.id })}
          />
        )
      })}

      {showCableLabels && !frontDetail && !alignedScrewId && activeHeaders.map((h) => {
        const activeCableId = draggedItem?.kind === 'cable' ? draggedItem.cableId : selectedCableId
        const isConnected = CABLES.some(
          (cDef) => cDef.targetHeaderId === h.id && state.cables[cDef.id].connected
        )
        const isExpected = activeCableId
          ? CABLES.find((c) => c.id === activeCableId)?.targetHeaderId === h.id
          : false
        if (activeCableId && (isDragLead(activeCableId) || getCableDef(activeCableId).category === 'front') && !isExpected) return null
        const isDragHover = hoveredDropHeader === h.id
        const radius = isDragHover ? 0.052 : activeCableId ? 0.038 : 0.026
        return (
          <mesh
            key={h.id}
            position={headerAnchor(h, new T.Vector3())}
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

      {!workshop && <gridHelper args={[16, gfx.gridDivisions, '#375366', '#213445']} position={[1.8, -1.732, 0]} />}
      {perfEnabled && <PerfProbe onSample={onPerfSample} />}
    </>
  )
}

class SceneBoundary extends React.Component<{
  onError: () => void
  children: React.ReactNode
}, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch() {
    this.props.onError()
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

export function TrainingScene({
  state,
  heldPart,
  boardHeld,
  onPickBoard,
  onPlaceBoard,
  onCancelBoard,
  settings,
  workshop,
  screwdriverMode,
  alignedScrewId,
  pasteModeActive,
  draggedItem,
  selectedCableId,
  showCableLabels,
  cameraFocus,
  latchHint,
  onSceneClick,
  onDropPart,
  onSelectCable,
  frontDetail,
  caseDetail,
  contextLost,
  onContextLostChange,
  onExitFront,
  onFlipFront,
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
  heldPart: InspectablePart | null
  boardHeld: boolean
  onPickBoard: () => boolean
  onPlaceBoard: (pose: MotherboardPose) => void
  onCancelBoard: () => void
  settings: Settings
  workshop: boolean
  screwdriverMode: boolean
  alignedScrewId: ScrewId | null
  pasteModeActive: boolean
  draggedItem: TrainingDragItem | null
  selectedCableId: CableId | null
  showCableLabels: boolean
  cameraFocus: { preset: CameraPreset; seq: number } | null
  latchHint: TrainingLatchId | null
  onSceneClick: (ev: TrainingClickEvent) => void
  onDropPart: (partId: TrainingPartId) => void
  onSelectCable: (id: CableId | null) => void
  frontDetail: boolean
  caseDetail: boolean
  contextLost: boolean
  onContextLostChange: (lost: boolean) => void
  onExitFront: () => void
  onFlipFront: (id: FrontPlugId) => void
  onDropCableOnHeader: (cableId: CableId, headerId: HeaderId, reversed?: boolean) => void
  onDropMiss: (msg: string) => void
  onAimPaste: (x: number, y: number) => void
  onClearFocus: () => void
  onScrewPointerDown: (mode: 'tighten' | 'loosen') => void
  onScrewPointerStop: () => void
  onPastePointerDown: () => void
  onPastePointerStop: () => void
}) {
  const [hoveredDropPart, setHoveredDropPart] = useState(false)
  const [hoveredDropHeader, setHoveredDropHeader] = useState<HeaderId | null>(null)
  const [perfSnap, setPerfSnap] = useState<PerfSnapshot | null>(null)
  const headerLabelsRef = useRef<HeaderLabelRefs>({})
  const latchLabelRef = useRef<HTMLSpanElement>(null)
  const raycastRef = useRef<TrainingRaycastApi | null>(null)
  const [boardPose, setBoardPose] = useState(START_BOARD_POSE)
  const boardReady = boardHeld && motherboardAlignment(boardPose).ready
  const boardPoseRef = useRef(boardPose)
  const boardControlsRef = useRef<HTMLElement>(null)
  const boardDrag = useRef<{
    pointer: number; rotate: boolean; x: number; y: number
    angle: number; offsetX: number; offsetY: number; moved: boolean
  } | null>(null)

  function updateBoardPose(next: MotherboardPose) {
    boardPoseRef.current = next
    setBoardPose(next)
  }

  useEffect(() => {
    if (boardHeld) boardControlsRef.current?.focus({ preventScroll: true })
    else {
      boardDrag.current = null
      boardPoseRef.current = START_BOARD_POSE
      setBoardPose(START_BOARD_POSE)
    }
  }, [boardHeld])

  function moveBoard(event: React.PointerEvent<HTMLDivElement>) {
    const drag = boardDrag.current
    if (!drag || drag.pointer !== event.pointerId) return
    drag.moved ||= Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 3
    if (!drag.moved) return
    const pose = boardPoseRef.current
    if (drag.rotate) {
      updateBoardPose({ ...pose, angle: drag.angle + (drag.x - event.clientX) * 0.012 })
    } else {
      const point = raycastRef.current?.boardPoint(event.clientX, event.clientY)
      if (!point) return
      updateBoardPose({ ...pose, x: point.x + drag.offsetX, y: point.y + drag.offsetY })
    }
  }

  const pageVisible = usePageVisible()
  const perfEnabled = useMemo(isPerfOverlayEnabled, [])
  const gfx = useMemo(() => getGraphicsConfig(settings.graphicsQuality), [settings.graphicsQuality])
  const handleContextLost = useCallback(() => onContextLostChange(true), [onContextLostChange])
  const invalidateLeads = useCallback(() => raycastRef.current?.invalidate(), [])
  const leads = useCableLeads({
    state,
    caseDetail,
    enabled: !boardHeld && !frontDetail && pageVisible && !contextLost && !alignedScrewId && !heldPart && !pasteModeActive && !draggedItem,
    selectedCableId,
    onSelect: onSelectCable,
    onDrop: onDropCableOnHeader,
    onMiss: onDropMiss,
    invalidate: invalidateLeads,
    hitTest: (x, y, id) => {
      // The drag lives in a ref. Request a frame for new input, even if the
      // nearest header hasn't changed, and let the canvas sleep when still.
      raycastRef.current?.invalidate()
      const nearest = raycastRef.current?.raycastHeader(x, y, 26)
      if (nearest) return nearest
      const target = getCableDef(id).targetHeaderId
      const label = headerLabelsRef.current[target]
      if (!label || label.style.visibility !== 'visible') return null
      const rect = label.getBoundingClientRect()
      return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom ? target : null
    },
  })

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
      onPointerDownCapture={(event) => {
        if (contextLost || !event.isPrimary || boardDrag.current || (event.button !== 0 && event.button !== 2) ||
            (event.target as Element).closest('button')) return
        const api = raycastRef.current
        if (!boardHeld) {
          if (event.button !== 0 || !(event.target instanceof HTMLCanvasElement) ||
              state.partsInstalled.board || alignedScrewId || pasteModeActive || !api?.hitTableBoard(event.clientX, event.clientY)) return
          event.preventDefault()
          event.stopPropagation()
          if (!onPickBoard()) return
        } else {
          event.preventDefault()
          event.stopPropagation()
        }
        const point = boardHeld ? api?.boardPoint(event.clientX, event.clientY) : null
        const { x, y, angle } = boardPoseRef.current
        event.currentTarget.setPointerCapture(event.pointerId)
        boardDrag.current = {
          pointer: event.pointerId, rotate: event.button === 2, x: event.clientX, y: event.clientY,
          angle, offsetX: point ? x - point.x : 0, offsetY: point ? y - point.y : 0, moved: false,
        }
      }}
      onPointerMove={moveBoard}
      onLostPointerCapture={event => {
        if (boardDrag.current?.pointer === event.pointerId) boardDrag.current = null
      }}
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
          const hitHdr = frontDetail ? frontPairAt(headerLabelsRef.current, e.clientX, e.clientY)
            : direct ?? raycastRef.current?.raycastHeader(e.clientX, e.clientY) ?? null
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
          const hitHdr = frontDetail ? frontPairAt(headerLabelsRef.current, e.clientX, e.clientY)
            : direct ?? raycastRef.current?.raycastHeader(e.clientX, e.clientY) ?? null
          if (hitHdr) onDropCableOnHeader(item.cableId, hitHdr)
          else onDropMiss('Kabloyu anakart veya disk üzerindeki 3D başlık etiketine bırak.')
        }
      }}
      onContextMenu={(e) => {
        if (boardHeld || alignedScrewId || screwdriverMode || pasteModeActive) {
          e.preventDefault()
        }
      }}
      onPointerDown={(e) => {
        if ((e.target as Element).closest('button')) return
        if (e.button === 1) {
          e.preventDefault()
          return
        }
        if (alignedScrewId) {
          e.preventDefault()
          if (e.button === 0) onScrewPointerDown('tighten')
          else if (e.button === 2) onScrewPointerDown('loosen')
        } else if (pasteModeActive && e.button === 0) {
          e.preventDefault()
          onPastePointerDown()
        }
      }}
      onPointerUp={(e) => {
        const drag = boardDrag.current
        if (drag?.pointer === e.pointerId) {
          moveBoard(e)
          boardDrag.current = null
          if (!drag.rotate && drag.moved) onPlaceBoard(boardPoseRef.current)
          return
        }
        if (e.button === 1) return
        onScrewPointerStop()
        onPastePointerStop()
      }}
      onPointerCancel={() => {
        boardDrag.current = null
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
          <p>3D sahne kullanılamıyor. Kontrol panelinden montaja devam edebilir veya sahneyi yenileyebilirsin.</p>
          <button className="secondary" onClick={() => onContextLostChange(false)}>
            3D Sahneyi Yenile
          </button>
        </div>
      ) : (
        <SceneBoundary onError={handleContextLost}>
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
              heldPart={heldPart}
              boardPose={boardHeld ? boardPose : null}
              settings={settings}
              workshop={workshop}
              gfx={gfx}
              pageVisible={pageVisible}
              screwdriverMode={screwdriverMode}
              alignedScrewId={alignedScrewId}
              pasteModeActive={pasteModeActive}
              draggedItem={draggedItem}
              hoveredDropPart={hoveredDropPart}
              hoveredDropHeader={leads.hover ?? hoveredDropHeader}
              leads={leads.controls}
              frontDetail={frontDetail}
              caseDetail={caseDetail}
              selectedCableId={selectedCableId}
              showCableLabels={frontDetail || showCableLabels}
              cameraFocus={cameraFocus}
              latchHint={latchHint}
              headerLabelsRef={headerLabelsRef}
              latchLabelRef={latchLabelRef}
              raycastRef={raycastRef}
              perfEnabled={perfEnabled}
              onPerfSample={setPerfSnap}
              onContextLost={handleContextLost}
              onSceneClick={onSceneClick}
              onAimPaste={onAimPaste}
              onClearFocus={onClearFocus}
            />
          </Canvas>
        </SceneBoundary>
      )}

      {perfEnabled && <PerfBadge snap={perfSnap} />}
      {leads.overlay}

      {boardHeld && !contextLost && (
        <div className="board-mount-input">
          <section ref={boardControlsRef} tabIndex={0} className="board-mount-controls" data-testid="board-mount-controls"
            aria-label="Anakart montaj kontrolleri"
            onKeyDown={event => {
              const pose = boardPoseRef.current
              switch (event.key.toLowerCase()) {
                case 'arrowleft': updateBoardPose({ ...pose, x: pose.x - 0.12 }); break
                case 'arrowright': updateBoardPose({ ...pose, x: pose.x + 0.12 }); break
                case 'arrowup': updateBoardPose({ ...pose, y: pose.y + 0.12 }); break
                case 'arrowdown': updateBoardPose({ ...pose, y: pose.y - 0.12 }); break
                case 'q': updateBoardPose({ ...pose, angle: pose.angle + Math.PI / 36 }); break
                case 'e': updateBoardPose({ ...pose, angle: pose.angle - Math.PI / 36 }); break
                default: return
              }
              event.preventDefault()
            }}
          >
            <strong role="status">{boardReady ? 'Hizalı · Bırak veya yerine oturt' : 'Delikleri ve arka bağlantıları hizala'}</strong>
            <small>Sol tuşla taşı · Sağ tuşla döndür <span>(Klavye: oklar, Q/E)</span></small>
            <div className="actions">
              <button type="button" className="subtle" onClick={onCancelBoard}>Masaya bırak</button>
              <button type="button" className="primary" disabled={!boardReady}
                onClick={() => onPlaceBoard(boardPoseRef.current)}>Yerine oturt</button>
            </div>
          </section>
        </div>
      )}

      {frontDetail && !contextLost && (
        <FrontPanel
          state={state}
          selected={draggedItem?.kind === 'cable' ? draggedItem.cableId : selectedCableId}
          targets={headerLabelsRef}
          onSelect={onSelectCable}
          onConnect={onDropCableOnHeader}
          onFlip={onFlipFront}
          onExit={onExitFront}
          onRemove={cableId => onSceneClick({ type: 'cable', cableId })}
        />
      )}

      {latchHint && !frontDetail && !contextLost && (
        <span key={latchHint} className="training-latch-marker" ref={latchLabelRef}>
          <button
            type="button"
            className="scene-3d-label training-latch-label"
            data-testid={`label-3d-latch-${latchHint}`}
            onClick={() => {
              if (latchHint === 'cpu') onSceneClick({ type: 'cpuLever' })
              else if (latchHint === 'gpu') onSceneClick({ type: 'pcieLatch' })
              else onSceneClick({ type: 'ramLatch', slot: latchHint })
            }}
          >
            {latchHint === 'cpu' && state.cpuLeverOpen ? 'Mandalı kapat'
              : latchHint === 'ram_a2' || latchHint === 'ram_b2' ? 'Klipsi aç'
              : 'Mandalı aç'}
          </button>
        </span>
      )}

      {showCableLabels && !frontDetail && !contextLost &&
        activeHeaders.map((h) => {
          const activeCableId = draggedItem?.kind === 'cable' ? draggedItem.cableId : selectedCableId
          const cable = CABLES.find((c) => c.targetHeaderId === h.id)
          const isConnected = cable ? state.cables[cable.id].connected : false
          const isExpected = activeCableId ? cable?.id === activeCableId : false
          const isLeadTarget = activeCableId && isDragLead(activeCableId)
          if ((isLeadTarget || (activeCableId && getCableDef(activeCableId).category === 'front')) && !isExpected) return null
          const isHoverTarget = (leads.hover ?? hoveredDropHeader) === h.id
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
                (isLeadTarget ? 'psu-target ' : '') +
                (isConnected ? 'connected ' : '') +
                (isExpected ? 'expected ' : '') +
                (isHoverTarget ? 'drag-target' : '')
              }
              onClick={() => onSceneClick({ type: 'header', headerId: h.id })}
            >
              {isConnected ? '✓ ' : ''}
              {isLeadTarget ? h.label : cable ? cable.shortLabel : h.id}
            </button>
          )
        })}
    </div>
  )
}

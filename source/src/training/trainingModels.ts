import { blades, bladeFinish } from '../fanGeometry'
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { buildFixedPsuHarness, buildPsuRocker } from '../psuDetails'
import {
  CABLES,
  CASE_CABLE_IDS,
  CASE_PLUGS,
  HEADERS,
  JFP1_PIN_ORIGIN,
  JFP1_PIN_HEIGHT,
  JFP1_PLUG_WIDTH,
  JFP1_PLUG_HEIGHT,
  PIN_PITCH,
  PSU_PLUGS,
  SCREWS,
  TRAINING_PARTS,
  getCableDef,
  getHeaderDef,
  isCaseCable,
  isDragLead,
  isPsuCable,
  type CableId,
  type CaseCableId,
  type PsuCableId,
  type TrainingPartId,
} from './trainingData'
import { caseSocketFace, plugSeat } from './psuCableMotion'
import { BOARD_IO, BOARD_MOUNT, BOARD_SCREWS } from './boardMount'

const matCache = new Map<string, T.MeshStandardMaterial>()
function mat(
  color: string,
  opts: {
    emissive?: string
    emissiveIntensity?: number
    opacity?: number
    roughness?: number
    metalness?: number
  } = {}
) {
  const key = `${color}|${opts.emissive ?? ''}|${opts.emissiveIntensity ?? 0}|${opts.opacity ?? 1}|${opts.roughness ?? 0.55}|${opts.metalness ?? 0.25}`
  let m = matCache.get(key)
  if (!m) {
    m = new T.MeshStandardMaterial({
      color,
      roughness: opts.roughness ?? 0.55,
      metalness: opts.metalness ?? 0.25,
      emissive: opts.emissive ? new T.Color(opts.emissive) : new T.Color(0x000000),
      emissiveIntensity: opts.emissiveIntensity ?? 0,
      transparent: (opts.opacity ?? 1) < 1,
      opacity: opts.opacity ?? 1,
    })
    matCache.set(key, m)
  }
  return m
}

// Shared primitive geometry pool (userData.shared = true -> never disposed per rebuild)
const boxGeoCache = new Map<string, T.BoxGeometry>()
const cylGeoCache = new Map<string, T.CylinderGeometry>()
const tmpDummy = new T.Object3D()

function sharedBoxGeo(w: number, h: number, d: number): T.BoxGeometry {
  const key = `${w.toFixed(4)}|${h.toFixed(4)}|${d.toFixed(4)}`
  let g = boxGeoCache.get(key)
  if (!g) {
    g = new T.BoxGeometry(w, h, d)
    g.userData.shared = true
    boxGeoCache.set(key, g)
  }
  return g
}

function sharedCylGeo(rTop: number, rBot: number, len: number, segs = 16): T.CylinderGeometry {
  const key = `${rTop.toFixed(4)}|${rBot.toFixed(4)}|${len.toFixed(4)}|${segs}`
  let g = cylGeoCache.get(key)
  if (!g) {
    g = new T.CylinderGeometry(rTop, rBot, len, segs)
    g.userData.shared = true
    cylGeoCache.set(key, g)
  }
  return g
}

function box(
  g: T.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  color: string,
  opts?: Parameters<typeof mat>[1]
) {
  const m = new T.Mesh(sharedBoxGeo(w, h, d), mat(color, opts))
  m.position.set(x, y, z)
  g.add(m)
  return m
}

function cyl(
  g: T.Object3D,
  x: number,
  y: number,
  z: number,
  rTop: number,
  rBot: number,
  len: number,
  color: string,
  rotX = Math.PI / 2,
  opts?: Parameters<typeof mat>[1]
) {
  const m = new T.Mesh(sharedCylGeo(rTop, rBot, len, 16), mat(color, opts))
  m.rotation.x = rotX
  m.position.set(x, y, z)
  g.add(m)
  return m
}

// Front face (local +Z) is the surface the screw head seats against.
function mountingPlate(
  parent: T.Group,
  x: number, y: number, frontZ: number,
  width: number, height: number, depth: number,
  holes: Array<[number, number]>,
  radius: number,
  color: string,
) {
  const plate = new T.Shape()
  plate.moveTo(-width / 2, -height / 2)
  plate.lineTo(width / 2, -height / 2)
  plate.lineTo(width / 2, height / 2)
  plate.lineTo(-width / 2, height / 2)
  plate.closePath()
  for (const [holeX, holeY] of holes) {
    const hole = new T.Path()
    hole.absarc(holeX - x, holeY - y, radius, 0, Math.PI * 2, true)
    plate.holes.push(hole)
  }
  const geometry = new T.ExtrudeGeometry(plate, { depth, bevelEnabled: false, curveSegments: 8 })
  const mesh = new T.Mesh(geometry, mat(color, { metalness: 0.45 }))
  mesh.position.set(x, y, frontZ - depth)
  parent.add(mesh)
}

function instancedBoxes(
  g: T.Object3D,
  w: number,
  h: number,
  d: number,
  color: string,
  items: Array<{ x: number; y: number; z: number; rx?: number; ry?: number; rz?: number }>,
  opts?: Parameters<typeof mat>[1]
) {
  if (items.length === 0) return null
  if (items.length === 1) {
    const it = items[0]
    const m = box(g, it.x, it.y, it.z, w, h, d, color, opts)
    if (it.rx) m.rotation.x = it.rx
    if (it.ry) m.rotation.y = it.ry
    if (it.rz) m.rotation.z = it.rz
    return m
  }
  const mesh = new T.InstancedMesh(sharedBoxGeo(w, h, d), mat(color, opts), items.length)
  items.forEach((it, idx) => {
    tmpDummy.position.set(it.x, it.y, it.z)
    tmpDummy.rotation.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0)
    tmpDummy.scale.set(1, 1, 1)
    tmpDummy.updateMatrix()
    mesh.setMatrixAt(idx, tmpDummy.matrix)
  })
  mesh.instanceMatrix.needsUpdate = true
  g.add(mesh)
  return mesh
}

function instancedCyls(
  g: T.Object3D,
  rTop: number,
  rBot: number,
  len: number,
  color: string,
  rotX: number,
  items: Array<{ x: number; y: number; z: number }>,
  opts?: Parameters<typeof mat>[1]
) {
  if (items.length === 0) return null
  if (items.length === 1) {
    return cyl(g, items[0].x, items[0].y, items[0].z, rTop, rBot, len, color, rotX, opts)
  }
  const mesh = new T.InstancedMesh(sharedCylGeo(rTop, rBot, len, 16), mat(color, opts), items.length)
  items.forEach((it, idx) => {
    tmpDummy.position.set(it.x, it.y, it.z)
    tmpDummy.rotation.set(rotX, 0, 0)
    tmpDummy.scale.set(1, 1, 1)
    tmpDummy.updateMatrix()
    mesh.setMatrixAt(idx, tmpDummy.matrix)
  })
  mesh.instanceMatrix.needsUpdate = true
  g.add(mesh)
  return mesh
}

function fan(g: T.Object3D, x: number, y: number, z: number, r: number, ring: string, powered = false) {
  cyl(
    g,
    x,
    y,
    z,
    r,
    r,
    0.026,
    ring,
    Math.PI / 2,
    powered ? { emissive: ring, emissiveIntensity: 0.7 } : undefined
  )
  cyl(g, x, y, z + 0.024, r * 0.86, r * 0.86, 0.024, '#1b2838')
  const rotor = new T.Group()
  rotor.position.set(x, y, z + 0.05)
  rotor.userData.isFan = true
  const wheel = new T.Mesh(blades, bladeFinish)
  wheel.scale.setScalar(r)
  rotor.position.z = z + 0.062
  rotor.add(wheel)
  cyl(rotor, 0, 0, 0.03, r * 0.24, r * 0.24, 0.024, '#879bb0')
  g.add(rotor)
}

export interface TableBuildParams {
  partsInstalled: Record<TrainingPartId, boolean>
  unplacedScrewCount: number
  pendingCableIds: CableId[]
  equippedScrewdriver: boolean
  pasteModeActive: boolean
  cpuRotation: 0 | 90 | 180 | 270
  ramNotchAligned: boolean
  psuFanDown: boolean
}

export function buildStaticBenches(workshop = false): T.Group {
  const g = new T.Group()
  // Main assembly bench (left, x = 0)
  const mainBench = box(g, 0, -1.82, 0, 4.6, 0.16, 3.2, workshop ? '#a1a6a3' : '#22364a', { roughness: 0.75 })
  mainBench.userData.action = 'bench'
  box(g, 0, -1.73, 0, 4.3, 0.015, 2.9, workshop ? '#454e50' : '#192b3d')

  // Parts table (right, x = +4.25)
  box(g, 4.25, -1.82, 0.1, 3.2, 0.16, 2.9, workshop ? '#929b99' : '#2a3a4c', { roughness: 0.7 })
  box(g, 4.25, -1.732, 0.1, 3.04, 0.014, 2.74, workshop ? '#454e50' : '#1d2d3d')
  if (workshop) {
    box(g, -1.25, -2.49, 0, 1.48, 1.18, 2.6, '#3d4546')
    const drawers = [-2.08, -2.42, -2.76]
    instancedBoxes(g, 1.34, 0.28, 0.045, '#4f5758', drawers.map((y) => ({ x: -1.25, y, z: 1.31 })))
    instancedBoxes(g, 0.74, 0.034, 0.052, '#a7ada9', drawers.map((y) => ({ x: -1.25, y: y + 0.07, z: 1.35 })))
    instancedBoxes(g, 0.1, 1.18, 0.1, '#535c5c', [
      { x: 2.0, y: -2.49, z: 1.35 },
      { x: 2.0, y: -2.49, z: -1.35 },
      { x: 5.65, y: -2.49, z: 1.35 },
      { x: 5.65, y: -2.49, z: -1.15 },
    ])
  }
  return g
}

const chassisFinishes: Readonly<Record<string, string>> = {
  '223244': '#e3e5e0',
  '465c72': '#aeb6b5',
  '526980': '#d4d9d5',
  '2b3e52': '#c7ceca',
  '253647': '#b9c0bf',
  '394f66': '#737e7c',
}

const componentFinishes: Readonly<Record<string, string>> = {
  '146664': '#303a34',
  '253548': '#25292b',
  '526980': '#50595b',
  '879bb0': '#a4adaa',
  '46eadb': '#545b5b',
  '53ebdc': '#5c6665',
  ff7b72: '#565b5c',
}

export function applyWorkshopFinish(group: T.Group, kind: 'case' | 'component') {
  const colors = kind === 'case' ? chassisFinishes : componentFinishes
  group.traverse((object) => {
    if (!(object instanceof T.Mesh) || !(object.material instanceof T.MeshStandardMaterial)) return
    const material = object.material
    const color = colors[material.color.getHexString()]
    if (!color || material.emissiveIntensity > 0 || material.transparent) return
    object.material = mat(color, { metalness: material.metalness, roughness: material.roughness })
  })
}

export function buildToolsGroup(params: {
  unplacedScrewCount: number
  pendingCableIds: CableId[]
  equippedScrewdriver: boolean
  pasteModeActive: boolean
}): T.Group {
  const g = new T.Group()

  // Magnetic screw tray on parts table
  const tray = new T.Group()
  tray.position.set(3.32, -1.70, 0.98)
  tray.userData.trainingClick = { type: 'tray' }
  box(tray, 0, 0, 0, 0.68, 0.04, 0.48, '#4e6378', { metalness: 0.5 })
  box(tray, 0, 0.02, 0, 0.58, 0.02, 0.38, '#1a2736', { metalness: 0.3 })
  const screwDots = Math.min(12, params.unplacedScrewCount)
  if (screwDots > 0) {
    const dots = Array.from({ length: screwDots }, (_, i) => ({
      x: -0.22 + (i % 6) * 0.088,
      y: 0.04,
      z: i < 6 ? -0.08 : 0.08,
    }))
    instancedCyls(tray, 0.02, 0.02, 0.03, '#c8d6e3', 0, dots, { metalness: 0.7 })
  }
  g.add(tray)

  // 3D Screwdriver resting on table (hidden when equipped)
  if (!params.equippedScrewdriver) {
    const driver = new T.Group()
    driver.position.set(4.28, -1.66, 1.06)
    driver.rotation.z = Math.PI / 2
    driver.rotation.y = 0.22
    driver.userData.trainingClick = { type: 'screwdriver' }
    cyl(driver, 0, -0.22, 0, 0.065, 0.055, 0.38, '#53ebdc', 0, { emissive: '#1e6e68', emissiveIntensity: 0.3 })
    cyl(driver, 0, -0.04, 0, 0.068, 0.068, 0.06, '#1a2838', 0)
    cyl(driver, 0, 0.22, 0, 0.016, 0.016, 0.48, '#c5d4e0', 0, { metalness: 0.85, roughness: 0.25 })
    g.add(driver)
  }

  // 3D Thermal Paste Syringe resting on parts table (hidden when active in close-up)
  if (!params.pasteModeActive) {
    const syringe = new T.Group()
    syringe.position.set(4.28, -1.67, 0.78)
    syringe.rotation.z = Math.PI / 2
    syringe.rotation.y = -0.18
    syringe.userData.trainingClick = { type: 'pasteSyringe' }
    cyl(syringe, 0, -0.20, 0, 0.025, 0.025, 0.24, '#8cb3ff', 0)
    cyl(syringe, 0, -0.32, 0, 0.058, 0.058, 0.025, '#8cb3ff', 0)
    cyl(syringe, 0, 0.02, 0, 0.048, 0.048, 0.30, '#cbd8e6', 0, { opacity: 0.78, roughness: 0.25 })
    cyl(syringe, 0, 0.05, 0, 0.036, 0.036, 0.20, '#8d9ba8', 0)
    cyl(syringe, 0, 0.22, 0, 0.012, 0.028, 0.11, '#223344', 0)
    g.add(syringe)
  }

  // Cable bundle hub on parts table
  const bundle = new T.Group()
  bundle.position.set(5.18, -1.68, 0.76)
  bundle.userData.trainingClick = { type: 'cables' }
  box(bundle, 0, 0, 0, 0.65, 0.06, 0.65, '#192a3b')
  params.pendingCableIds.slice(0, 8).forEach((cid, idx) => {
    const cDef = CABLES.find((x) => x.id === cid)!
    box(bundle, -0.22 + (idx % 4) * 0.14, 0.05, idx < 4 ? -0.14 : 0.14, 0.08, 0.04, 0.22, cDef.color)
  })
  g.add(bundle)

  return g
}

export function buildTablePartObject(
  partId: TrainingPartId,
  params: { cpuRotation: 0 | 90 | 180 | 270; ramNotchAligned: boolean; psuFanDown: boolean }
): T.Group {
  const part = TRAINING_PARTS.find((p) => p.id === partId)!
  const tablePart = buildPartMesh(part.id, {
    poweredOn: false,
    cpuRotation: params.cpuRotation,
    ramNotchAligned: params.ramNotchAligned,
    psuFanDown: params.psuFanDown,
    onTable: true,
  })
  tablePart.position.set(...part.tablePos)
  if (part.id === 'board') {
    tablePart.rotation.x = -Math.PI / 2
    tablePart.scale.setScalar(0.55)
  } else if (part.id === 'gpu') {
    tablePart.rotation.x = -Math.PI / 2
    tablePart.scale.setScalar(0.58)
  } else if (part.id === 'cooler') {
    tablePart.scale.setScalar(0.75)
  } else if (part.id === 'psu') {
    tablePart.scale.setScalar(0.72)
  } else {
    tablePart.rotation.x = -Math.PI / 2
    tablePart.scale.setScalar(0.75)
  }
  tablePart.traverse((o) => {
    o.userData.trainingClick = { type: 'tablePart', partId: part.id }
  })
  return tablePart
}

export function buildWorkbenchesAndTools(params: TableBuildParams): T.Group {
  const g = new T.Group()
  g.add(buildStaticBenches())
  g.add(buildToolsGroup(params))

  for (const part of TRAINING_PARTS) {
    if (params.partsInstalled[part.id]) continue
    g.add(
      buildTablePartObject(part.id, {
        cpuRotation: params.cpuRotation,
        ramNotchAligned: params.ramNotchAligned,
        psuFanDown: params.psuFanDown,
      })
    )
  }

  return g
}

export function buildTrainingCase(
  sidePanelOpen: boolean,
  pcieCoverRemoved: boolean,
  poweredOn: boolean
): T.Group {
  const g = new T.Group()

  // The rear tray is split around the three actual cable apertures.
  const trayPlate = (left: number, right: number, bottom: number, top: number) =>
    box(g, (left + right) / 2, (bottom + top) / 2, -0.55, right - left, top - bottom, 0.10, '#465c72')
  const trayHoles = [
    { left: 0.20, right: 0.49, bottom: -1.27, top: -0.99 },
    { left: 0.73, right: 0.93, bottom: 0.19, top: 0.49 },
    { left: -1.29, right: -0.93, bottom: 1.35, top: 1.53 },
  ]
  let lowerEdge = -1.54
  for (const { left, right, bottom, top } of trayHoles) {
    trayPlate(-1.52, 1.52, lowerEdge, bottom)
    trayPlate(-1.52, left, bottom, top)
    trayPlate(right, 1.52, bottom, top)
    const x = (left + right) / 2
    const y = (bottom + top) / 2
    for (const edge of [left, right]) box(g, edge, y, -0.495, 0.025, top - bottom, 0.029, '#20282d')
    for (const edge of [bottom, top]) box(g, x, edge, -0.495, right - left + 0.025, 0.025, 0.029, '#20282d')
    lowerEdge = top
  }
  trayPlate(-1.52, 1.52, lowerEdge, 1.54)
  instancedBoxes(g, 3.12, 0.095, 1.22, '#223244', [
    { x: 0, y: -1.55, z: 0 },
    { x: 0, y: 1.55, z: 0 },
  ])
  // Front wall (+X) and framed rear wall (-X) with real ATX PSU cutout opening
  box(g, 1.51, 0, 0, 0.07, 3.07, 1.2, '#223244')
  const ioLower = BOARD_IO.y - BOARD_IO.height / 2
  const ioUpper = BOARD_IO.y + BOARD_IO.height / 2
  const ioBack = BOARD_IO.z - BOARD_IO.depth / 2
  const ioFront = BOARD_IO.z + BOARD_IO.depth / 2
  const rearPlate = (yMin: number, yMax: number, zMin: number, zMax: number) =>
    box(g, BOARD_IO.x, (yMin + yMax) / 2, (zMin + zMax) / 2, 0.07, yMax - yMin, zMax - zMin, '#223244')
  rearPlate(-0.88, ioLower, -0.60, 0.60)
  rearPlate(ioUpper, 1.55, -0.60, 0.60)
  rearPlate(ioLower, ioUpper, -0.60, ioBack)
  rearPlate(ioLower, ioUpper, ioFront, 0.60)
  box(g, -1.51, -1.495, 0, 0.07, 0.11, 1.2, '#223244')
  instancedBoxes(g, 0.07, 0.56, 0.21, '#223244', [
    { x: -1.51, y: -1.16, z: -0.495 },
    { x: -1.51, y: -1.16, z: 0.495 },
  ])
  // 4 ATX PSU rear corner mounting tabs aligned directly with psu_1..psu_4 screw coords
  instancedBoxes(g, 0.02, 0.10, 0.11, '#465c72', [
    { x: -1.535, y: -0.955, z: -0.34 },
    { x: -1.535, y: -0.955, z: 0.34 },
    { x: -1.535, y: -1.365, z: -0.34 },
    { x: -1.535, y: -1.365, z: 0.34 },
  ])
  // Rear 120mm exhaust grille, rear I/O shield bay & PCIe slot louvers
  box(g, -1.547, 0.84, 0.16, 0.012, 0.66, 0.54, '#141e2b')
  instancedBoxes(
    g,
    0.012,
    0.018,
    0.50,
    '#526980',
    Array.from({ length: 8 }, (_, i) => ({ x: -1.552, y: 0.56 + i * 0.08, z: 0.16 }))
  )
  for (const x of [BOARD_IO.x - 0.04, BOARD_IO.x + 0.04]) {
    for (const y of [ioLower, ioUpper]) box(g, x, y, BOARD_IO.z, 0.018, 0.023, BOARD_IO.depth + 0.023, '#9fb3c8')
    for (const z of [ioBack, ioFront]) box(g, x, BOARD_IO.y, z, 0.018, BOARD_IO.height, 0.023, '#9fb3c8')
  }
  instancedBoxes(
    g,
    0.014,
    0.04,
    0.64,
    '#141e2b',
    [
      { x: -1.548, y: -0.46, z: -0.02 },
      { x: -1.548, y: -0.37, z: -0.02 },
      { x: -1.548, y: -0.10, z: -0.02 },
    ]
  )
  instancedBoxes(g, 0.095, 3.16, 0.065, '#526980', [
    { x: -1.51, y: 0, z: 0.585 },
    { x: 1.51, y: 0, z: 0.585 },
  ])
  instancedBoxes(g, 0.28, 0.14, 0.3, '#1a2736', [
    { x: -1.51 * 0.82, y: -1.65, z: -0.37 },
    { x: -1.51 * 0.82, y: -1.65, z: 0.39 },
    { x: 1.51 * 0.82, y: -1.65, z: -0.37 },
    { x: 1.51 * 0.82, y: -1.65, z: 0.39 },
  ])

  // Front fans (3)
  for (const y of [-0.68, 0.24, 1.06]) {
    const f = new T.Group()
    fan(f, 0, 0, 0, 0.32, '#46eadb', poweredOn)
    f.rotation.y = Math.PI / 2
    f.position.set(1.57, y, 0)
    g.add(f)
  }

  // PSU shroud, with a cutout before the PCIe power lead bends around the card.
  box(g, -0.6375, -0.80, 0, 1.665, 0.05, 1.15, '#2b3e52')
  box(g, 0.515, -0.80, 0, 0.13, 0.05, 1.15, '#2b3e52')
  box(g, 0.325, -0.80, -0.1725, 0.26, 0.05, 0.805, '#2b3e52')
  box(g, 0.325, -0.80, 0.5175, 0.25, 0.05, 0.115, '#2b3e52')
  // Vertical PSU shroud divider split cleanly around lower-center cable pass-through (y in [-1.08, -0.88], z in [-0.20, +0.10])
  box(g, 0.56, -1.16, -0.39, 0.04, 0.70, 0.37, '#253647')
  box(g, 0.56, -1.16, 0.34, 0.04, 0.70, 0.47, '#253647')
  box(g, 0.56, -1.30, -0.05, 0.04, 0.42, 0.31, '#253647')
  box(g, 0.56, -0.84, -0.05, 0.04, 0.08, 0.31, '#253647')
  box(g, 0, -1.49, 0.61, 2.92, 0.055, 0.05, '#879bb0')
  box(
    g,
    -0.73,
    -1.49,
    0.645,
    0.79,
    0.026,
    0.02,
    '#46eadb',
    poweredOn ? { emissive: '#46eadb', emissiveIntensity: 0.9 } : undefined
  )

  // 6 Brass standoffs (instanced -> 1 draw call)
  instancedCyls(
    g,
    0.042,
    0.042,
    0.06,
    '#e9b87a',
    Math.PI / 2,
    BOARD_SCREWS.map((s) => ({ x: s.pos[0], y: s.pos[1], z: -0.476 })),
    { metalness: 0.7 }
  )

  // Rubber cable-management grommets along motherboard tray & PSU shroud
  instancedBoxes(g, 0.14, 0.24, 0.02, '#131d28', [
    { x: 0.86, y: 0.92, z: -0.495 },
    { x: 0.86, y: -0.18, z: -0.495 },
  ])
  box(g, -1.14, -0.77, -0.44, 0.26, 0.04, 0.14, '#131d28')
  box(g, 0.10, -0.77, -0.42, 0.42, 0.04, 0.14, '#131d28')

  // 2.5" SSD vertical mounting bracket (flush behind SSD at z = -0.385)
  box(g, 1.06, 0.25, -0.405, 0.48, 0.70, 0.04, '#364d63')
  const ssdPoints = SCREWS.filter((s) => s.part === 'ssd')
  for (const x of [ssdPoints[0].pos[0], ssdPoints[1].pos[0]]) {
    const points = ssdPoints.filter((s) => s.pos[0] === x)
    mountingPlate(g, x, 0.25, points[0].pos[2], 0.068, 0.62, 0.082,
      points.map(({ pos }) => [pos[0], pos[1]]), 0.011, '#394f66')
  }

  // Open-ended stamped-steel 3.5" HDD lower drive cage (OPEN on -X connector end so SATA power/data plugs seat cleanly with zero clipping!)
  box(g, 1.03, -1.045, -0.15, 0.72, 0.03, 0.48, '#2b3e52', { metalness: 0.4 })
  box(g, 1.38, -0.82, -0.15, 0.03, 0.48, 0.48, '#2b3e52', { metalness: 0.4 })
  // Front rails have two holes each. The rear rails are visible behind the drive.
  const hddPoints = SCREWS.filter((s) => s.part === 'hdd')
  for (const y of [hddPoints[0].pos[1], hddPoints[2].pos[1]]) {
    const points = hddPoints.filter((s) => s.pos[1] === y)
    mountingPlate(g, 1.03, y, points[0].pos[2], 0.72, 0.055, 0.025,
      points.map(({ pos }) => [pos[0], pos[1]]), 0.011, '#394f66')
  }
  instancedBoxes(
    g,
    0.72,
    0.055,
    0.024,
    '#394f66',
    [
      { x: 1.03, y: -0.68, z: -0.382 },
      { x: 1.03, y: -0.96, z: -0.382 },
    ],
    { metalness: 0.45 }
  )
  instancedBoxes(
    g,
    0.035,
    0.46,
    0.024,
    '#394f66',
    [
      { x: 0.70, y: -0.82, z: 0.082 },
      { x: 1.36, y: -0.82, z: 0.082 },
      { x: 0.70, y: -0.82, z: -0.382 },
      { x: 1.36, y: -0.82, z: -0.382 },
    ],
    { metalness: 0.45 }
  )

  // Removable PCIe rear slot cover
  const gpuPoints = SCREWS.filter((s) => s.part === 'gpu')
  mountingPlate(g, -1.425, -0.245, 0.314, 0.19, 0.39, 0.025,
    gpuPoints.map(({ pos }) => [pos[0], pos[1]]), 0.016, '#465c72')
  if (!pcieCoverRemoved) {
    const cover = box(g, -1.49, -0.27, -0.05, 0.05, 0.32, 0.72, '#8ea4ba', { metalness: 0.5 })
    cover.userData.trainingClick = { type: 'pcieCover' }
  }

  // Top front Power Button
  const pwrBtn = cyl(
    g,
    1.22,
    1.61,
    0.38,
    0.09,
    0.09,
    0.04,
    poweredOn ? '#5ef0b4' : '#53ebdc',
    0,
    { emissive: poweredOn ? '#5ef0b4' : '#256c69', emissiveIntensity: poweredOn ? 1.1 : 0.45 }
  )
  pwrBtn.userData.trainingClick = { type: 'powerButton' }

  for (const id of CASE_CABLE_IDS) {
    const [x, y, z] = CASE_PLUGS[id].source
    const audio = id === 'hd_audio'
    for (const offset of audio ? [-0.041, 0.041] : [0]) {
      const port = audio
        ? cyl(g, x + offset, 1.601, z, 0.027, 0.027, 0.01, '#0d151e', 0)
        : box(g, x, 1.6, z, 0.16, 0.015, 0.066, '#0d151e')
      if (!audio) box(g, x, 1.61, z + 0.013, 0.128, 0.005, 0.02, id === 'usb3' ? '#388bdd' : '#555e61')
      port.name = 'case-port-' + id
    }
    box(g, x, y, z, 0.077, 0.033, 0.065, '#18212a').name = 'case-lead-source-' + id
  }

  // Tempered Glass Side Panel
  const panel = new T.Group()
  if (sidePanelOpen) {
    panel.position.set(-3.02, 0.0, 1.04)
    panel.rotation.y = 0.25
  } else {
    panel.position.set(0, 0, 0.62)
  }
  box(panel, 0, 0, 0, 2.96, 2.98, 0.035, '#8ad5eb', {
    opacity: sidePanelOpen ? 0.22 : 0.34,
    roughness: 0.15,
  })
  instancedCyls(panel, 0.045, 0.045, 0.04, '#b8c8d8', Math.PI / 2, [
    { x: -1.4, y: -1.4, z: 0.03 },
    { x: -1.4, y: 1.4, z: 0.03 },
    { x: 1.4, y: -1.4, z: 0.03 },
    { x: 1.4, y: 1.4, z: 0.03 },
  ])
  g.add(panel)

  return g
}

const pinOneShape = new T.Shape()
pinOneShape.moveTo(0, 0)
pinOneShape.lineTo(0, -1)
pinOneShape.lineTo(1, 0)
pinOneShape.closePath()
const pinOneGeometry = new T.ShapeGeometry(pinOneShape)
pinOneGeometry.userData.shared = true

function addPinOneMarker(parent: T.Group, x: number, y: number, z: number, size: number) {
  const marker = new T.Mesh(pinOneGeometry, mat('#f6af1f', { emissive: '#ffac00', emissiveIntensity: 0.38 }))
  marker.position.set(x, y, z)
  marker.scale.setScalar(size)
  parent.add(marker)
}

export const CPU_LEVER_OPEN_ANGLE = Math.PI * 0.42

export interface PartMeshParams {
  poweredOn: boolean
  cpuLeverOpen?: boolean
  cpuRotation: 0 | 90 | 180 | 270
  ramNotchAligned: boolean
  psuFanDown: boolean
  onTable: boolean
}

export function buildPartMesh(partId: TrainingPartId, p: PartMeshParams): T.Group {
  const g = new T.Group()
  const powered = p.poweredOn && !p.onTable

  if (partId === 'board') {
    box(g, 0, 0, 0, 2.04, 1.92, 0.075, '#146664')
    instancedBoxes(
      g,
      0.081,
      0.10,
      0.11,
      '#526980',
      Array.from({ length: 5 }, (_, i) => ({ x: -0.84 + i * 0.115, y: 0.80, z: 0.085 }))
    )
    const ioX = BOARD_IO.x - BOARD_MOUNT[0]
    const ioY = BOARD_IO.y - BOARD_MOUNT[1]
    const ioZ = BOARD_IO.z - BOARD_MOUNT[2]
    box(g, ioX + 0.14, ioY, ioZ, 0.36, BOARD_IO.height - 0.045, BOARD_IO.depth - 0.04, '#8599ac', { metalness: 0.58 })
    for (const [index, offset] of [0.20, 0.08, -0.05, -0.18].entries()) {
      box(g, ioX - 0.043, ioY + offset, ioZ, 0.008, 0.062, 0.14, '#141e2b')
      if (index < 3) box(g, ioX - 0.049, ioY + offset - 0.01, ioZ, 0.006, 0.016, 0.098, index === 1 ? '#4f8fb4' : '#afbac4')
    }
    // CPU Socket
    box(g, -0.24, 0.38, 0.056, 0.55, 0.55, 0.075, '#879bb0')
    box(g, -0.24, 0.38, 0.098, 0.43, 0.43, 0.018, '#253548')
    addPinOneMarker(g, -0.50, 0.64, 0.11, 0.08)

    // Socket retention lever
    const leverGroup = new T.Group()
    leverGroup.position.set(0.06, 0.14, 0.09)
    if (!p.onTable) {
      leverGroup.name = 'cpuSocketLever'
      leverGroup.rotation.x = p.cpuLeverOpen ? CPU_LEVER_OPEN_ANGLE : 0
      leverGroup.userData.trainingClick = { type: 'cpuLever' }
    }
    box(leverGroup, 0, 0.24, 0, 0.038, 0.48, 0.038, '#cfd9e3', { metalness: 0.8 })
    box(leverGroup, 0.027, 0.466, 0, 0.075, 0.027, 0.038, '#cfd9e3', { metalness: 0.8 })
    g.add(leverGroup)

    // 4 DIMM Slots (instanced)
    instancedBoxes(g, 0.058, 1.02, 0.088, '#253548', [
      { x: 0.34, y: 0.29, z: 0.076 },
      { x: 0.58, y: 0.29, z: 0.076 },
    ])
    instancedBoxes(g, 0.058, 1.02, 0.088, '#2e5763', [
      { x: 0.46, y: 0.29, z: 0.076 },
      { x: 0.70, y: 0.29, z: 0.076 },
    ])
    instancedBoxes(g, 0.062, 0.045, 0.095, '#879bb0', [
      { x: 0.34, y: 0.81, z: 0.085 },
      { x: 0.34, y: -0.23, z: 0.085 },
      { x: 0.58, y: 0.81, z: 0.085 },
      { x: 0.58, y: -0.23, z: 0.085 },
    ])
    if (p.onTable) {
      instancedBoxes(g, 0.062, 0.045, 0.095, '#46eadb', [
        { x: 0.46, y: 0.81, z: 0.085 },
        { x: 0.46, y: -0.23, z: 0.085 },
        { x: 0.70, y: 0.81, z: 0.085 },
        { x: 0.70, y: -0.23, z: 0.085 },
      ])
    }

    // PCIe x16 Slot
    box(g, -0.11, -0.63, 0.07, 1.26, 0.084, 0.085, '#bfcac8')
    if (p.onTable) {
      box(g, 0.55, -0.63, 0.085, 0.09, 0.08, 0.095, '#46eadb')
    }

    // 6 Screw hole pads (instanced)
    instancedCyls(
      g,
      0.05,
      0.05,
      0.02,
      '#e9b87a',
      Math.PI / 2,
      BOARD_SCREWS.map((s) => ({
        x: s.pos[0] - BOARD_MOUNT[0],
        y: s.pos[1] - BOARD_MOUNT[1],
        z: 0.042,
      }))
    )
    instancedCyls(g, 0.021, 0.021, 0.002, '#18222e', Math.PI / 2,
      BOARD_SCREWS.map(s => ({ x: s.pos[0] - BOARD_MOUNT[0], y: s.pos[1] - BOARD_MOUNT[1], z: 0.053 })))

    // Header blocks on board (molded dark SATA L-key receptacles on SATA1/SATA2 for realism)
    if (!p.onTable) {
      const [px, py, pz] = JFP1_PIN_ORIGIN.map((coordinate, i) => coordinate - BOARD_MOUNT[i])
      box(g, px + 2 * PIN_PITCH, py + PIN_PITCH / 2, pz - 0.037, PIN_PITCH * 4.95, PIN_PITCH * 1.94, 0.032, '#171b20').name = 'JFP1-base'
      for (let number = 1; number <= 9; number++) {
        const x = px + Math.floor((number - 1) / 2) * PIN_PITCH
        const y = py + (1 - number % 2) * PIN_PITCH
        box(g, x, y, pz, 0.011, 0.011, JFP1_PIN_HEIGHT, '#c6bab0', { metalness: 0.65 }).name = 'JFP1-' + number
      }
      for (const h of HEADERS.filter(h => h.requiresPart === 'board' && h.category !== 'front')) {
        const lx = h.pos[0] + 0.30
        const ly = h.pos[1] - 0.38
        const lz = h.pos[2] + 0.41
        if (h.category === 'case') {
          const id = CASE_CABLE_IDS.find(id => getCableDef(id).targetHeaderId === h.id)!
          const socket = buildCaseConnector(id, true)
          socket.position.set(lx, ly, lz)
          socket.rotation.set(...CASE_PLUGS[id].rotation)
          g.add(socket)
        } else if (h.id === 'SATA1' || h.id === 'SATA2') {
          box(g, lx, ly, lz, 0.095, 0.062, 0.065, '#131b24')
          box(g, lx, ly, lz + 0.024, 0.076, 0.036, 0.022, '#090d12')
          box(g, lx - 0.004, ly, lz + 0.028, 0.052, 0.012, 0.014, '#e6b85c', { metalness: 0.75 })
          box(g, lx, ly + 0.034, lz + 0.012, 0.095, 0.010, 0.045, h.color, { emissive: h.color, emissiveIntensity: 0.4 })
        } else if (h.id === 'ATX_PWR1' || h.id === 'CPU_PWR1') {
          const main = h.id === 'ATX_PWR1'
          box(g, lx, ly, lz, main ? 0.108 : 0.146, main ? 0.235 : 0.082, 0.055, '#252a2d')
        } else {
          box(g, lx, ly, lz, 0.09, 0.065, 0.055, h.color, { emissive: h.color, emissiveIntensity: 0.35 })
        }
      }
    }
  } else if (partId === 'cpu') {
    const inner = new T.Group()
    inner.rotation.z = -(p.cpuRotation * Math.PI) / 180
    box(inner, 0, 0, 0, 0.48, 0.48, 0.052, '#146664')
    box(inner, 0, 0, 0.045, 0.39, 0.39, 0.055, '#c2cfda', { metalness: 0.5 })
    addPinOneMarker(inner, -0.181, 0.181, 0.074, 0.082)
    g.add(inner)
  } else if (partId === 'ram_a2' || partId === 'ram_b2') {
    const inner = new T.Group()
    if (p.onTable && !p.ramNotchAligned) {
      inner.rotation.z = Math.PI
    }
    box(inner, 0, 0, -0.04, 0.036, 0.92, 0.06, '#e9b87a')
    box(inner, 0, -0.10, -0.05, 0.044, 0.06, 0.075, '#0c1421')
    box(inner, 0, 0, 0.07, 0.066, 0.96, 0.21, '#253548')
    box(
      inner,
      0,
      0,
      0.19,
      0.072,
      0.94,
      0.042,
      '#46eadb',
      powered ? { emissive: '#46eadb', emissiveIntensity: 0.85 } : undefined
    )
    g.add(inner)
  } else if (partId === 'cooler') {
    // Copper coldplate base seating flush onto CPU IHS
    box(g, 0, 0, -0.052, 0.34, 0.34, 0.036, '#b87344', { metalness: 0.6, roughness: 0.35 })
    instancedBoxes(
      g,
      0.92,
      0.085,
      0.026,
      '#6f859b',
      [
        { x: 0, y: 0, z: -0.045, rz: Math.PI / 4 },
        { x: 0, y: 0, z: -0.045, rz: -Math.PI / 4 },
      ],
      { metalness: 0.55 }
    )
    const bosses = [
      { x: -0.32, y: 0.32, z: -0.045 },
      { x: 0.32, y: -0.32, z: -0.045 },
      { x: 0.32, y: 0.32, z: -0.045 },
      { x: -0.32, y: -0.32, z: -0.045 },
    ]
    instancedCyls(g, 0.062, 0.062, 0.032, '#8fa6bc', Math.PI / 2, bosses, { metalness: 0.65 })
    instancedCyls(
      g,
      0.028,
      0.028,
      0.015,
      '#131e2a',
      Math.PI / 2,
      bosses.map((b) => ({ x: b.x, y: b.y, z: -0.026 }))
    )
    instancedBoxes(
      g,
      0.46,
      0.46,
      0.018,
      '#879bb0',
      Array.from({ length: 8 }, (_, i) => ({ x: 0, y: 0, z: i * 0.042 }))
    )
    box(g, 0, 0, 0.35, 0.48, 0.48, 0.055, '#253548')
    fan(g, 0, 0, 0.385, 0.21, '#46eadb', powered)
  } else if (partId === 'ssd') {
    // 2.5" SATA SSD casing & top label
    box(g, 0, 0, 0, 0.42, 0.62, 0.07, '#1d2b38')
    box(g, 0, 0.05, 0.04, 0.32, 0.38, 0.015, '#53ebdc')
    // Recessed bottom SATA connector bay, between the front tray rails.
    box(g, -0.005, -0.296, 0, 0.34, 0.032, 0.068, '#0c1219')
    // 7-Pin SATA Data receptacle (LEFT, narrow: local x = -0.10 -> world x = +0.96)
    box(g, -0.10, -0.312, 0, 0.098, 0.022, 0.056, '#151e29')
    box(g, -0.10, -0.316, 0.005, 0.076, 0.014, 0.012, '#0a0f15')
    box(g, -0.066, -0.316, -0.004, 0.012, 0.014, 0.024, '#0a0f15')
    box(g, -0.102, -0.315, 0.014, 0.066, 0.016, 0.008, '#e6b85c', { metalness: 0.8, roughness: 0.25 })
    // Physical divider between 7-pin Data and 15-pin Power
    box(g, -0.036, -0.310, 0, 0.026, 0.026, 0.060, '#1d2b38')
    // 15-Pin SATA Power receptacle (RIGHT, wider ~1.7x: local x = +0.06 -> world x = +1.12)
    box(g, 0.06, -0.312, 0, 0.160, 0.022, 0.056, '#151e29')
    box(g, 0.06, -0.316, 0.005, 0.136, 0.014, 0.012, '#0a0f15')
    box(g, -0.004, -0.316, -0.004, 0.012, 0.014, 0.024, '#0a0f15')
    box(g, 0.062, -0.315, 0.014, 0.128, 0.016, 0.008, '#e6b85c', { metalness: 0.8, roughness: 0.25 })
  } else if (partId === 'hdd') {
    // 3.5" SATA HDD aluminum body, top cover plate & label + bottom controller PCB
    box(g, 0, 0, 0, 0.68, 0.40, 0.44, '#324457', { metalness: 0.35 })
    box(g, 0, 0.204, 0, 0.62, 0.015, 0.38, '#b4c5d4', { metalness: 0.5 })
    box(g, 0, 0.214, 0.04, 0.38, 0.01, 0.22, '#1f3347')
    box(g, -0.04, -0.192, 0, 0.56, 0.022, 0.39, '#123e3b')
    // Recessed SATA connector bay on -X rear face along bottom PCB edge (local x = -0.34, local y = -0.115 -> world [0.68, -0.935])
    box(g, -0.334, -0.115, 0.0, 0.026, 0.088, 0.39, '#0b1016')
    // 7-Pin SATA Data receptacle (REAR / -Z side, narrow: local z = -0.09 -> world z = -0.24)
    box(g, -0.344, -0.115, -0.09, 0.024, 0.056, 0.098, '#161f2a')
    box(g, -0.348, -0.118, -0.09, 0.016, 0.012, 0.076, '#0a0f15')
    box(g, -0.348, -0.109, -0.056, 0.016, 0.022, 0.012, '#0a0f15')
    box(g, -0.347, -0.109, -0.092, 0.016, 0.010, 0.066, '#e6b85c', { metalness: 0.8, roughness: 0.25 })
    // Physical divider separating 7-pin Data from 15-pin Power
    box(g, -0.342, -0.115, -0.022, 0.028, 0.062, 0.032, '#243242')
    // 15-Pin SATA Power receptacle (FRONT / +Z side, wider ~1.7x: local z = +0.085 -> world z = -0.065)
    box(g, -0.344, -0.115, 0.085, 0.024, 0.056, 0.160, '#161f2a')
    box(g, -0.348, -0.118, 0.085, 0.016, 0.012, 0.136, '#0a0f15')
    box(g, -0.348, -0.109, 0.021, 0.016, 0.022, 0.012, '#0a0f15')
    box(g, -0.347, -0.109, 0.087, 0.016, 0.010, 0.128, '#e6b85c', { metalness: 0.8, roughness: 0.25 })
  } else if (partId === 'gpu') {
    box(g, 0, 0, 0.32, 1.82, 0.39, 0.73, '#253548')
    box(g, 0, 0, 0.702, 1.80, 0.35, 0.045, '#526980')
    for (const fx of [-0.46, 0.46]) fan(g, fx, 0, 0.736, 0.175, '#ff7b72', powered)
    // PCIe x16 gold edge connector seating directly into motherboard PCIe slot
    box(g, -0.14, 0.02, -0.095, 1.04, 0.042, 0.11, '#e9b87a', { metalness: 0.55 })
    box(g, -0.96, 0.02, 0.28, 0.08, 0.46, 0.22, '#9fb3c8', { metalness: 0.6 })
    box(g, -0.990, 0.025, 0.447, 0.026, 0.39, 0.129, '#879bb0', { metalness: 0.55 })
    const [gx, gy, gz] = TRAINING_PARTS.find((p) => p.id === 'gpu')!.mountPos
    const points = SCREWS.filter((s) => s.part === 'gpu')
    mountingPlate(g, -0.96, 0.025, points[0].pos[2] - gz, 0.083, 0.39, 0.018,
      points.map(({ pos }) => [pos[0] - gx, pos[1] - gy]), 0.016, '#879bb0')
    box(g, 0.64, 0.22, 0.50, 0.16, 0.08, 0.10, '#282c31')
  } else if (partId === 'psu') {
    // Extended flush to case rear flange (local x in [-0.80, +0.62] -> world x in [-1.52, -0.10])
    box(g, -0.09, 0, 0, 1.42, 0.63, 0.86, '#253548')
    box(g, -0.09, 0.01, 0.438, 1.34, 0.56, 0.02, '#3d5166')
    box(g, -0.09, 0.15, 0.452, 1.14, 0.06, 0.014, '#ffd166')
    box(g, -0.09, -0.04, 0.452, 0.72, 0.16, 0.012, '#182433')
    const fanY = p.psuFanDown ? -0.32 : 0.32
    const f = new T.Group()
    fan(f, 0, 0, 0, 0.25, '#8296ab', powered)
    f.rotation.x = p.psuFanDown ? Math.PI / 2 : -Math.PI / 2
    f.position.set(-0.18, fanY, 0)
    g.add(f)

    // Physically credible ATX PSU rear panel on -X face (honeycomb/slotted grille, IEC C14 inlet, I/O rocker switch, 4 screw holes)
    const rearX = -0.802
    const yFlip = p.psuFanDown ? 1 : -1
    box(g, rearX, 0, 0, 0.016, 0.59, 0.82, '#161e29')
    // 4 threaded corner mounting holes aligned with psu_1..psu_4 (y = +/-0.20, z = +/-0.32)
    instancedBoxes(g, 0.008, 0.044, 0.044, '#0c1118', [
      { x: rearX - 0.008, y: 0.20, z: -0.32 },
      { x: rearX - 0.008, y: 0.20, z: 0.32 },
      { x: rearX - 0.008, y: -0.20, z: -0.32 },
      { x: rearX - 0.008, y: -0.20, z: 0.32 },
    ])
    // Exhaust ventilation grille cavity + crisp cross-mesh ribs (z in [-0.24, +0.06], clear of all 4 screws)
    box(g, rearX - 0.006, 0, -0.09, 0.012, 0.39, 0.30, '#0a0e14')
    instancedBoxes(
      g,
      0.008,
      0.014,
      0.295,
      '#46586b',
      Array.from({ length: 7 }, (_, i) => ({ x: rearX - 0.012, y: -0.165 + i * 0.055, z: -0.09 })),
      { metalness: 0.45 }
    )
    instancedBoxes(
      g,
      0.008,
      0.385,
      0.014,
      '#46586b',
      Array.from({ length: 6 }, (_, i) => ({ x: rearX - 0.012, y: 0, z: -0.215 + i * 0.05 })),
      { metalness: 0.45 }
    )
    // Recessed IEC C14 3-prong AC power inlet (z = +0.195, y = -0.075 * yFlip)
    const c14Y = -0.075 * yFlip
    const c14Z = 0.195
    box(g, rearX - 0.012, c14Y, c14Z, 0.022, 0.145, 0.195, '#222b36')
    box(g, rearX - 0.018, c14Y, c14Z, 0.014, 0.108, 0.156, '#090d12')
    instancedBoxes(
      g,
      0.024,
      0.016,
      0.032,
      '#cfd9e3',
      [
        { x: rearX - 0.016, y: c14Y + 0.022 * yFlip, z: c14Z },
        { x: rearX - 0.016, y: c14Y - 0.018 * yFlip, z: c14Z - 0.044 },
        { x: rearX - 0.016, y: c14Y - 0.018 * yFlip, z: c14Z + 0.044 },
      ],
      { metalness: 0.75, roughness: 0.25 }
    )
    // Tactile ATX I/O rocker power switch (z = +0.195, y = +0.10 * yFlip)
    const swY = 0.10 * yFlip
    const swZ = 0.195
    box(g, rearX - 0.012, swY, swZ, 0.022, 0.102, 0.145, '#1d2631')
    const rocker = buildPsuRocker(powered)
    rocker.position.set(rearX - 0.025, swY, swZ)
    const harness = buildFixedPsuHarness()
    harness.position.set(0.624, 0, -0.12)
    g.add(rocker, harness)
  }

  return g
}

// Cache cable tube geometries by cable ID since cable waypoints are static!
const cableTubeGeoCache = new Map<CableId, T.BufferGeometry>()

function sharedCableTubeGeo(c: (typeof CABLES)[number]): T.BufferGeometry {
  let geo = cableTubeGeoCache.get(c.id)
  if (!geo) {
    const pts = c.waypoints.map((pt) => new T.Vector3(...pt))
    if (c.category === 'front') {
      const [x, y, z] = getHeaderDef(c.targetHeaderId).pos
      pts[pts.length - 1].set(x, y, z + 0.052)
    }
    const curve = new T.CatmullRomCurve3(pts, false, 'centripetal')
    const segments = Math.min(42, Math.max(16, pts.length * 4))
    if (isPsuCable(c.id) || c.category === 'front') {
      const count = c.category === 'front' ? 2 : c.id === 'atx_24' ? 5 : 3
      const tubes = Array.from({ length: count }, (_, index) => {
        const offset = (index - (count - 1) / 2) * 0.012
        const points = pts.map((point) => point.clone())
        for (let i = 1; i < points.length; i++) {
          if (c.category === 'front') {
            points[i].x += (index - 0.5) * (i === points.length - 1 ? PIN_PITCH : 0.026)
          } else if (c.id === 'gpu_pcie' || c.id === 'hdd_sata_pwr') points[i].z += offset
          else if (c.id === 'atx_24') points[i].y += offset
          else points[i].x += offset
        }
        return new T.TubeGeometry(new T.CatmullRomCurve3(points), segments, c.category === 'front' ? 0.0045 : 0.008, 6, false)
      })
      geo = mergeGeometries(tubes, c.category === 'front')
      for (const tube of tubes) tube.dispose()
    } else {
      const radius = isCaseCable(c.id) ? CASE_PLUGS[c.id].radius : c.category === 'drive' ? 0.016 : 0.012
      if (isCaseCable(c.id)) {
        const { position, outward } = plugSeat(c.id)
        pts.push(position.addScaledVector(outward, CASE_PLUGS[c.id].size[2] / 2))
      }
      geo = new T.TubeGeometry(curve, segments, radius, 7, false)
    }
    geo.userData.shared = true
    cableTubeGeoCache.set(c.id, geo)
  }
  return geo
}

function addSataPlug(
  g: T.Object3D,
  pos: [number, number, number],
  size: [number, number, number],
  collarPos: [number, number, number],
  collarSize: [number, number, number],
  accentColor: string,
  cableId: CableId,
  withLatch = false
) {
  const body = new T.Mesh(sharedBoxGeo(size[0], size[1], size[2]), mat('#151c24', { roughness: 0.48, metalness: 0.15 }))
  body.position.set(...pos)
  body.userData.trainingClick = { type: 'cable', cableId }
  g.add(body)

  const collar = new T.Mesh(
    sharedBoxGeo(collarSize[0], collarSize[1], collarSize[2]),
    mat(accentColor, { emissive: accentColor, emissiveIntensity: 0.22, roughness: 0.45 })
  )
  collar.position.set(...collarPos)
  collar.userData.trainingClick = { type: 'cable', cableId }
  g.add(collar)

  if (withLatch) {
    const latch = new T.Mesh(
      sharedBoxGeo(size[0] * 0.42, size[1] * 0.45, 0.012),
      mat('#98acc0', { metalness: 0.75, roughness: 0.25 })
    )
    latch.position.set(pos[0], pos[1], pos[2] + size[2] * 0.52)
    latch.userData.trainingClick = { type: 'cable', cableId }
    g.add(latch)
  }
}

// The same keyed connector is used in the player's hand and in the saved assembly.
export function buildPsuPlug(id: PsuCableId): T.Group {
  const g = new T.Group()
  const [w, h, d] = PSU_PLUGS[id].size
  const { color, category } = getCableDef(id)
  const main = id === 'atx_24'
  g.name = 'plug-' + id
  g.userData.trainingClick = { type: 'cable', cableId: id }
  box(g, 0, 0, 0, w, h, d, '#252d38', { roughness: 0.68 })
  box(g, 0, 0, d * 0.5 + 0.009, w * 0.77, h * 0.78, 0.019, color, { emissive: color, emissiveIntensity: 0.32 })
  if (category === 'power') {
    box(g, main ? w / 2 : 0, main ? 0 : h / 2, 0, 0.033, 0.032, d * 0.88, '#647588')
    const columns = main ? 2 : 4
    const rows = main ? 12 : 2
    const holes = Array.from({ length: rows * columns }, (_, i) => ({
      x: ((i % columns + 0.5) / columns - 0.5) * w * 0.87,
      y: ((Math.floor(i / columns) + 0.5) / rows - 0.5) * h * 0.9,
      z: -d / 2,
    }))
    instancedBoxes(g, w / columns * 0.58, h / rows * 0.62, 0.004, '#080d15', holes)
  } else {
    box(g, 0, 0, -d / 2, w * 0.82, 0.012, 0.004, '#dcb772')
    box(g, -w * 0.39, 0.007, -d / 2, 0.009, 0.017, 0.004, '#dcb772')
  }
  return g
}

export function buildCaseConnector(id: CaseCableId, socket = false): T.Group {
  const group = new T.Group()
  const { size: [w, h, d], columns, key, shroud } = CASE_PLUGS[id]
  const { color, targetHeaderId } = getCableDef(id)
  const face = caseSocketFace(id)
  const shell = shroud ? '#294b6c' : '#252c36'
  group.name = socket ? 'socket-' + targetHeaderId : 'plug-' + id
  if (!socket) {
    group.userData.trainingClick = { type: 'cable', cableId: id }
    box(group, 0, 0, 0, w, h, d, shell)
    box(group, 0, 0, d / 2 + 0.007, w * 0.44, h * 0.70, 0.014, '#18212a')
    box(group, 0, -h / 2 - 0.002, 0, w * 0.68, 0.005, d * 0.54, color)
    if (shroud) box(group, 0, h / 2, -d * 0.22, 0.057, 0.016, d * 0.54, shell)
  } else {
    box(group, 0, 0, -0.038, w + 0.015, h + 0.012, 0.024, shell)
    if (shroud) {
      const wall = 0.010
      const mid = (face - 0.026) / 2
      const height = face + 0.026
      for (const side of [-1, 1]) box(group, side * (w / 2 + wall / 2), 0, mid, wall, h + wall * 2, height, shell)
      box(group, 0, -h / 2 - wall / 2, mid, w, wall, height, shell)
      for (const side of [-1, 1]) box(group, side * (w + 0.062) / 4, h / 2 + wall / 2, mid, (w - 0.062) / 2, wall, height, shell)
    }
  }
  const pitch = shroud ? 0.021 : 0.025
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < columns; col++) {
      const blocked = col === key[0] && row === key[1]
      const x = (col - (columns - 1) / 2) * pitch
      const y = (row - 0.5) * (shroud ? 0.044 : 0.027)
      if (socket && !blocked) {
        box(group, x, y, (face - 0.028) / 2, 0.008, 0.008, face + 0.028, '#d3ad69', { metalness: 0.55 }).name = 'pin'
      } else if (!socket) {
        box(group, x, y, -d / 2 - 0.001, 0.013, 0.014, 0.003, blocked ? color : '#090e14').name = blocked ? 'key' : 'contact'
      }
    }
  }
  return group
}

export function buildConnectedCablesGroup(cables: Record<CableId, { connected: boolean }>): T.Group {
  const g = new T.Group()
  for (const c of CABLES) {
    if (!cables[c.id].connected) continue
    const hdr = getHeaderDef(c.targetHeaderId)
    const sleeve = mat(isDragLead(c.id) ? '#292d31' : c.color, { roughness: 0.78 })
    const tube = new T.Mesh(sharedCableTubeGeo(c), c.category === 'front'
      ? [sleeve, mat('#b4bcc1', { roughness: 0.78 })] : sleeve)
    tube.userData.trainingClick = { type: 'cable', cableId: c.id }
    g.add(tube)

    if (isDragLead(c.id)) {
      const plug = isCaseCable(c.id) ? buildCaseConnector(c.id) : buildPsuPlug(c.id)
      const seat = plugSeat(c.id)
      plug.position.copy(seat.position)
      plug.quaternion.copy(seat.quaternion)
      g.add(plug)
      continue
    }
    if (c.id === 'ssd_sata_data') {
      // Narrow 7-pin SATA data plug inserting upward into SSD bottom left bay + motherboard SATA1 plug
      addSataPlug(g, [0.96, -0.084, -0.345], [0.094, 0.052, 0.052], [0.96, -0.116, -0.345], [0.044, 0.022, 0.034], c.color, c.id, true)
      addSataPlug(g, [hdr.pos[0], hdr.pos[1], hdr.pos[2]], [0.082, 0.048, 0.062], [hdr.pos[0] + 0.042, hdr.pos[1], hdr.pos[2]], [0.024, 0.030, 0.034], c.color, c.id, true)
      continue
    }
    if (c.id === 'hdd_sata_data') {
      // Narrow 7-pin SATA data plug inserting horizontally (+X) into HDD -X rear bay + motherboard SATA2 plug
      addSataPlug(g, [0.652, -0.935, -0.24], [0.056, 0.048, 0.094], [0.618, -0.935, -0.24], [0.024, 0.030, 0.044], c.color, c.id, true)
      addSataPlug(g, [hdr.pos[0], hdr.pos[1], hdr.pos[2]], [0.082, 0.048, 0.062], [hdr.pos[0], hdr.pos[1] - 0.030, hdr.pos[2]], [0.042, 0.022, 0.034], c.color, c.id, true)
      continue
    }

    const pEnd = new T.Vector3(...hdr.pos)
    if (c.category === 'front') {
      const plug = new T.Group()
      plug.name = 'plug-' + c.id
      plug.position.copy(pEnd)
      plug.userData.trainingClick = { type: 'cable', cableId: c.id }
      box(plug, 0, 0, 0.018, JFP1_PLUG_WIDTH, JFP1_PLUG_HEIGHT, 0.064, '#222830')
      box(plug, 0, JFP1_PLUG_HEIGHT * 0.37, 0.051, JFP1_PLUG_WIDTH * 0.88, 0.004, 0.004, c.color)
      for (const sign of [-1, 1]) {
        const x = sign * PIN_PITCH / 2
        box(plug, x, 0, 0.051, 0.022, 0.019, 0.004, '#0d1114')
        if (c.requiresPolarity) {
          box(plug, x, -0.015, 0.052, 0.013, 0.003, 0.004, '#f9f1de')
          if (sign < 0) box(plug, x, -0.015, 0.052, 0.003, 0.013, 0.004, '#f9f1de')
        }
      }
      g.add(plug)
      continue
    }
    const plugSize = [0.08, 0.07, 0.08]
    const plug = new T.Mesh(
      sharedBoxGeo(plugSize[0], plugSize[1], plugSize[2]),
      mat(c.color, { emissive: c.color, emissiveIntensity: 0.35 })
    )
    plug.position.copy(pEnd)
    plug.userData.trainingClick = { type: 'cable', cableId: c.id }
    g.add(plug)

  }
  return g
}

export function disposeTrainingGroup(root: T.Object3D) {
  root.traverse((o) => {
    if (o instanceof T.Mesh && o.geometry && !o.geometry.userData?.shared) {
      o.geometry.dispose()
    }
  })
}

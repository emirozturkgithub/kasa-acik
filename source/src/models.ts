import { blades, bladeFinish } from './fanGeometry'
import * as T from 'three'
import { slotCategory, slots, type Slot } from './catalog'
import type { Build } from './game'
import { buildFixedPsuHarness, buildPsuRocker } from './psuDetails'

export type XYZ = [number, number, number]

// Open side faces +Z. Chassis origin is center of its rear tray.
export const mount: Record<Slot, XYZ> = {
  case: [0, 0, 0],
  board: [-0.30, 0.38, -0.41],
  cpu: [-0.54, 0.76, -0.31],
  ramA1: [0.04, 0.67, -0.31],
  ramA2: [0.16, 0.67, -0.31],
  ramB1: [0.28, 0.67, -0.31],
  ramB2: [0.40, 0.67, -0.31],
  gpu: [-0.41, -0.27, -0.18],
  cooler: [-0.54, 0.76, -0.17],
  ssd: [-0.28, 0.22, -0.35],
  psu: [-0.72, -1.16, 0],
}

// Marker positions stay clearly separated, including staggered 4 DIMM channels.
export const marker: Record<Slot, XYZ> = {
  case: [0, -1.48, 0],
  board: [-1.08, 1.24, -0.25],
  cpu: [-0.56, 0.80, -0.15],
  ramA1: [-0.02, 1.32, -0.18],
  ramA2: [0.16, 1.05, -0.05],
  ramB1: [0.34, 1.32, -0.18],
  ramB2: [0.52, 1.05, -0.05],
  gpu: [-0.41, -0.32, 0.55],
  cooler: [-0.88, 1.04, 0.44],
  ssd: [0.08, 0.22, -0.20],
  psu: [-0.72, -1.18, 0.45],
}

// 3D volumetric drop zones for direct drag-and-drop and click placement inside the case/desk.
export const dropZones: Record<Slot, { pos: XYZ; size: XYZ }> = {
  case: { pos: [0, -0.35, 0], size: [4.6, 3.2, 2.8] },
  board: { pos: [-0.30, 0.38, -0.34], size: [2.25, 2.05, 0.45] },
  psu: { pos: [-0.72, -1.16, 0], size: [1.50, 0.80, 1.05] },
  cpu: { pos: [-0.54, 0.76, -0.26], size: [0.72, 0.72, 0.28] },
  cooler: { pos: [-0.54, 0.76, -0.02], size: [0.95, 0.95, 0.82] },
  ramA1: { pos: [0.04, 0.67, -0.25], size: [0.115, 1.08, 0.36] },
  ramA2: { pos: [0.16, 0.67, -0.25], size: [0.115, 1.08, 0.36] },
  ramB1: { pos: [0.28, 0.67, -0.25], size: [0.115, 1.08, 0.36] },
  ramB2: { pos: [0.40, 0.67, -0.25], size: [0.115, 1.08, 0.36] },
  ssd: { pos: [-0.28, 0.22, -0.30], size: [0.96, 0.40, 0.24] },
  gpu: { pos: [-0.41, -0.27, 0.16], size: [2.15, 0.56, 0.92] },
}

const steel = '#526980'
const edge = '#879bb0'
const dark = '#253548'
const darker = '#182433'
const pcb = '#146664'
const cyan = '#46eadb'
const gold = '#e9b87a'
const silver = '#c2cfda'
const pasteSilver = '#b8c7d4'

// Shared material pool (never disposed per part)
const materials = new Map<string, T.MeshStandardMaterial>()
function mat(color: string, emissive?: string, emissiveIntensity = 0) {
  const key = `${color}|${emissive ?? ''}|${emissiveIntensity}`
  let m = materials.get(key)
  if (!m) {
    m = new T.MeshStandardMaterial({
      color,
      roughness: 0.58,
      metalness: 0.22,
      emissive: emissive ? new T.Color(emissive) : new T.Color(0x000000),
      emissiveIntensity,
    })
    materials.set(key, m)
  }
  return m
}

function rgbMat(color: string) {
  const m = new T.MeshStandardMaterial({
    color,
    emissive: new T.Color(color),
    emissiveIntensity: 0.55,
    roughness: 0.3,
    metalness: 0.1,
  })
  m.userData.disposable = true
  return m
}

// Shared primitive geometry pool (userData.shared = true -> never disposed per part)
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

function sharedCylGeo(r: number, depth: number, segs = 16): T.CylinderGeometry {
  const key = `${r.toFixed(4)}|${depth.toFixed(4)}|${segs}`
  let g = cylGeoCache.get(key)
  if (!g) {
    g = new T.CylinderGeometry(r, r, depth, segs)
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
  c: string,
  isRgb = false
) {
  const m = isRgb ? rgbMat(c) : mat(c)
  const mesh = new T.Mesh(sharedBoxGeo(w, h, d), m)
  mesh.position.set(x, y, z)
  if (isRgb) mesh.userData.isRgb = true
  g.add(mesh)
  return mesh
}

function disc(g: T.Object3D, x: number, y: number, z: number, r: number, c: string, depth = 0.026) {
  const m = new T.Mesh(sharedCylGeo(r, depth, 16), mat(c))
  m.rotation.x = Math.PI / 2
  m.position.set(x, y, z)
  g.add(m)
  return m
}

function instancedBoxes(
  g: T.Object3D,
  w: number,
  h: number,
  d: number,
  c: string,
  items: Array<{ x: number; y: number; z: number; rx?: number; ry?: number; rz?: number }>,
  useInstancing: boolean
) {
  if (!useInstancing || items.length <= 1) {
    for (const it of items) {
      const m = box(g, it.x, it.y, it.z, w, h, d, c)
      if (it.rx) m.rotation.x = it.rx
      if (it.ry) m.rotation.y = it.ry
      if (it.rz) m.rotation.z = it.rz
    }
    return
  }
  const mesh = new T.InstancedMesh(sharedBoxGeo(w, h, d), mat(c), items.length)
  items.forEach((it, idx) => {
    tmpDummy.position.set(it.x, it.y, it.z)
    tmpDummy.rotation.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0)
    tmpDummy.scale.set(1, 1, 1)
    tmpDummy.updateMatrix()
    mesh.setMatrixAt(idx, tmpDummy.matrix)
  })
  mesh.instanceMatrix.needsUpdate = true
  g.add(mesh)
}

function instancedDiscs(
  g: T.Object3D,
  r: number,
  depth: number,
  c: string,
  items: Array<{ x: number; y: number; z: number }>,
  useInstancing: boolean
) {
  if (!useInstancing || items.length <= 1) {
    for (const it of items) disc(g, it.x, it.y, it.z, r, c, depth)
    return
  }
  const mesh = new T.InstancedMesh(sharedCylGeo(r, depth, 16), mat(c), items.length)
  items.forEach((it, idx) => {
    tmpDummy.position.set(it.x, it.y, it.z)
    tmpDummy.rotation.set(Math.PI / 2, 0, 0)
    tmpDummy.scale.set(1, 1, 1)
    tmpDummy.updateMatrix()
    mesh.setMatrixAt(idx, tmpDummy.matrix)
  })
  mesh.instanceMatrix.needsUpdate = true
  g.add(mesh)
}

const rimGeo = new T.TorusGeometry(.957, .031, 6, 48)
rimGeo.userData.shared = true
function rim(g: T.Object3D, x: number, y: number, z: number, r: number, color: string) {
  const m = new T.Mesh(rimGeo, mat(color))
  m.scale.setScalar(r)
  m.position.set(x,y,z)
  g.add(m)
}

function fan(g: T.Object3D, x: number, y: number, z: number, r: number, ring: string, useInstancing: boolean) {
  const housing = new T.Group()
  housing.position.set(x,y,z)
  g.add(housing)
  disc(housing,0,0,0,r,'#0e131b',.022)
  rim(housing,0,0,.042,r,ring)
  const rotor = new T.Group()
  rotor.position.z = .041
  rotor.userData.isFan = true
  const wheel = new T.Mesh(blades, bladeFinish)
  wheel.scale.setScalar(r)
  rotor.add(wheel)
  disc(rotor,0,0,.005,r*.275,'#1d242e',.044)
  disc(rotor,0,0,.031,r*.18,'#72808c',.01)
  housing.add(rotor)
  if (r > .18) {
    const corners = [-1,1].flatMap(i => [-1,1].map(j => ({x: i*r*.92, y: j*r*.92, z: .02})))
    instancedDiscs(housing, r*.064, .025, '#869099', corners, useInstancing)
  }
}

function hose(g: T.Group, points: XYZ[], radius: number, color: string) {
  const curve = new T.CatmullRomCurve3(points.map(v => new T.Vector3(...v)))
  g.add(new T.Mesh(new T.TubeGeometry(curve, 30, radius, 10, false), mat(color)))
}

function framedTowerFan(
  g: T.Object3D,
  x: number,
  y: number,
  z: number,
  frameSize: number,
  frameDepth: number,
  ring: string,
  useInstancing: boolean
) {
  const f = new T.Group()
  f.rotation.y = Math.PI / 2
  f.position.set(x, y, z)
  // Square outer fan housing with subtle corner rails (oriented in fan-local XY, thickness along local Z = world X)
  box(f, 0, 0, -frameDepth * 0.25, frameSize, frameSize, frameDepth * 0.55, darker)
  fan(f, 0, 0, 0.008, frameSize * 0.43, ring, useInstancing)
  g.add(f)
}

function addPsuRearPanel(g: T.Object3D, rearX: number, useInstancing: boolean, flipped = false) {
  const yFlip = flipped ? -1 : 1
  // Anodized ATX rear faceplate flush at x = rearX (facing -X)
  box(g, rearX, 0, 0, 0.016, 0.59, 0.82, '#161e29')

  // 4 corner threaded ATX mounting screw holes aligned with chassis screws (y = +/-0.20, z = +/-0.32)
  const holes = [
    { x: rearX - 0.008, y: 0.20, z: -0.32 },
    { x: rearX - 0.008, y: 0.20, z: 0.32 },
    { x: rearX - 0.008, y: -0.20, z: -0.32 },
    { x: rearX - 0.008, y: -0.20, z: 0.32 },
  ]
  instancedBoxes(g, 0.008, 0.044, 0.044, '#0c1118', holes, useInstancing)

  // Exhaust ventilation grille cavity + crisp cross-mesh ribs (left/center area: z in [-0.24, +0.06], clear of all 4 screws)
  box(g, rearX - 0.006, 0, -0.09, 0.012, 0.39, 0.30, '#0a0e14')
  const hBars = Array.from({ length: 7 }, (_, i) => ({
    x: rearX - 0.012,
    y: -0.165 + i * 0.055,
    z: -0.09,
  }))
  instancedBoxes(g, 0.008, 0.014, 0.295, '#3b4a5c', hBars, useInstancing)
  const vBars = Array.from({ length: 6 }, (_, i) => ({
    x: rearX - 0.012,
    y: 0,
    z: -0.215 + i * 0.05,
  }))
  instancedBoxes(g, 0.008, 0.385, 0.014, '#3b4a5c', vBars, useInstancing)

  // Recessed IEC C14 3-prong AC power inlet (z = +0.195, y = -0.075 * yFlip)
  const c14Y = -0.075 * yFlip
  const c14Z = 0.195
  box(g, rearX - 0.012, c14Y, c14Z, 0.022, 0.145, 0.195, '#222b36')
  box(g, rearX - 0.018, c14Y, c14Z, 0.014, 0.108, 0.156, '#090d12')
  // 3 metallic C14 prongs (center ground pin + left/right live & neutral pins)
  instancedBoxes(
    g,
    0.024,
    0.016,
    0.032,
    '#c8d4df',
    [
      { x: rearX - 0.016, y: c14Y + 0.022 * yFlip, z: c14Z },
      { x: rearX - 0.016, y: c14Y - 0.018 * yFlip, z: c14Z - 0.044 },
      { x: rearX - 0.016, y: c14Y - 0.018 * yFlip, z: c14Z + 0.044 },
    ],
    useInstancing
  )

  // Tactile ATX I/O rocker power switch (z = +0.195, y = +0.10 * yFlip)
  const swY = 0.10 * yFlip
  const swZ = 0.195
  box(g, rearX - 0.012, swY, swZ, 0.022, 0.102, 0.145, '#1d2631')
  const rocker = buildPsuRocker()
  rocker.position.set(rearX - 0.025, swY, swZ)
  g.add(rocker)
}

export function model(slot: Slot, id = '', useInstancing = true): T.Group {
  const g = new T.Group()
  g.userData.slot = slot
  const cat = slotCategory(slot)

  if (cat === 'case') {
    const isH5 = id === 'h5'
    const isO11 = id === 'o11'
    const frameColor = isH5 ? '#cad7e3' : isO11 ? '#223347' : dark
    const trayColor = isH5 ? '#8aa0b5' : isO11 ? '#364d66' : steel
    const accent = isO11 ? '#70c8ff' : isH5 ? '#79f0e4' : cyan

    // Rear tray
    box(g, 0, 0, -0.55, 3.04, 3.08, 0.10, trayColor)
    // Top and bottom rails
    instancedBoxes(
      g,
      3.12,
      0.095,
      1.22,
      frameColor,
      [
        { x: 0, y: -1.55, z: 0 },
        { x: 0, y: 1.55, z: 0 },
      ],
      useInstancing
    )
    // Front pillar (+X) and framed rear wall (-X) with real ATX PSU cutout opening
    box(g, 1.51, 0, 0, 0.07, 3.07, 1.2, frameColor)
    // Rear wall upper panel (above PSU cutout y = -0.88)
    box(g, -1.51, 0.335, 0, 0.07, 2.43, 1.2, frameColor)
    // Rear wall bottom rail (below PSU cutout y = -1.44)
    box(g, -1.51, -1.495, 0, 0.07, 0.11, 1.2, frameColor)
    // Rear wall left/right side flanges framing the ATX PSU opening (z in [-0.39, +0.39])
    instancedBoxes(
      g,
      0.07,
      0.56,
      0.21,
      frameColor,
      [
        { x: -1.51, y: -1.16, z: -0.495 },
        { x: -1.51, y: -1.16, z: 0.495 },
      ],
      useInstancing
    )
    // 4 ATX PSU rear corner mounting tabs aligned with standard ATX screw pattern
    instancedBoxes(
      g,
      0.02,
      0.10,
      0.11,
      trayColor,
      [
        { x: -1.535, y: -0.955, z: -0.34 },
        { x: -1.535, y: -0.955, z: 0.34 },
        { x: -1.535, y: -1.365, z: -0.34 },
        { x: -1.535, y: -1.365, z: 0.34 },
      ],
      useInstancing
    )
    // Rear 120mm exhaust grille, rear I/O shield bay & PCIe expansion louvers on outer rear face (-X)
    box(g, -1.547, 0.84, 0.16, 0.012, 0.66, 0.54, darker)
    instancedBoxes(
      g,
      0.012,
      0.018,
      0.50,
      isH5 ? '#8aa0b5' : steel,
      Array.from({ length: 8 }, (_, i) => ({ x: -1.552, y: 0.56 + i * 0.08, z: 0.16 })),
      useInstancing
    )
    box(g, -1.547, 0.68, -0.30, 0.014, 0.62, 0.22, silver)
    instancedBoxes(
      g,
      0.012,
      0.055,
      0.14,
      darker,
      [
        { x: -1.553, y: 0.88, z: -0.30 },
        { x: -1.553, y: 0.76, z: -0.30 },
        { x: -1.553, y: 0.64, z: -0.30 },
        { x: -1.553, y: 0.51, z: -0.30 },
      ],
      useInstancing
    )
    instancedBoxes(
      g,
      0.014,
      0.042,
      0.64,
      darker,
      Array.from({ length: 5 }, (_, i) => ({ x: -1.548, y: -0.46 + i * 0.095, z: -0.02 })),
      useInstancing
    )
    instancedBoxes(
      g,
      0.095,
      3.16,
      0.065,
      isO11 ? silver : trayColor,
      [
        { x: -1.51, y: 0, z: 0.585 },
        { x: 1.51, y: 0, z: 0.585 },
      ],
      useInstancing
    )
    instancedDiscs(
      g,
      0.035,
      0.026,
      edge,
      [
        { x: -1.51, y: -1.37, z: 0.63 },
        { x: -1.51, y: 1.37, z: 0.63 },
        { x: 1.51, y: -1.37, z: 0.63 },
        { x: 1.51, y: 1.37, z: 0.63 },
      ],
      useInstancing
    )
    instancedBoxes(
      g,
      0.28,
      0.14,
      0.3,
      dark,
      [
        { x: -1.51 * 0.82, y: -1.65, z: -0.37 },
        { x: -1.51 * 0.82, y: -1.65, z: 0.39 },
        { x: 1.51 * 0.82, y: -1.65, z: -0.37 },
        { x: 1.51 * 0.82, y: -1.65, z: 0.39 },
      ],
      useInstancing
    )
    // Top mesh vents (11 -> 1 instanced draw call)
    const topVents = Array.from({ length: 11 }, (_, i) => ({
      x: 0.40 + i * 0.075,
      y: 1.608,
      z: -0.02,
    }))
    instancedBoxes(g, 0.03, 0.015, 0.78, isH5 ? dark : steel, topVents, useInstancing)

    // Front mesh bars (13 -> 1 instanced draw call)
    const frontBars = Array.from({ length: 13 }, (_, i) => ({
      x: 1.555,
      y: -1.24 + i * 0.20,
      z: 0,
    }))
    instancedBoxes(g, 0.018, 0.028, 0.85, isO11 ? accent : steel, frontBars, useInstancing)

    // 3 Front fans
    for (const y of [-0.68, 0.24, 1.06]) {
      const f = new T.Group()
      fan(f, 0, 0, 0, 0.32, accent, useInstancing)
      f.rotation.y = Math.PI / 2
      f.position.set(1.57, y, 0)
      g.add(f)
    }
    if (isO11) {
      box(g, -1.46, 0, 0.56, 0.03, 2.85, 0.03, accent, true)
      box(g, 1.46, 0, 0.56, 0.03, 2.85, 0.03, accent, true)
    }
    box(g, 0, -1.49, 0.61, 2.92, 0.055, 0.05, isH5 ? '#d9e4ee' : edge)
    box(g, -0.73, -1.49, 0.645, 0.79, 0.026, 0.02, accent, true)
  } else if (cat === 'board') {
    const isB760 = id === 'b760'
    const isB650 = id === 'b650'
    const boardColor = isB760 ? '#294d69' : isB650 ? '#1b2837' : pcb
    const vrmColor = isB650 ? '#cfd9e3' : isB760 ? '#5b7288' : steel

    // PCB
    box(g, 0, 0, 0, 2.03, 1.91, 0.075, boardColor)
    // Chipset heatsink & traces (13 -> 1 instanced draw call)
    const traces = Array.from({ length: 13 }, (_, i) => ({
      x: -0.89 + i * 0.14,
      y: -0.54,
      z: 0.045,
    }))
    instancedBoxes(g, 0.016, 0.48, 0.012, isB650 ? '#4e6f8c' : '#669c91', traces, useInstancing)

    // CPU socket
    box(g, -0.24, 0.38, 0.056, 0.55, 0.55, 0.08, edge)
    box(g, -0.24, 0.38, 0.106, 0.43, 0.43, 0.018, dark)

    // 4 separate DIMM slots (instanced by color group)
    instancedBoxes(
      g,
      0.058,
      1.02,
      0.088,
      dark,
      [
        { x: 0.34, y: 0.29, z: 0.076 },
        { x: 0.58, y: 0.29, z: 0.076 },
      ],
      useInstancing
    )
    instancedBoxes(
      g,
      0.058,
      1.02,
      0.088,
      '#2e5763',
      [
        { x: 0.46, y: 0.29, z: 0.076 },
        { x: 0.70, y: 0.29, z: 0.076 },
      ],
      useInstancing
    )
    instancedBoxes(
      g,
      0.062,
      0.045,
      0.095,
      edge,
      [
        { x: 0.34, y: 0.81, z: 0.085 },
        { x: 0.34, y: -0.23, z: 0.085 },
        { x: 0.58, y: 0.81, z: 0.085 },
        { x: 0.58, y: -0.23, z: 0.085 },
      ],
      useInstancing
    )
    instancedBoxes(
      g,
      0.062,
      0.045,
      0.095,
      cyan,
      [
        { x: 0.46, y: 0.81, z: 0.085 },
        { x: 0.46, y: -0.23, z: 0.085 },
        { x: 0.70, y: 0.81, z: 0.085 },
        { x: 0.70, y: -0.23, z: 0.085 },
      ],
      useInstancing
    )

    // M.2 NVMe slot with M-key socket housing on left edge & gold standoff on right edge
    box(g, 0.02, -0.16, 0.05, 0.88, 0.26, 0.03, darker)
    box(g, -0.40, -0.16, 0.072, 0.075, 0.26, 0.055, '#111822')
    disc(g, 0.40, -0.16, 0.068, 0.028, gold)

    // PCIe x16 slots
    instancedBoxes(
      g,
      1.26,
      0.084,
      0.085,
      '#bfcac8',
      [
        { x: -0.11, y: -0.63, z: 0.07 },
        { x: -0.11, y: -0.35, z: 0.07 },
      ],
      useInstancing
    )
    // Top VRM chokes (5 -> 1 instanced draw call)
    const chokes = Array.from({ length: 5 }, (_, i) => ({
      x: -0.84 + i * 0.115,
      y: 0.80,
      z: 0.085,
    }))
    instancedBoxes(g, 0.081, 0.10, 0.11, vrmColor, chokes, useInstancing)

    // Standoff screws (4 -> 1 instanced draw call)
    instancedDiscs(
      g,
      0.037,
      0.026,
      gold,
      [
        { x: -0.91, y: -0.84, z: 0.056 },
        { x: -0.91, y: 0.84, z: 0.056 },
        { x: 0.91, y: -0.84, z: 0.056 },
        { x: 0.91, y: 0.84, z: 0.056 },
      ],
      useInstancing
    )
    instancedBoxes(g,.088,.035,.023,'#242932',Array.from({length:6},(_,i)=>({x:-.584+i*.118,y:-.793,z:.05})),useInstancing)
    instancedDiscs(g,.031,.061,'#c3c4b6',Array.from({length:8},(_,i)=>({x:-.7,y:-.046+i*.088,z:.071})),useInstancing)
    instancedBoxes(g,.024,.49,.02,'#1a222a',Array.from({length:5},(_,i)=>({x:-.935+i*.038,y:.30,z:.236})),useInstancing)
    // Rear I/O shroud, chipset heatsink & board power headers
    box(g, -0.86, 0.3, 0.13, 0.25, 0.64, 0.20, vrmColor)
    if (isB650) {
      box(g, -0.86, 0.3, 0.24, 0.05, 0.42, 0.02, '#62f2e4', true)
    }
    box(g, 0.48, -0.56, 0.08, 0.36, 0.30, 0.075, vrmColor)
    box(g, 0.94, 0.16, 0.075, 0.075, 0.36, 0.09, darker)
    box(g, -0.82, 0.84, 0.075, 0.16, 0.08, 0.09, darker)
  } else if (cat === 'cpu') {
    const isIntel = id === 'i5'
    const isX3D = id === 'r7x3d' || id === 'r7800'
    const isAM5 = id === 'r7800'
    box(g, 0, 0, 0, 0.48, isIntel ? 0.54 : 0.48, 0.052, isIntel ? '#1c6d75' : pcb)
    box(g, 0, 0, 0.045, 0.39, isIntel ? 0.44 : 0.39, 0.055, isAM5 ? '#d0dde8' : silver)
    const pads = [-1,1].flatMap(side=>Array.from({length:8},(_,i)=>({x:.216*side, y:(i-3.5)*.044,z:.029})))
    instancedBoxes(g,.016,.023,.009,gold,pads,useInstancing)
    for (const [i,width] of [.2,.14,.18].entries()) box(g,-.117+width/2,.056-i*.035,.074,width,.011,.003,'#7a858f')
    box(g,-.15,-.145,.074,.031,.031,.003,isX3D ? '#b88c58' : steel)
  } else if (cat === 'ram') {
    const isD4_16 = id === 'd4_16'
    const isD5_16 = id === 'd5_16'
    const isD5_32 = id === 'd5_32'
    const spreaderColor = isD5_32 ? '#34495e' : isD4_16 ? '#1f2e3d' : dark
    const rgbColor = isD5_32 ? '#be92ef' : isD5_16 ? cyan : isD4_16 ? '#76b9ff' : '#4a647a'
    const hasRgb = isD5_16 || isD5_32

    box(g, 0, 0, -0.04, 0.036, 0.92, 0.06, gold)
    box(g, 0, 0, 0.07, 0.066, 0.96, 0.21, spreaderColor)
    box(g, 0, 0, 0.19, 0.072, 0.94, 0.042, rgbColor, hasRgb)
    instancedBoxes(g,.006,.015,.053,'#ffd98e',Array.from({length: 32},(_,i)=>({x:.02,y:-.445+i*.0285,z:-.044})),useInstancing)
    const fins = Array.from({ length: 6 }, (_, i) => ({
      x: 0.036,
      y: -0.35 + i * 0.14,
      z: 0.09,
    }))
    instancedBoxes(g, 0.012, 0.085, 0.10, isD5_32 ? silver : steel, fins, useInstancing)
  } else if (cat === 'gpu') {
    const isNvidia = id === 'rtx4060' || id === 'rtx4070ti'
    const isBig = id === 'rx7800' || id === 'rtx4070ti'
    const len = isBig ? 2.12 : 1.78
    // Anchor rear PCIe I/O bracket consistently at local x = -0.96 so 3-fan cards extend toward front (+X) without rear wall clipping
    const xCenter = -0.94 + len / 2
    const ring = isNvidia ? '#a6df75' : '#ff7b72'
    const shroud = id === 'rtx4070ti' ? '#484e59' : '#222a32'

    // Main GPU cooler shroud & front fan plate
    box(g, xCenter, 0, 0.32, len, 0.39, 0.73, shroud)
    box(g, xCenter, 0, 0.702, len - 0.02, 0.35, 0.045, isBig ? '#38404d' : '#313942')
    const fanOffsets = isBig ? [-0.64, 0, 0.64] : [-0.46, 0.46]
    for (const fx of fanOffsets) {
      fan(g, xCenter + fx, 0, 0.736, isBig ? 0.152 : 0.175, ring, useInstancing)
    }
    instancedBoxes(g, .012, .018, .32, '#77838b', Array.from({length: 32},(_,i)=>({x:xCenter-len*.4+i*len*.8/31,y:.223,z:.367})),useInstancing)
    for(const sign of [-1,1]) {
      const x=xCenter+sign*(len/2-.113)
      box(g,x,0,.732,.138,.341,.024,'#1c232b')
      instancedBoxes(g,.012,.196,.009,'#5e6976',[-1,0,1].map(i=>({x:x+i*.032,y:0,z:.75,rz:-.2})),useInstancing)
    }
    // Full-length backplate & illuminated top accent
    box(g, xCenter, 0.205, 0.36, len - 0.10, 0.03, 0.48, '#314c5b')
    box(g, xCenter - len * 0.24, 0.215, 0.67, isBig ? 0.56 : 0.26, 0.032, 0.03, isNvidia ? '#95ef6d' : cyan, true)
    // PCIe x16 gold edge connector tab seating cleanly into the motherboard PCIe slot (world z = -0.30)
    box(g, xCenter - len * 0.16, 0.02, -0.095, 1.05, 0.042, 0.11, gold)
    // Metallic rear PCIe I/O mounting bracket + 8-pin PCIe power header on top edge
    box(g, -0.97, 0.02, 0.28, 0.06, 0.46, 0.26, silver)
    box(g, xCenter + len * 0.30, 0.225, 0.50, 0.16, 0.075, 0.10, darker)
  } else if (cat === 'cooler') {
    if (id === 'aio240') {
      // Pump and copper base, two flexible lines routed in front of the DIMMs.
      box(g,0,0,-.046,.36,.36,.045,'#c5804a')
      box(g,0,0,.007,.46,.44,.065,'#424950')
      disc(g,0,0,.105,.215,'#242b34',.16)
      rim(g,0,0,.189,.20,'#4ecccd')
      disc(g,0,0,.19,.171,'#151e27',.023)
      rim(g,0,0,.204,.117,'#77888f')
      for (const side of [-1,1]) {
        const end = 1.188
        const x = end + side*.043
        const y = side*.066
        hose(g, [[.172,y,.104],[.31,y,.15],[.44,y-.12,.38],
          [.75,y-.21,.55],[1.094,y-.114,.531],[x,.24,.383+side*.056],[x,.57,.247+side*.056]],.034,'#242932')
        disc(g,x,.55,.247+side*.056,.048,'#667480',.092).rotation.x = 0
        disc(g,.221,y,.122,.046,'#5d6976',.09).rotation.y = Math.PI/2
      }
      // Finned heat exchanger and two complete 120 mm fan frames.
      box(g,.55,.648,.094,1.42,.145,.606,'#222c38')
      instancedBoxes(g,.012,.02,.526,'#607080',Array.from({length:48},(_,i)=>({x:-.102+i*.026,y:.572,z:.094})),useInstancing)
      for(const z of [-.202,.39]) box(g,.55,.648,z,1.37,.052,.018,'#53606b')
      for(const x of [.178,.808]){
        const f = new T.Group()
        box(f,0,0,-.03,.602,.598,.07,'#191f28')
        fan(f,0,0,.012,.281,'#8699a5',useInstancing)
        f.rotation.x = Math.PI/2
        f.position.set(x,.493,.094)
        g.add(f)
      }
    } else if (id === 'ak620') {
      // DeepCool AK620 dual-tower, dual-fan air cooler:
      // Tower 1 (rear): x in [-0.32, -0.14] | Inter-tower gap: x in [-0.14, +0.08] (0.22 wide)
      // Tower 2 (front): x in [+0.08, +0.26] | Center fan: x in [-0.105, +0.041] | Front fan: x in [+0.270, +0.416] (DIMM A1 at +0.544)
      box(g, -0.03, 0, -0.052, 0.34, 0.34, 0.04, '#b87344')
      // Horizontal copper heatpipe bridges connecting coldplate to both tower stacks + 6 vertical copper risers along Z
      const pipeBridges = [-0.12, 0, 0.12].map((py) => ({ x: -0.03, y: py, z: -0.02 }))
      instancedBoxes(g, 0.42, 0.024, 0.024, '#c88452', pipeBridges, useInstancing)
      const pipeRisers: Array<{ x: number; y: number; z: number }> = []
      for (const py of [-0.12, 0, 0.12]) {
        pipeRisers.push({ x: -0.23, y: py, z: 0.21 })
        pipeRisers.push({ x: 0.17, y: py, z: 0.21 })
      }
      instancedDiscs(g, 0.016, 0.46, '#c88452', pipeRisers, useInstancing)
      // Both fin stacks share a single draw call.
      const fins: Array<{ x: number; y: number; z: number }> = []
      for (const tx of [-0.23, 0.17]) {
        for (let i = 0; i < 24; i++) {
          fins.push({ x: tx, y: 0, z: 0.045 + i * 0.017 })
        }
      }
      instancedBoxes(g, 0.18, 0.56, 0.008, '#909ba5', fins, useInstancing)
      // Matte matrix top covers on each tower
      instancedBoxes(
        g,
        0.19,
        0.57,
        0.036,
        darker,
        [
          { x: -0.23, y: 0, z: 0.47 },
          { x: 0.17, y: 0, z: 0.47 },
        ],
        useInstancing
      )
      const caps = [-.23,.17].flatMap(x => [-.197,-.122,-.046,.046,.122,.197].map(y=>({x,y,z:.491})))
      instancedDiscs(g,.021,.014,'#73808a',caps,useInstancing)
      for(const x of [-.23,.17]) {
        box(g,x-.067,0,.49,.012,.46,.005,'#4ab7ad')
        box(g,x+.067,0,.49,.012,.46,.005,'#3e4951')
      }
      // Dual 120mm airflow fans aligned along X axis (front-to-rear): center fan cleanly in gap + front fan flush on +X face
      framedTowerFan(g, -0.06, 0, 0.255, 0.465, 0.085, '#8399a2', useInstancing)
      framedTowerFan(g, 0.315, 0, 0.255, 0.465, 0.085, '#8399a2', useInstancing)
    } else {
      // Hyper 212 single-tower air cooler with copper coldplate, 4 heatpipes & +X side intake fan
      box(g, -0.04, 0, -0.052, 0.32, 0.32, 0.04, '#b87344')
      const pipes = [-0.14, -0.05, 0.05, 0.14].map((py) => ({ x: -0.04, y: py, z: 0.21 }))
      instancedDiscs(g, 0.016, 0.52, '#c88452', pipes, useInstancing)
      const fins = Array.from({ length: 21 }, (_, i) => ({ x: -0.04, y: 0, z: 0.04 + i * 0.019 }))
      instancedBoxes(g, 0.24, 0.54, 0.008, edge, fins, useInstancing)
      box(g, -0.04, 0, 0.45, 0.25, 0.55, 0.03, dark)
      // Single side-mounted 120mm intake fan on +X face (zero overlap with tower or RAM)
      framedTowerFan(g, 0.135, 0, 0.24, 0.465, 0.085, '#8399a2', useInstancing)
    }
  } else if (cat === 'ssd') {
    const isSn850 = id === 'sn850'
    const isS990 = id === 's990'
    box(g, 0, 0, 0, 0.80, 0.25, 0.05, isSn850 ? darker : pcb)
    // M.2 M-key gold edge contacts on left insertion edge
    box(g, -0.395, 0, 0.01, 0.045, 0.21, 0.036, gold)
    box(g, -0.04, 0, 0.038, 0.54, 0.20, 0.034, isS990 ? silver : dark)
    box(g, -0.10, 0, 0.062, 0.26, 0.14, 0.015, isSn850 ? '#ff8b4c' : isS990 ? '#55c6e8' : '#b3c2cb')
    instancedBoxes(g,.038,.009,.006,'#f6cf79',Array.from({length:11},(_,i)=>({x:-.396,y:-.089+i*.017,z:.03})),useInstancing)
    instancedBoxes(g,.046,.096,.008,'#121a21',[-.02,.046,.112,.178].map(x=>({x,y:0,z:.063})),useInstancing)
    // Align M.2 standoff screw cleanly with motherboard standoff pad (x = +0.38)
    disc(g, 0.38, 0, 0.036, 0.026, gold)
  } else {
    // ATX PSU: extended flush to case rear flange (local x in [-0.80, +0.62] -> world x in [-1.52, -0.10])
    const is750 = id === 'rm750'
    const is1000 = id === 'vx1000'
    const body = is1000 ? '#2b3847' : dark
    const badge = is1000 ? gold : is750 ? '#ffd166' : '#8296ab'
    box(g, -0.09, 0, 0, 1.42, 0.63, 0.86, body)
    // Clean industrial side label plate on +Z face (glass side — no unrealistic side-mounted fan)
    box(g, -0.09, 0.0, 0.438, 1.34, 0.56, 0.018, is750 ? '#2c3d4f' : '#2a3a4a')
    box(g, -0.09, 0.15, 0.452, 1.18, 0.065, 0.014, badge)
    box(g, -0.09, -0.04, 0.452, 0.72, 0.16, 0.012, darker)
    const sideSlots = Array.from({ length: 4 }, (_, i) => ({
      x: 0.34 + i * 0.055,
      y: -0.04,
      z: 0.452,
    }))
    instancedBoxes(g, 0.022, 0.26, 0.012, darker, sideSlots, useInstancing)
    instancedBoxes(g,.014,.25,.008,'#131a20',Array.from({length: 14},(_,i)=>({x:-.51+i*.033,y:-.04,z:.464})),useInstancing)
    instancedDiscs(g,.021,.014,'#7e8a8e',[-.7,.52].flatMap(x=>[-.21,.22].map(y=>({x,y,z:.451}))),useInstancing)
    // Bottom intake fan (-Y, facing case floor filter)
    const bFan = new T.Group()
    fan(bFan, 0, 0, 0, 0.24, badge, useInstancing)
    bFan.rotation.x = Math.PI / 2
    bFan.position.set(-0.14, -0.32, 0)
    g.add(bFan)
    if (is750 || is1000) {
      const modPorts = [
        { x: 0.626, y: 0.14, z: -0.18 },
        { x: 0.626, y: 0.14, z: 0.02 },
        { x: 0.626, y: 0.14, z: 0.22 },
        { x: 0.626, y: -0.10, z: -0.14 },
        { x: 0.626, y: -0.10, z: 0.10 },
      ]
      instancedBoxes(g, 0.018, 0.11, 0.13, '#10161e', modPorts, useInstancing)
    } else {
      const harness = buildFixedPsuHarness()
      harness.position.set(0.624, 0, -0.12)
      g.add(harness)
    }
    // Physically credible ATX rear panel on -X face (vent grille, IEC C14 inlet, I/O rocker switch, 4 mounting holes)
    addPsuRearPanel(g, -0.802, useInstancing, false)
  }

  return g
}

export function createThermalPasteModel(useInstancing = true): T.Group {
  const pasteGroup = new T.Group()
  pasteGroup.position.set(mount.cpu[0], mount.cpu[1], mount.cpu[2] + 0.092)
  instancedBoxes(
    pasteGroup,
    0.24,
    0.04,
    0.014,
    pasteSilver,
    [
      { x: 0, y: 0, z: 0, rz: Math.PI / 4 },
      { x: 0, y: 0, z: 0, rz: -Math.PI / 4 },
    ],
    useInstancing
  )
  disc(pasteGroup, 0, 0, 0.005, 0.045, pasteSilver, 0.018)
  return pasteGroup
}

export function machine(build: Build, thermalPaste = false, useInstancing = true): T.Group {
  const g = new T.Group()
  for (const s of slots) {
    if (!build[s]) continue
    const m = model(s, build[s], useInstancing)
    m.position.set(...mount[s])
    g.add(m)
  }

  if (build.cpu && thermalPaste && !build.cooler) {
    g.add(createThermalPasteModel(useInstancing))
  }

  return g
}

export function disposeModel(root: T.Object3D) {
  root.traverse((o) => {
    if (o instanceof T.Mesh) {
      if (o.geometry && !o.geometry.userData?.shared) {
        o.geometry.dispose()
      }
      if (o.material instanceof T.Material && o.material.userData?.disposable) {
        o.material.dispose()
      }
    }
  })
}

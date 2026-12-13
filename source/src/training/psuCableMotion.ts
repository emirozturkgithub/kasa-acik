import * as T from 'three'
import {
  CASE_PLUGS, PSU_HARNESS_SPLIT, PSU_PLUGS, getCableDef, getHeaderDef, isCaseCable,
  type DragLeadId, type HeaderDef, type HeaderId,
} from './trainingData'

type Viewport = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>

export const DRAG_PLUGS = { ...PSU_PLUGS, ...CASE_PLUGS }

export function plugSeat(id: DragLeadId) {
  const { rotation, size } = DRAG_PLUGS[id]
  const header = getHeaderDef(getCableDef(id).targetHeaderId)
  const quaternion = new T.Quaternion().setFromEuler(new T.Euler(...rotation))
  const outward = new T.Vector3(0, 0, 1).applyQuaternion(quaternion)
  const position = new T.Vector3(...header.pos)
  // Board coordinates are at the middle of the socket housing, the others at its opening.
  const opening = isCaseCable(id) ? caseSocketFace(id) : header.requiresPart === 'board' ? 0.0275 : 0
  position.addScaledVector(outward, size[2] / 2 + opening)
  return { position, quaternion, outward }
}

export function headerAnchor(header: HeaderDef, out: T.Vector3) {
  out.set(...header.pos)
  if (header.requiresPart === 'board') out.z += 0.04
  return out
}

export function caseSocketFace(id: keyof typeof CASE_PLUGS) {
  return CASE_PLUGS[id].shroud ? 0.039 : 0.026
}

// Compare all installed sockets first. A nearby incompatible socket must take
// precedence over a more distant correct one, even when their hit areas overlap.
export function pickHeader(
  camera: T.Camera, headers: HeaderDef[], rect: Viewport,
  clientX: number, clientY: number, radius: number,
): HeaderId | null {
  const x = clientX - rect.left
  const y = clientY - rect.top
  if (!rect.width || !rect.height || x < 0 || y < 0 || x > rect.width || y > rect.height) return null
  let best: HeaderId | null = null
  const point = new T.Vector3()
  for (const h of headers) {
    headerAnchor(h, point).project(camera)
    if (Math.abs(point.z) > 1 || Math.abs(point.x) > 1 || Math.abs(point.y) > 1) continue
    const d = Math.hypot(x - (point.x + 1) * rect.width / 2, y - (1 - point.y) * rect.height / 2)
    if (d < radius) {
      radius = d
      best = h.id
    }
  }
  return best
}

export interface LeadDrag {
  id: DragLeadId
  pointerId: number
  startX: number
  startY: number
  x: number
  y: number
  moved: boolean
  header: HeaderId | null
  offsetX?: number
  offsetY?: number
  reversed?: boolean
}

export function moveLead(
  drag: LeadDrag, x: number, y: number, hit: HeaderId | null,
) {
  drag.moved ||= Math.hypot(x - drag.startX, y - drag.startY) >= 4
  drag.x = x
  drag.y = y
  drag.header = drag.moved ? hit : null
}

export function isSnapped(drag: LeadDrag) {
  return !drag.reversed && drag.header === getCableDef(drag.id).targetHeaderId
}

// Keep the cursor on a camera-parallel plane through the hanging plug until it
// enters its socket. This also works after the player has orbited or zoomed.
export function aimLead(
  drag: LeadDrag, camera: T.Camera, rect: Viewport, out: T.Vector3,
  cachedSeat?: ReturnType<typeof plugSeat>,
) {
  if (!rect.width || !rect.height) return out
  if (isSnapped(drag)) {
    const seat = cachedSeat ?? plugSeat(drag.id)
    return out.copy(seat.position).addScaledVector(seat.outward, 0.025)
  }
  const depth = out.set(...DRAG_PLUGS[drag.id].home).project(camera).z
  return out.set(
    2 * (drag.x - (drag.offsetX ?? 0) - rect.left) / rect.width - 1,
    1 - 2 * (drag.y - (drag.offsetY ?? 0) - rect.top) / rect.height,
    depth,
  ).unproject(camera)
}

// A flexible sleeve. Reuse one indexed tube and update only its vertex data
// while moving. Its first two spans stay inside the opening below the shroud.
export function makeLooseSleeve(id: DragLeadId) {
  const { home: rest, size } = DRAG_PLUGS[id]
  const home = new T.Vector3(...rest)
  const lane = home.x * 0.15
  const front = isCaseCable(id) ? CASE_PLUGS[id] : null
  const points = front ? [
    new T.Vector3(...front.source),
    new T.Vector3(front.source[0], 1.30, front.source[2]),
    new T.Vector3(...front.exit),
    new T.Vector3(), new T.Vector3(), home.clone(),
  ] : [
    new T.Vector3(...PSU_HARNESS_SPLIT),
    new T.Vector3(0.24 + lane * 0.45, -1.08, 0.15),
    new T.Vector3(0.24 + lane, -1.01, 0.57),
    new T.Vector3(), new T.Vector3(), home.clone(),
  ]
  const curve = new T.CatmullRomCurve3(points)
  const last = points[5]
  const radius = front?.radius ?? (id === 'atx_24' ? 0.03 : 0.019)
  const segments = 36
  const sides = 8
  const geometry = new T.TubeGeometry(curve, segments, radius, sides)
  const vertices = geometry.getAttribute('position') as T.BufferAttribute
  const normals = geometry.getAttribute('normal') as T.BufferAttribute
  vertices.setUsage(T.DynamicDrawUsage)
  normals.setUsage(T.DynamicDrawUsage)
  const center = new T.Vector3()
  const tangent = new T.Vector3()
  const normal = new T.Vector3()
  const binormal = new T.Vector3()
  const ring = Array.from({ length: sides + 1 }, (_, i) => {
    const angle = (-i * 2 * Math.PI) / sides
    return [Math.cos(angle), Math.sin(angle)]
  })

  function bend(position: T.Vector3, quaternion: T.Quaternion) {
    last.set(0, 0, size[2] / 2).applyQuaternion(quaternion).add(position)
    points[4].set(0, 0, front ? 0.085 : 0.15).applyQuaternion(quaternion).add(last)
    const mid = points[3].lerpVectors(points[2], points[4], 0.55)
    mid.z = Math.max(mid.z, front ? 0.72 : 0.78)
    mid.y += (front ? -0.20 : 0.13) - Math.min(0.42, points[2].distanceTo(last) * 0.16)
    normal.set(front ? 1 : 0, front ? 0 : 1, 0)
    for (let i = 0; i <= segments; i++) {
      curve.getPoint(i / segments, center)
      curve.getTangent(i / segments, tangent)
      if (Math.abs(tangent.dot(normal)) > 0.999) {
        normal.set(0, 0, 1)
        if (Math.abs(tangent.z) > 0.999) normal.set(1, 0, 0)
      }
      binormal.crossVectors(tangent, normal).normalize()
      normal.crossVectors(binormal, tangent).normalize()
      for (let j = 0; j <= sides; j++) {
        const [cos, sin] = ring[j]
        const nx = cos * normal.x + sin * binormal.x
        const ny = cos * normal.y + sin * binormal.y
        const nz = cos * normal.z + sin * binormal.z
        const k = i * (sides + 1) + j
        vertices.setXYZ(k, center.x + radius * nx, center.y + radius * ny, center.z + radius * nz)
        normals.setXYZ(k, nx, ny, nz)
      }
    }
    vertices.needsUpdate = normals.needsUpdate = true
  }
  return { geometry, bend }
}

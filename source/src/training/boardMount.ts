import { SCREWS, getPartDef } from './trainingData'

export interface MotherboardPose {
  x: number
  y: number
  angle: number
}

export const BOARD_MOUNT = getPartDef('board').mountPos
export const BOARD_SCREWS = SCREWS.filter(screw => screw.part === 'board')
export const BOARD_IO = { x: -1.51, y: 0.68, z: -0.30, height: 0.62, depth: 0.24 }
// Keep the loose board clear of the open-side rim until it snaps into place.
export const BOARD_HOLD_Z = 0.68
export const BOARD_TARGET: MotherboardPose = { x: BOARD_MOUNT[0], y: BOARD_MOUNT[1], angle: 0 }

export function motherboardAlignment({ x, y, angle }: MotherboardPose) {
  if (![x, y, angle].every(Number.isFinite)) return { holes: false, rearIo: false, ready: false }
  const cosine = Math.cos(angle)
  const sine = Math.sin(angle)
  const distance = (targetX: number, targetY: number) => {
    const dx = targetX - BOARD_TARGET.x
    const dy = targetY - BOARD_TARGET.y
    return Math.hypot(x + dx * cosine - dy * sine - targetX, y + dx * sine + dy * cosine - targetY)
  }
  const holes = BOARD_SCREWS.every(screw => distance(screw.pos[0], screw.pos[1]) <= 0.25)
  const rearIo = distance(BOARD_IO.x, BOARD_IO.y) <= 0.24 && Math.abs(Math.atan2(sine, cosine)) <= Math.PI / 18
  return { holes, rearIo, ready: holes && rearIo }
}

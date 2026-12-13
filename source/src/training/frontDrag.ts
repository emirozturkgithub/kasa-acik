import type { HeaderId } from './trainingData'

export type Point = { x: number; y: number }
type DropArea = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>

export function frontDragOffset(start: Point, cursor: Point): Point {
  return { x: cursor.x - start.x, y: cursor.y - start.y }
}

export function nearestFrontPair(areas: { header: HeaderId; rect: DropArea }[], x: number, y: number) {
  let best: HeaderId | null = null
  let distance = Infinity
  for (const { header, rect } of areas) {
    const dx = x - rect.left - rect.width / 2
    const dy = y - rect.top - rect.height / 2
    // Give the small pin pairs a little extra tolerance in screen space.
    if (Math.abs(dx) > rect.width / 2 + 5 || Math.abs(dy) > rect.height / 2 + 5) continue
    const d = dx * dx + dy * dy
    if (Math.abs(d - distance) < 0.01) best = null
    else if (d < distance) {
      best = header
      distance = d
    }
  }
  return best
}

import { useEffect, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as T from 'three'

export interface AnimatedNodes {
  fans: T.Object3D[]
  rgbMaterials: T.MeshStandardMaterial[]
}

export function collectAnimatedNodes(root: T.Object3D): AnimatedNodes {
  const fans: T.Object3D[] = []
  const rgbSet = new Set<T.MeshStandardMaterial>()
  root.traverse((o) => {
    if (o.userData.isFan) {
      fans.push(o)
    }
    if (o instanceof T.Mesh && o.userData.isRgb && o.material instanceof T.MeshStandardMaterial) {
      rgbSet.add(o.material)
    }
  })
  return { fans, rgbMaterials: Array.from(rgbSet) }
}

export function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() =>
    typeof document === 'undefined' ? true : document.visibilityState !== 'hidden'
  )

  useEffect(() => {
    if (typeof document === 'undefined') return
    const onVis = () => setVisible(document.visibilityState !== 'hidden')
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  return visible
}

export function isPerfOverlayEnabled(): boolean {
  if (typeof window === 'undefined') return false
  return new URLSearchParams(window.location.search).get('perf') === '1'
}

export interface PerfSnapshot {
  drawCalls: number
  triangles: number
  geometries: number
  textures: number
  programs: number
  rendersPerSec: number
  avgFrameMs: number
  p99FrameMs: number
  heapMb: number | null
}

/**
 * Lightweight optional WebGL telemetry probe active ONLY when `?perf=1` is present in the URL.
 * Zero overhead during normal gameplay.
 */
export function PerfProbe({ onSample }: { onSample: (snap: PerfSnapshot) => void }) {
  const { gl } = useThree()
  const frameCountRef = useRef(0)
  const frameDeltasRef = useRef<number[]>([])
  const lastFrameTimeRef = useRef(0)

  useFrame(() => {
    const now = performance.now()
    frameCountRef.current += 1
    if (lastFrameTimeRef.current > 0) {
      const dt = now - lastFrameTimeRef.current
      if (dt > 0 && dt < 250) {
        frameDeltasRef.current.push(dt)
      }
    }
    lastFrameTimeRef.current = now
  })

  useEffect(() => {
    const timer = window.setInterval(() => {
      const deltas = frameDeltasRef.current
      let avgFrameMs = 0
      let p99FrameMs = 0
      if (deltas.length > 0) {
        const sorted = [...deltas].sort((a, b) => a - b)
        avgFrameMs = sorted.reduce((a, b) => a + b, 0) / sorted.length
        p99FrameMs = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))]
      }
      const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory
      const snap: PerfSnapshot = {
        drawCalls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
        geometries: gl.info.memory.geometries,
        textures: gl.info.memory.textures,
        programs: gl.info.programs?.length ?? 0,
        rendersPerSec: frameCountRef.current,
        avgFrameMs: Math.round(avgFrameMs * 10) / 10,
        p99FrameMs: Math.round(p99FrameMs * 10) / 10,
        heapMb: mem ? Math.round((mem.usedJSHeapSize / (1024 * 1024)) * 10) / 10 : null,
      }
      frameCountRef.current = 0
      frameDeltasRef.current = []
      lastFrameTimeRef.current = 0
      onSample(snap)
    }, 1000)

    return () => window.clearInterval(timer)
  }, [gl, onSample])

  return null
}

export function PerfBadge({ snap }: { snap: PerfSnapshot | null }) {
  if (!snap) return null
  const fps = snap.avgFrameMs > 0 ? Math.round(1000 / snap.avgFrameMs) : 0
  const low1 = snap.p99FrameMs > 0 ? Math.round(1000 / snap.p99FrameMs) : 0
  return (
    <div className="perf-hud" data-testid="perf-hud">
      <span>Renders/s: <b>{snap.rendersPerSec}</b></span>
      <span>Calls: <b>{snap.drawCalls}</b></span>
      <span>Geos: <b>{snap.geometries}</b></span>
      <span>Tris: <b>{snap.triangles}</b></span>
      {snap.rendersPerSec > 2 && (
        <span>FPS: <b>{fps}</b> (1%: {low1})</span>
      )}
      {snap.heapMb !== null && <span>Heap: <b>{snap.heapMb} MB</b></span>}
    </div>
  )
}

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
  glFramesPerSec: number
  avgFrameMs: number
  p50FrameMs: number
  p95FrameMs: number
  p99FrameMs: number
  heapMb: number | null
}

export interface PerfChannel {
  publish: (snap: PerfSnapshot) => void
  subscribe: (listener: (snap: PerfSnapshot) => void) => () => void
  getLatest: () => PerfSnapshot | null
}

/**
 * Isolated per-scene telemetry channel so `?perf=1` updates never trigger React
 * reconciliation on the parent `<Canvas>` container or invalidate WebGL frames.
 */
export function createPerfChannel(): PerfChannel {
  let latest: PerfSnapshot | null = null
  const listeners = new Set<(snap: PerfSnapshot) => void>()
  return {
    publish(snap) {
      latest = snap
      for (const fn of listeners) {
        fn(snap)
      }
    },
    subscribe(listener) {
      listeners.add(listener)
      if (latest) listener(latest)
      return () => {
        listeners.delete(listener)
      }
    },
    getLatest() {
      return latest
    },
  }
}

// Optional `?perf=1`-only React commit tracker (zero overhead in normal gameplay)
const perfCommitTotals: Record<string, number> = {}
const perfCommitListeners = new Set<() => void>()

export function usePerfCommitCounter(label: string) {
  const enabledRef = useRef<boolean | null>(null)
  if (enabledRef.current === null) {
    enabledRef.current = isPerfOverlayEnabled()
  }
  useEffect(() => {
    if (!enabledRef.current) return
    perfCommitTotals[label] = (perfCommitTotals[label] ?? 0) + 1
    if (typeof document !== 'undefined') {
      document.documentElement.dataset[`perfCommits_${label}`] = String(perfCommitTotals[label])
    }
    for (const fn of perfCommitListeners) fn()
  })
}

export function getPerfCommitSummary(): string {
  const entries = Object.entries(perfCommitTotals)
  if (entries.length === 0) return ''
  return entries.map(([k, v]) => `${k}:${v}`).join(' ')
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * p))
  return Math.round(sorted[idx] * 10) / 10
}

/**
 * Lightweight optional WebGL telemetry probe active ONLY when `?perf=1` is present in the URL.
 * Publishes snapshots to an isolated PerfChannel without touching scene React state or calling invalidate().
 */
export function PerfProbe({ channel }: { channel: PerfChannel }) {
  const { gl } = useThree()
  const frameCountRef = useRef(0)
  const frameDeltasRef = useRef<number[]>([])
  const lastFrameTimeRef = useRef(0)
  const lastGlFrameRef = useRef(gl.info.render.frame)

  useFrame(() => {
    const now = performance.now()
    frameCountRef.current += 1
    if (lastFrameTimeRef.current > 0) {
      const dt = now - lastFrameTimeRef.current
      // Filter out demand-rendering idle gaps (>= 100ms) so idle pauses are not miscounted as slow continuous frames
      if (dt > 0 && dt < 100) {
        frameDeltasRef.current.push(dt)
      }
    }
    lastFrameTimeRef.current = now
  })

  useEffect(() => {
    lastGlFrameRef.current = gl.info.render.frame
    const timer = window.setInterval(() => {
      const glNow = gl.info.render.frame
      const glFramesPerSec = Math.max(0, glNow - lastGlFrameRef.current)
      lastGlFrameRef.current = glNow

      const rendersPerSec = frameCountRef.current
      const deltas = frameDeltasRef.current
      let avgFrameMs = 0
      let p50FrameMs = 0
      let p95FrameMs = 0
      let p99FrameMs = 0
      // Only compute continuous FPS & frame-interval percentiles when actively rendering (>= 10 frames/s)
      if (rendersPerSec >= 10 && deltas.length >= 5) {
        const sorted = [...deltas].sort((a, b) => a - b)
        avgFrameMs = Math.round((sorted.reduce((a, b) => a + b, 0) / sorted.length) * 10) / 10
        p50FrameMs = percentile(sorted, 0.5)
        p95FrameMs = percentile(sorted, 0.95)
        p99FrameMs = percentile(sorted, 0.99)
      }
      const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory
      const snap: PerfSnapshot = {
        drawCalls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
        geometries: gl.info.memory.geometries,
        textures: gl.info.memory.textures,
        programs: gl.info.programs?.length ?? 0,
        rendersPerSec,
        glFramesPerSec,
        avgFrameMs,
        p50FrameMs,
        p95FrameMs,
        p99FrameMs,
        heapMb: mem ? Math.round((mem.usedJSHeapSize / (1024 * 1024)) * 10) / 10 : null,
      }
      frameCountRef.current = 0
      frameDeltasRef.current = []
      lastFrameTimeRef.current = 0
      channel.publish(snap)
    }, 1000)

    return () => window.clearInterval(timer)
  }, [gl, channel])

  return null
}

/**
 * Isolated DOM-driven telemetry HUD for `?perf=1`.
 * Updates text nodes directly via refs so telemetry ticks trigger zero React commits and zero WebGL renders.
 */
export function PerfBadge({ channel }: { channel: PerfChannel }) {
  const rootRef = useRef<HTMLDivElement>(null)
  const rendersRef = useRef<HTMLElement>(null)
  const glFramesRef = useRef<HTMLElement>(null)
  const callsRef = useRef<HTMLElement>(null)
  const geosRef = useRef<HTMLElement>(null)
  const texRef = useRef<HTMLElement>(null)
  const trisRef = useRef<HTMLElement>(null)
  const fpsWrapRef = useRef<HTMLSpanElement>(null)
  const fpsRef = useRef<HTMLElement>(null)
  const low1Ref = useRef<HTMLElement>(null)
  const pctRef = useRef<HTMLElement>(null)
  const heapWrapRef = useRef<HTMLSpanElement>(null)
  const heapRef = useRef<HTMLElement>(null)
  const commitsWrapRef = useRef<HTMLSpanElement>(null)
  const commitsRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const updateCommits = () => {
      const summary = getPerfCommitSummary()
      if (commitsWrapRef.current && commitsRef.current) {
        commitsWrapRef.current.style.display = summary ? '' : 'none'
        commitsRef.current.textContent = summary
      }
    }
    updateCommits()
    perfCommitListeners.add(updateCommits)

    const unsub = channel.subscribe((snap) => {
      if (rootRef.current) rootRef.current.style.display = ''
      if (rendersRef.current) rendersRef.current.textContent = String(snap.rendersPerSec)
      if (glFramesRef.current) glFramesRef.current.textContent = String(snap.glFramesPerSec)
      if (callsRef.current) callsRef.current.textContent = String(snap.drawCalls)
      if (geosRef.current) geosRef.current.textContent = String(snap.geometries)
      if (texRef.current) texRef.current.textContent = String(snap.textures)
      if (trisRef.current) trisRef.current.textContent = String(snap.triangles)

      const active = snap.rendersPerSec >= 10 && snap.avgFrameMs > 0
      if (fpsWrapRef.current) fpsWrapRef.current.style.display = active ? '' : 'none'
      if (active) {
        const fps = Math.round(1000 / snap.avgFrameMs)
        const low1 = snap.p99FrameMs > 0 ? Math.round(1000 / snap.p99FrameMs) : 0
        if (fpsRef.current) fpsRef.current.textContent = String(fps)
        if (low1Ref.current) low1Ref.current.textContent = String(low1)
        if (pctRef.current) {
          pctRef.current.textContent = `${snap.p50FrameMs}/${snap.p95FrameMs}/${snap.p99FrameMs}ms`
        }
      }

      if (heapWrapRef.current && heapRef.current) {
        const hasHeap = snap.heapMb !== null
        heapWrapRef.current.style.display = hasHeap ? '' : 'none'
        if (hasHeap) heapRef.current.textContent = `${snap.heapMb} MB`
      }
      updateCommits()
    })

    return () => {
      unsub()
      perfCommitListeners.delete(updateCommits)
    }
  }, [channel])

  return (
    <div ref={rootRef} className="perf-hud" data-testid="perf-hud" style={{ display: 'none' }}>
      <span>Renders/s: <b ref={rendersRef}>0</b> (GL: <b ref={glFramesRef}>0</b>)</span>
      <span>Calls: <b ref={callsRef}>0</b></span>
      <span>Geos: <b ref={geosRef}>0</b></span>
      <span>Tex: <b ref={texRef}>0</b></span>
      <span>Tris: <b ref={trisRef}>0</b></span>
      <span ref={fpsWrapRef} style={{ display: 'none' }}>
        FPS: <b ref={fpsRef}>0</b> (1%: <b ref={low1Ref}>0</b> · p50/95/99: <b ref={pctRef}>0</b>)
      </span>
      <span ref={heapWrapRef} style={{ display: 'none' }}>Heap: <b ref={heapRef}>0 MB</b></span>
      <span ref={commitsWrapRef} style={{ display: 'none' }}>Commits: <b ref={commitsRef} /></span>
    </div>
  )
}

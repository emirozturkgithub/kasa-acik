import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { SVGRenderer } from 'three/examples/jsm/renderers/SVGRenderer.js'
import { type PartCategory, type Slot } from './catalog'
import { disposeModel, machine, model } from './models'

// Cache serialized SVG data URLs so every Illustration renders as a single <img> DOM node
// instead of injecting 200+ inline <path> elements per hardware card (~85-90% DOM reduction).
const cache = new Map<string, string>()

interface QueueJob {
  key: string
  slot?: PartCategory
  partId?: string
  apply: (dataUrl: string) => void
}

const pendingQueue: QueueJob[] = []
let drainRaf = 0

function categoryToSlot(category: PartCategory): Slot {
  return category === 'ram' ? 'ramA2' : (category as Slot)
}

function renderIllustrationDataUrl(key: string, slot?: PartCategory, partId?: string): string {
  const existing = cache.get(key)
  if (existing) return existing

  const renderer = new SVGRenderer()
  renderer.setSize(310, 240)
  renderer.setPrecision(2)

  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-2, 2, 1.55, -1.55, 0.01, 100)

  const g = slot
    ? model(categoryToSlot(slot), partId ?? '', false)
    : machine(
        {
          case: 'h5',
          board: 'b650',
          cpu: 'r7800',
          ramA2: 'd5_16',
          ramB2: 'd5_16',
          gpu: 'rtx4060',
          cooler: 'ak620',
          ssd: 'sn850',
          psu: 'rm750',
        },
        true,
        false
      )

  // Compute accurate bounds including InstancedMesh sub-meshes (heatsink/radiator fins)
  g.traverse((o) => {
    if (o instanceof T.InstancedMesh) {
      o.computeBoundingBox()
    }
  })

  const bounds = new T.Box3().setFromObject(g)
  const center = bounds.getCenter(new T.Vector3())
  g.position.sub(center)
  scene.add(g)

  camera.position.set(4, 2.5, 6.9)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()

  const corners: T.Vector3[] = []
  const instMat = new T.Matrix4()
  const worldMat = new T.Matrix4()
  const cornerVec = new T.Vector3()

  g.updateMatrixWorld(true)
  g.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    o.geometry.computeBoundingBox()
    const b = o.geometry.boundingBox
    if (!b) return

    if (o instanceof T.InstancedMesh) {
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, instMat)
        worldMat.multiplyMatrices(o.matrixWorld, instMat)
        for (const x of [b.min.x, b.max.x]) {
          for (const y of [b.min.y, b.max.y]) {
            for (const z of [b.min.z, b.max.z]) {
              corners.push(
                cornerVec
                  .set(x, y, z)
                  .applyMatrix4(worldMat)
                  .applyMatrix4(camera.matrixWorldInverse)
                  .clone()
              )
            }
          }
        }
      }
    } else {
      for (const x of [b.min.x, b.max.x]) {
        for (const y of [b.min.y, b.max.y]) {
          for (const z of [b.min.z, b.max.z]) {
            corners.push(
              cornerVec
                .set(x, y, z)
                .applyMatrix4(o.matrixWorld)
                .applyMatrix4(camera.matrixWorldInverse)
                .clone()
            )
          }
        }
      }
    }
  })

  const frame = new T.Box3().setFromPoints(corners)
  const size = frame.getSize(new T.Vector3())
  const mid = frame.getCenter(new T.Vector3())
  const h = Math.max(size.y, (size.x * 240) / 310, 0.25) * 0.58
  camera.left = mid.x - (h * 310) / 240
  camera.right = mid.x + (h * 310) / 240
  camera.top = mid.y + h
  camera.bottom = mid.y - h
  camera.updateProjectionMatrix()

  scene.add(new T.AmbientLight(0xe1f2ff, 1.45))
  const light = new T.DirectionalLight(0xffffff, 1.65)
  light.position.set(3, 5, 4)
  scene.add(light)

  renderer.render(scene, camera)
  const svg = renderer.domElement
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  svg.setAttribute('width', '310')
  svg.setAttribute('height', '240')
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet')
  svg.style.backgroundColor = 'transparent'
  svg.style.overflow = 'hidden'

  const xml =
    typeof XMLSerializer !== 'undefined'
      ? new XMLSerializer().serializeToString(svg)
      : svg.outerHTML
  const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`
  cache.set(key, dataUrl)
  disposeModel(g)
  return dataUrl
}

function drainQueue() {
  drainRaf = 0
  // Render at most 2 uncached thumbnails per animation frame to avoid main-thread stalls
  let processed = 0
  while (pendingQueue.length > 0 && processed < 2) {
    const job = pendingQueue.shift()!
    const wasCached = cache.has(job.key)
    const dataUrl = renderIllustrationDataUrl(job.key, job.slot, job.partId)
    job.apply(dataUrl)
    if (!wasCached) processed++
  }
  if (pendingQueue.length > 0) {
    drainRaf = requestAnimationFrame(drainQueue)
  }
}

function enqueueRender(job: QueueJob): () => void {
  pendingQueue.push(job)
  if (!drainRaf) {
    drainRaf = requestAnimationFrame(drainQueue)
  }
  return () => {
    const idx = pendingQueue.indexOf(job)
    if (idx >= 0) pendingQueue.splice(idx, 1)
    if (pendingQueue.length === 0 && drainRaf) {
      cancelAnimationFrame(drainRaf)
      drainRaf = 0
    }
  }
}

export default function Illustration({ slot, partId }: { slot?: PartCategory; partId?: string }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const key = slot ? `${slot}:${partId ?? ''}` : 'hero-system'
  const [src, setSrc] = useState<string | null>(() => cache.get(key) ?? null)

  // Progressive visibility-gated path for uncached illustrations (zero continuous loops)
  useEffect(() => {
    const cached = cache.get(key)
    if (cached) {
      setSrc(cached)
      return
    }
    setSrc(null)

    const wrap = wrapRef.current
    if (!wrap) return

    let cancelled = false
    let cancelJob: (() => void) | null = null

    const schedule = () => {
      if (cancelled || cancelJob) return
      cancelJob = enqueueRender({
        key,
        slot,
        partId,
        apply: (dataUrl) => {
          if (!cancelled) setSrc(dataUrl)
        },
      })
    }

    if (typeof IntersectionObserver !== 'undefined') {
      const io = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            io.disconnect()
            schedule()
          }
        },
        { rootMargin: '160px' }
      )
      io.observe(wrap)
      return () => {
        cancelled = true
        io.disconnect()
        cancelJob?.()
      }
    }

    schedule()
    return () => {
      cancelled = true
      cancelJob?.()
    }
  }, [key, slot, partId])

  return (
    <div ref={wrapRef} className="illustration" aria-hidden="true">
      {src ? <img className="illustration-img" src={src} data-ready="1" alt="" decoding="async" draggable={false} /> : null}
    </div>
  )
}

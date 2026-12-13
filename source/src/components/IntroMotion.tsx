import { useEffect, useRef } from 'react'
import type { GraphicsQuality } from '../storage'
import { createWorkshopMotion } from './introMotionScene'

export function IntroMotion({ imageUrl, quality }: { imageUrl: string; quality: GraphicsQuality }) {
  const photoRef = useRef<HTMLImageElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const photo = photoRef.current
    const canvas = canvasRef.current
    if (!photo || !canvas || quality === 'low') return

    const context = canvas.getContext('2d')
    if (!context) return

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const frameInterval = 1000 / (quality === 'high' ? 60 : 30)
    let scene: ReturnType<typeof createWorkshopMotion> | undefined
    let nextFrame = 0
    let previousFrame: number | undefined
    let elapsed = 0
    let scale = 1
    let offsetX = 0
    let offsetY = 0

    const resize = () => {
      const { width, height } = photo.getBoundingClientRect()
      if (!width || !height || !photo.naturalWidth) return
      const density = Math.min(window.devicePixelRatio || 1, quality === 'high' ? 1.5 : 1)
      canvas.width = Math.round(width * density)
      canvas.height = Math.round(height * density)

      // Match the photograph's cover crop and its responsive object-position.
      const [horizontal, vertical] = getComputedStyle(photo).objectPosition.split(' ')
      const position = (value: string) => parseFloat(value) / 100
      scale = Math.max(width / photo.naturalWidth, height / photo.naturalHeight) * density
      offsetX = (canvas.width - photo.naturalWidth * scale) * position(horizontal)
      offsetY = (canvas.height - photo.naturalHeight * scale) * position(vertical)
    }

    const frame = (now: number) => {
      nextFrame = requestAnimationFrame(frame)
      const delta = previousFrame === undefined ? frameInterval : now - previousFrame
      if (delta < frameInterval - 1) return
      previousFrame = now
      elapsed += Math.min(delta, 70) / 1000
      context.setTransform(1, 0, 0, 1, 0, 0)
      context.clearRect(0, 0, canvas.width, canvas.height)
      context.setTransform(scale, 0, 0, scale, offsetX, offsetY)
      scene?.(context, elapsed)
    }

    const syncPlayback = () => {
      cancelAnimationFrame(nextFrame)
      previousFrame = undefined
      if (reduceMotion.matches) {
        context.setTransform(1, 0, 0, 1, 0, 0)
        context.clearRect(0, 0, canvas.width, canvas.height)
      } else if (!document.hidden && photo.complete && photo.naturalWidth) {
        scene ??= createWorkshopMotion(photo, quality === 'high')
        resize()
        nextFrame = requestAnimationFrame(frame)
      }
    }

    const observer = new ResizeObserver(resize)
    observer.observe(photo)
    photo.addEventListener('load', syncPlayback)
    document.addEventListener('visibilitychange', syncPlayback)
    reduceMotion.addEventListener('change', syncPlayback)
    syncPlayback()

    return () => {
      cancelAnimationFrame(nextFrame)
      observer.disconnect()
      photo.removeEventListener('load', syncPlayback)
      document.removeEventListener('visibilitychange', syncPlayback)
      reduceMotion.removeEventListener('change', syncPlayback)
      context.setTransform(1, 0, 0, 1, 0, 0)
      context.clearRect(0, 0, canvas.width, canvas.height)
    }
  }, [imageUrl, quality])

  return (
    <div className="intro-scene" aria-hidden="true">
      <img ref={photoRef} className="intro-art" src={imageUrl} alt="" fetchPriority="high" />
      {quality !== 'low' && <canvas ref={canvasRef} className="intro-motion" />}
    </div>
  )
}

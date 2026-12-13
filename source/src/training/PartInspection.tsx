import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as T from 'three'
import { Modal } from '../components/Modal'
import { Icon } from '../components/Icons'
import { getPartDef } from './trainingData'
import { snapInspectionAngle, type InspectablePart } from './trainingEngine'
import { applyWorkshopFinish, buildPartMesh, disposeTrainingGroup } from './trainingModels'

function CpuPrint() {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 192
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#424b54'
    ctx.textAlign = 'center'
    ctx.font = 'bold 82px Arial'
    ctx.fillText('RYZEN', 256, 99)
    ctx.font = '34px monospace'
    ctx.fillText('AMD Ryzen 5 5600', 256, 158)
    const print = new T.CanvasTexture(canvas)
    print.colorSpace = T.SRGBColorSpace
    return print
  }, [])
  useEffect(() => () => texture.dispose(), [texture])

  return (
    <mesh position={[0, 0, 0.073]}>
      <planeGeometry args={[0.32, 0.12]} />
      <meshBasicMaterial transparent map={texture} opacity={0.78} />
    </mesh>
  )
}

function HeldModel({ part, angle, dragging, workshop }: {
  part: InspectablePart
  angle: number
  dragging: boolean
  workshop: boolean
}) {
  const { size, invalidate } = useThree()
  const pivot = useRef<T.Group>(null)
  const current = useRef(angle)
  const cpu = part === 'cpu'
  const model = useMemo(() => {
    const obj = buildPartMesh(part, {
      onTable: true, poweredOn: false, cpuRotation: 0, psuFanDown: false, ramNotchAligned: true,
    })
    if (workshop) applyWorkshopFinish(obj, 'component')
    return obj
  }, [part, workshop])
  useEffect(() => () => disposeTrainingGroup(model), [model])
  useEffect(() => invalidate(), [angle, dragging, invalidate])

  useFrame((_, dt) => {
    if (!pivot.current) return
    if (dragging || Math.abs(current.current - angle) < 0.1) {
      current.current = angle
    } else {
      current.current = T.MathUtils.damp(current.current, angle, 20, Math.min(dt, 0.05))
      invalidate()
    }
    const radians = T.MathUtils.degToRad(current.current)
    if (cpu) pivot.current.rotation.z = -radians
    // Tilt toward the fan face at both stops so it remains visible from above or below.
    else pivot.current.rotation.x = radians + 0.69 * Math.cos(radians)
  })

  const scale = cpu
    ? Math.min(size.width, size.height) / 0.71
    : Math.min(size.width / 1.99, size.height / 1.29)

  return (
    <>
      <hemisphereLight args={['#ffffff', '#c3d3e6', 1.55]} />
      <directionalLight position={[-3, 5, 4]} intensity={2.45} />
      <directionalLight position={[3, -4, 2]} intensity={1.6} />
      <group scale={scale} rotation={cpu ? [-0.16, 0.12, 0] : [0, 0.38, 0]}>
        <group ref={pivot}>
          <primitive object={model} />
          {cpu && <CpuPrint />}
        </group>
      </group>
    </>
  )
}

export function PartInspection({ part, initialAngle, workshop, onCancel, onConfirm }: {
  part: InspectablePart
  initialAngle: number
  workshop: boolean
  onCancel: () => void
  onConfirm: (angle: number) => void
}) {
  const cpu = part === 'cpu'
  const step = cpu ? 90 : 180
  const [angle, setAngle] = useState(initialAngle)
  const [dragging, setDragging] = useState(false)
  const drag = useRef<{
    id: number
    x: number
    y: number
    start: number
    axis: 'x' | 'y' | null
  } | null>(null)

  const snapped = snapInspectionAngle(part, angle)
  const orientation = (snapped % 360 + 360) % 360
  const correct = orientation === (cpu ? 0 : 180) && Math.abs(angle - snapped) < 8
  const direction = cpu ? `${Math.round((angle % 360 + 360) % 360) % 360}°`
    : dragging && Math.abs(angle - snapped) >= 8 ? 'Fan dönüyor' : orientation === 180 ? 'Fan aşağıda' : 'Fan yukarıda'

  function move(e: PointerEvent<HTMLDivElement>) {
    const gesture = drag.current
    if (!gesture || e.pointerId !== gesture.id) return
    const dx = e.clientX - gesture.x
    const dy = e.clientY - gesture.y
    if (!gesture.axis) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 3) return
      gesture.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
    }
    const pixels = gesture.axis === 'x' ? dx : dy
    const travel = Math.min(cpu ? 115 : 155, e.currentTarget.clientWidth * 0.33)
    setAngle(gesture.start + (pixels / travel) * step)
  }

  function endDrag(e: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== e.pointerId) return
    const start = drag.current.start
    drag.current = null
    setDragging(false)
    setAngle(value => e.type === 'pointercancel' ? start : snapInspectionAngle(part, value))
  }

  function turn(sign: number) {
    if (!drag.current) setAngle(value => snapInspectionAngle(part, value) + sign * step)
  }

  return (
    <Modal open labelledBy="inspection-title" cardClassName="modal-card part-inspection"
      cardTestId="part-inspection" onClose={onCancel}>
      <header>
        <h2 id="inspection-title">{getPartDef(part).name}</h2>
        <p>{cpu ? 'Altın üçgeni soketteki gibi sol üst köşeye getir.' : 'Fanı kasanın altındaki hava girişine doğru çevir.'}</p>
      </header>
      <div
        className="inspection-stage"
        data-testid="inspection-stage"
        onPointerDown={e => {
          if (e.button !== 0 || drag.current) return
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, start: angle, axis: null }
          setDragging(true)
        }}
        onPointerMove={move}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
      >
        <Canvas orthographic camera={{ position: [0, 0, 1000], far: 2500 }} frameloop="demand"
          dpr={[1, 2]} gl={{ antialias: true }}>
          <HeldModel part={part} angle={angle} dragging={dragging} workshop={workshop} />
        </Canvas>
      </div>
      <div className="inspection-controls">
        <button type="button" className="secondary" aria-label={cpu ? 'Sola 90° çevir' : 'Geri 180° çevir'}
          data-testid="inspection-back" onClick={() => turn(-1)}>
          <Icon k="rotateCcw" />
        </button>
        <output className={correct ? 'is-aligned' : ''} data-testid="inspection-direction">
          {correct && <Icon k="check" size={16} />}
          {direction}{correct && ' · Doğru yön'}
        </output>
        <button type="button" className="secondary" aria-label={cpu ? 'Sağa 90° çevir' : 'İleri 180° çevir'}
          data-testid="inspection-forward" onClick={() => turn(1)}>
          <Icon k="rotateCw" />
        </button>
      </div>
      <footer>
        <small>{cpu ? 'Sağa veya sola sürükle.' : 'Yukarı veya aşağı sürükle.'}</small>
        <button type="button" className="subtle" data-testid="inspection-cancel" onClick={onCancel}>İptal</button>
        <button type="button" className="primary" data-testid="inspection-confirm" disabled={dragging}
          onClick={() => onConfirm(snapped)}>Yönü onayla</button>
      </footer>
    </Modal>
  )
}

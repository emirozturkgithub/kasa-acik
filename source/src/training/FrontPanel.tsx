import { useCallback, useEffect, useRef, useState, type MutableRefObject, type PointerEvent } from 'react'
import { flushSync } from 'react-dom'
import { JFP1, getCableDef, getHeaderDef, type CableId, type FrontPlugId, type HeaderId } from './trainingData'
import type { TrainingState } from './trainingEngine'
import { frontDragOffset, nearestFrontPair, type Point } from './frontDrag'
import './frontPanel.css'

type Targets = Partial<Record<HeaderId, HTMLButtonElement | null>>

export function frontPairAt(targets: Targets, x: number, y: number) {
  return nearestFrontPair(JFP1.flatMap(pair => {
    const target = targets[pair.header]
    return target?.style.visibility === 'visible' ? [{ header: pair.header, rect: target.getBoundingClientRect() }] : []
  }), x, y)
}

export function FrontPanel({
  state, selected, targets, onSelect, onConnect, onFlip, onExit, onRemove,
}: {
  state: TrainingState
  selected: CableId | null
  targets: MutableRefObject<Targets>
  onSelect: (id: CableId | null) => void
  onConnect: (id: CableId, header: HeaderId) => void
  onFlip: (id: FrontPlugId) => void
  onExit: () => void
  onRemove: (id: FrontPlugId) => void
}) {
  const drag = useRef<{
    pointer: number
    id: FrontPlugId
    handle: HTMLButtonElement
    start: Point
    offset: Point
    rect: DOMRect
    moved: boolean
  } | null>(null)
  const section = useRef<HTMLElement>(null)
  const wire = useRef<SVGPathElement>(null)
  const returnFrame = useRef(0)
  const [hover, setHover] = useState<HeaderId | null>(null)
  const [holding, setHolding] = useState(false)
  const active = JFP1.find(pair => pair.id === selected)
  const complete = JFP1.every(pair => state.cables[pair.id].connected)

  const drawWire = useCallback((rect: DOMRect, offset: Point, scale = 1) => {
    const bounds = section.current?.getBoundingClientRect()
    if (!bounds || !wire.current) return
    const x = rect.left + rect.width / 2 - bounds.left
    const y = rect.bottom - bounds.top - 3
    const endX = x + offset.x
    const endY = y + offset.y + rect.height * (scale - 1) / 2
    wire.current.setAttribute('d', `M ${x} ${y + 24} C ${x} ${y + 34}, ${endX} ${endY + 45}, ${endX} ${endY}`)
  }, [])

  const release = useCallback((target?: DOMRect, complete?: () => void) => {
    const held = drag.current
    if (!held) return
    drag.current = null
    if (held.handle.hasPointerCapture(held.pointer)) held.handle.releasePointerCapture(held.pointer)
    setHover(null)
    setHolding(false)
    const { handle, rect, offset } = held
    const endX = target ? target.left + target.width / 2 - rect.left - rect.width / 2 : 0
    const endY = target ? target.top + target.height / 2 - rect.top - rect.height / 2 : 0
    const endScaleX = target ? target.width * 0.90 / rect.width : 1
    const endScaleY = target ? target.height * 0.80 / rect.height : 1
    const duration = held.moved && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 170 : 0
    const start = performance.now()
    const tick = (time: number) => {
      const progress = duration ? Math.min(1, (time - start) / duration) : 1
      const eased = 1 - (1 - progress) ** 3
      const next = { x: offset.x + (endX - offset.x) * eased, y: offset.y + (endY - offset.y) * eased }
      const scaleX = 1 + (endScaleX - 1) * eased
      const scaleY = 1 + (endScaleY - 1) * eased
      handle.style.transform = `translate3d(${next.x}px, ${next.y}px, 0) scale(${scaleX}, ${scaleY})`
      if (held.moved) drawWire(rect, next, scaleY)
      if (progress < 1) returnFrame.current = requestAnimationFrame(tick)
      else {
        returnFrame.current = 0
        if (complete) {
          if (duration) flushSync(complete)
          else complete()
        }
        handle.style.removeProperty('transform')
        handle.classList.remove('held')
        wire.current?.removeAttribute('d')
      }
    }
    if (duration) returnFrame.current = requestAnimationFrame(tick)
    else tick(start)
  }, [drawWire])

  useEffect(() => {
    const cancel = () => release()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancel()
    }
    window.addEventListener('blur', cancel)
    window.addEventListener('keydown', onKey)
    document.addEventListener('visibilitychange', cancel)
    return () => {
      window.removeEventListener('blur', cancel)
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('visibilitychange', cancel)
      cancelAnimationFrame(returnFrame.current)
      returnFrame.current = 0
      drag.current = null
    }
  }, [release])

  function move(event: PointerEvent<HTMLButtonElement>) {
    const held = drag.current
    if (!held || event.pointerId !== held.pointer) return
    const offset = frontDragOffset(held.start, { x: event.clientX, y: event.clientY })
    held.moved ||= Math.hypot(offset.x, offset.y) >= 2
    if (!held.moved) return
    const pair = frontPairAt(targets.current, event.clientX, event.clientY)
    setHover(pair)
    held.handle.classList.add('held')
    held.offset = offset
    held.handle.style.transform = `translate3d(${offset.x}px, ${offset.y}px, 0)`
    drawWire(held.rect, offset)
    return pair
  }

  return (
    <section ref={section} className="jfp-detail" data-testid="jfp-detail" aria-label="JFP1 ön panel bağlantıları">
      <svg className="jfp-wire" aria-hidden="true"><path ref={wire} /></svg>
      <header>
        <strong>JFP1 · Ön panel</strong>
        {state.partsInstalled.gpu && <small>Kesit görünümü</small>}
        <button type="button" className="secondary" onClick={onExit}>Tezgâha dön</button>
      </header>

      {JFP1.map(({ id, header, pins }) => {
        const led = getCableDef(id).requiresPolarity
        const seated = state.cables[id].connected
        const expected = active?.id === id
        return (
          <button
            type="button"
            key={header}
            ref={node => { targets.current[header] = node }}
            data-header-id={header}
            data-testid={`label-3d-${header}`}
            aria-label={getHeaderDef(header).label + (seated ? ' · Takılı' : '')}
            className={'jfp-pair' + (expected && (!holding || hover === header) ? ' expected' : '') + (seated ? ' seated' : '')}
            onClick={() => {
              if (returnFrame.current) return
              if (active) onConnect(active.id, header)
              else if (seated) onRemove(id)
            }}
          >
            {!seated && pins.map((number, i) => (
              <span key={number}>{number}{led && (i ? '−' : '+')}</span>
            ))}
            {pins[0] >= 5 && <small>{pins[0] === 5 ? '9 NC' : '10 Boş'}</small>}
          </button>
        )
      })}

      <div className="jfp-rack">
        <div className="jfp-hint" role="status">
          {active ? (
            <>
              <strong>{active.name}</strong>
              <span>{hover && hover !== active.header ? 'Yanlış pin çifti' :
                getHeaderDef(active.header).label.split(' (')[0]}</span>
              {getCableDef(active.id).requiresPolarity && (
                <button type="button" className="secondary" data-testid="jfp-flip" disabled={holding} onClick={() => { if (!returnFrame.current) onFlip(active.id) }}>
                  Fişi çevir
                </button>
              )}
            </>
          ) : complete ? 'Dört fiş de takıldı.' : 'Fişi tutup pin çiftine bırak veya fişi ve ardından pinleri seç.'}
        </div>
        <div className="jfp-plugs">
          {JFP1.map(({ id, name }) => {
            const cable = getCableDef(id)
            const reversed = state.cablePolarity[id] === 'reversed'
            const signs = reversed ? ['−', '+'] : ['+', '−']
            if (state.cables[id].connected) return (
              <button type="button" className="jfp-remove" key={id} onClick={() => { if (!returnFrame.current) onRemove(id) }}>
                ✓ {name}<small>Çıkar</small>
              </button>
            )
            return (
              <button
                type="button"
                key={id}
                data-testid={`jfp-plug-${id}`}
                aria-pressed={selected === id}
                className="jfp-plug"
                style={{ '--wire': cable.color } as React.CSSProperties}
                data-reversed={cable.requiresPolarity && reversed}
                onPointerDown={event => {
                  if (!event.isPrimary || event.button !== 0 || drag.current || returnFrame.current) return
                  event.preventDefault()
                  event.currentTarget.setPointerCapture(event.pointerId)
                  const rect = event.currentTarget.getBoundingClientRect()
                  drag.current = {
                    pointer: event.pointerId, handle: event.currentTarget, id,
                    start: { x: event.clientX, y: event.clientY }, moved: false,
                    rect, offset: { x: 0, y: 0 },
                  }
                  wire.current?.style.setProperty('stroke', cable.color)
                  setHolding(true)
                  onSelect(id)
                }}
                onPointerMove={move}
                onPointerUp={event => {
                  const held = drag.current
                  if (!held || held.pointer !== event.pointerId) return
                  const pair = move(event)
                  const target = pair && targets.current[pair]
                  if (pair === cable.targetHeaderId && target && !(cable.requiresPolarity && reversed)) {
                    release(target.getBoundingClientRect(), () => onConnect(held.id, pair))
                  } else {
                    release()
                    if (pair) onConnect(held.id, pair)
                    else if (held.moved) onSelect(null)
                  }
                }}
                onPointerCancel={() => release()}
                onLostPointerCapture={() => release()}
                onClick={event => { if (event.detail === 0) onSelect(selected === id ? null : id) }}
              >
                <span>{name}</span>
                <span className="jfp-contacts">
                  {signs.map(sign => <i key={sign}>{cable.requiresPolarity && sign}</i>)}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}

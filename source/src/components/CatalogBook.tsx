import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { categoryLabels, money, type Part } from '../catalog'
import './catalogBook.css'

const pictures = import.meta.glob<string>('../assets/catalog/*.webp', { eager: true, import: 'default' })
export const picture = (id: string) => pictures['../assets/catalog/' + id + '.webp']

interface Props {
  list: Part[]
  cart: Record<string, number>
  sandbox: boolean
  label: string
  status: (p: Part) => string
  inspect: (p: Part) => void
  add: (p: Part) => void
  basket: () => void
  reset: () => void
}

type Flip = { dest: number; direction: number; progress: number; running: boolean }
type Drag = { id: number; x: number; y: number; moved: boolean }

export function CatalogBook({ list, cart, sandbox, label, status, inspect, add, basket, reset }: Props) {
  const [compact, setCompact] = useState(() => matchMedia('(max-width:960px)').matches)
  const [first, setFirst] = useState(0)
  const [target, setTarget] = useState<number | null>(null)
  const paper = useRef<HTMLDivElement>(null)
  const frame = useRef(0)
  const drag = useRef<Drag | null>(null)
  const active = useRef<Flip | null>(null)
  const blockClick = useRef(0)
  const size = compact ? 3 : 6
  const count = Math.ceil(list.length / size)
  const page = Math.min(count - 1, Math.floor(first / size))
  const dir = target === null ? 0 : Math.sign(target - page)

  useEffect(() => {
    const mq = matchMedia('(max-width:960px)')
    function resize() {
      cancelAnimationFrame(frame.current)
      active.current = drag.current = null
      setTarget(null)
      setCompact(mq.matches)
    }
    mq.addEventListener('change', resize)
    return () => {
      cancelAnimationFrame(frame.current)
      mq.removeEventListener('change', resize)
    }
  }, [])

  function begin(dest: number) {
    if (dest < 0 || dest >= count || dest === page || active.current) return
    active.current = { dest, direction: Math.sign(dest - page), progress: 0, running: false }
    setTarget(dest)
    paint(0)
  }

  // Pointer motion only updates the moving sheet, without rebuilding the product list.
  function paint(t: number) {
    const f = active.current
    if (!f || !paper.current) return
    f.progress = t
    const wave = Math.sin(Math.PI * t)
    const style = paper.current.style
    style.setProperty('--turn', 'translateZ(' + wave * 18 + 'px) rotateY(' + -f.direction * 180 * t + 'deg) skewY(' + f.direction * wave * 2 + 'deg)')
    style.setProperty('--shade', String(wave * 0.28))
  }

  function finish(commit: boolean) {
    const f = active.current
    if (!f || f.running) return
    f.running = true
    const start = performance.now()
    const from = f.progress
    const diff = Number(commit) - from
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 420 * Math.abs(diff)
    function step(now: number) {
      if (!f || active.current !== f) return
      const t = duration ? Math.min(1, Math.max(0, (now - start) / duration)) : 1
      paint(from + diff * t * t * (3 - 2 * t))
      if (t < 1) frame.current = requestAnimationFrame(step)
      else {
        if (commit) setFirst(f.dest * size)
        active.current = null
        setTarget(null)
      }
    }
    step(start)
  }

  function turn(dest: number) {
    if (active.current || drag.current) return
    begin(dest)
    finish(true)
  }

  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || document.querySelector('[role="dialog"]')) return
      if (e.target instanceof Element && e.target.closest('input,select,textarea,[contenteditable]')) return
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        turn(page + (e.key === 'ArrowRight' ? 1 : -1))
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  })

  function down(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0 || active.current || (e.target as Element).closest('button:not([data-open])')) return
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false }
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dx = d.x - e.clientX
    if (!d.moved) {
      const dy = Math.abs(d.y - e.clientY)
      if (Math.max(Math.abs(dx), dy) < 8) return
      if (dy > Math.abs(dx)) { drag.current = null; return }
      d.moved = true
      e.currentTarget.setPointerCapture(e.pointerId)
      begin(page + Math.sign(dx))
    }
    const f = active.current
    if (f) paint(Math.min(1, Math.max(0, dx * f.direction / (e.currentTarget.clientWidth * (compact ? 0.85 : 0.55)))))
  }
  function release(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    if (d.moved) {
      blockClick.current = performance.now() + 200
      finish(e.type === 'pointerup' && (active.current?.progress ?? 0) > 0.23)
    }
  }

  function leaf(pg: number, right: boolean, back = false) {
    const offset = pg * size + (right ? 3 : 0)
    const items = list.slice(offset, offset + 3)
    const number = offset / 3 + 1
    const fold = compact || right ? pg < count - 1 : pg > 0
    return (
      <section className={'leaf' + (right ? ' r' : '') + (back ? ' back' : '')}>
        <div className="mast"><b>{right ? 'Donanım' : 'Kasa Açık!'}</b><span>{label}</span></div>
        {items.map(p => (
          <article className="entry" key={p.id}>
            <img src={picture(p.id)} alt="" draggable={false} />
            <button data-open="" aria-label={p.name + ' ayrıntıları'} onClick={() => inspect(p)} />
            <div className="desc">
              <small>{categoryLabels[p.slot]}{status(p)}</small>
              <h3>{p.name}</h3>
              <div className="between">
                <strong>{sandbox ? 'Ücretsiz' : money(p.price)}</strong>
                <button onClick={() => cart[p.id] ? basket() : add(p)} aria-label={p.name + (cart[p.id] ? ' sepeti aç' : ' sepete ekle')}>
                  {cart[p.id] ? 'Sepette (' + cart[p.id] + ')' : '+ Sepete ekle'}
                </button>
              </div>
            </div>
          </article>
        ))}
        {!items.length && <div className="endpage"><h2>Sonuçların sonu</h2><button onClick={reset}>Tüm parçaları göster</button></div>}
        <div className="folio"><span>{items.length ? list.length + ' üründen ' + (offset + 1) + '–' + (offset + items.length) : 'Kasa Açık!'}</span><i /><strong>{String(number).padStart(2, '0')}</strong></div>
        {fold && <span className="fold" />}
      </section>
    )
  }

  return (
    <div className="catalog-book">
      <div ref={paper} className={'paper' + (dir ? ' turning' : '')}
        onPointerDown={down} onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
        onClickCapture={e => {
          if (e.detail && performance.now() < blockClick.current) { e.preventDefault(); e.stopPropagation() }
        }}>
        <div className="spread">
          {leaf(target !== null && (compact || dir < 0) ? target : page, false)}
          {!compact && leaf(target !== null && dir > 0 ? target : page, true)}
        </div>
        {target !== null && (
          <div className={'turner' + (dir < 0 ? ' prev' : '')} aria-hidden="true" ref={el => { if (el) el.inert = true }}>
            {leaf(page, !compact && dir > 0)}
            {leaf(target, !compact && dir < 0, true)}
          </div>
        )}
      </div>
      <div className="navbook">
        <button disabled={page === 0} onClick={() => turn(page - 1)}>‹ Önceki</button>
        <select aria-label="Sayfaya git" value={target ?? page} onChange={e => turn(Number(e.target.value))}>
          {Array.from({ length: count }, (_, i) => <option key={i} value={i}>{compact ? i + 1 : (2*i+1) + '–' + (2*i+2)} / {count * (compact ? 1 : 2)}</option>)}
        </select>
        <button className="primary" disabled={page === count - 1} onClick={() => turn(page + 1)}>Sonraki ›</button>
      </div>
      <div className="hint" role="status"><span style={{ position: 'absolute', clipPath: 'inset(50%)' }}>Sayfa {page * size / 3 + 1}. </span>{count === 1 ? list.length + ' ürün bulundu.' : 'Sayfayı sürükle veya yön tuşlarını kullan.'} Ayrıntılar için ürüne dokun.</div>
    </div>
  )
}
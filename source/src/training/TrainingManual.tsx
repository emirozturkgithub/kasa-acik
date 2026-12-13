import React, { useLayoutEffect, useRef, useState } from 'react'
import { Icon } from '../components/Icons'
import { Modal } from '../components/Modal'
import { MANUAL_PAGES, type DiagramType } from './trainingData'
import { manualPageChecks, type TrainingState } from './trainingEngine'

function ManualDiagram({ type }: { type: DiagramType }) {
  switch (type) {
    case 'side_panel':
      return (
        <svg viewBox="0 0 240 120" className="manual-svg" aria-hidden="true">
          <rect x="75" y="14" width="96" height="92" rx="3" fill="var(--panel)" stroke="var(--cyan)" strokeWidth="2" />
          <rect x="24" y="18" width="42" height="84" rx="2" fill="var(--panel-hi)" stroke="var(--accent-2)" strokeDasharray="4 3" />
          <path d="M74 60 H46 M53 53 L46 60 L53 67" stroke="var(--cyan)" strokeWidth="2.5" fill="none" />
          <text x="123" y="64" textAnchor="middle" fill="var(--text-secondary)" fontSize="10.5" fontWeight="bold">KASA İÇİ</text>
        </svg>
      )
    case 'motherboard':
      return (
        <svg viewBox="0 0 240 120" className="manual-svg" aria-hidden="true">
          <rect x="52" y="10" width="136" height="100" rx="3" fill="#146664" stroke="var(--line-strong)" strokeWidth="1.5" />
          {[
            [62, 20, '1'],
            [120, 20, '2'],
            [178, 20, '3'],
            [62, 100, '4'],
            [120, 100, '5'],
            [178, 100, '6'],
          ].map(([cx, cy, n]) => (
            <g key={String(n)}>
              <circle cx={Number(cx)} cy={Number(cy)} r="8.5" fill="var(--surface)" stroke="#ffd166" strokeWidth="2" />
              <text x={Number(cx)} y={Number(cy) + 3.5} textAnchor="middle" fill="#ffd166" fontSize="9.5" fontWeight="bold">
                {n}
              </text>
            </g>
          ))}
          <text x="120" y="62" textAnchor="middle" fill="#e1f5f2" fontSize="10.5" fontWeight="bold">6 HAZIR YÜKSELTİCİ</text>
        </svg>
      )
    case 'cpu':
      return (
        <svg viewBox="0 0 240 120" className="manual-svg" aria-hidden="true">
          <rect x="75" y="15" width="90" height="90" rx="3" fill="var(--panel-hi)" stroke="var(--line-strong)" strokeWidth="2" />
          <rect x="92" y="32" width="56" height="56" rx="2" fill="#c2cfda" />
          <polygon points="94,34 108,34 94,48" fill="#ffd166" />
          <polygon points="78,18 90,18 78,30" fill="#ffd166" />
          <line x1="175" y1="20" x2="175" y2="95" stroke="var(--cyan)" strokeWidth="3" strokeLinecap="round" />
          <text x="120" y="64" textAnchor="middle" fill="#102030" fontSize="10.5" fontWeight="bold">AM4 0°</text>
          <text x="202" y="60" textAnchor="middle" fill="var(--cyan)" fontSize="9.5" fontWeight="bold">Mandal</text>
        </svg>
      )
    case 'ram':
      return (
        <svg viewBox="0 0 240 120" className="manual-svg" aria-hidden="true">
          {[
            { x: 56, name: 'A1', best: false },
            { x: 96, name: 'A2★', best: true },
            { x: 136, name: 'B1', best: false },
            { x: 176, name: 'B2★', best: true },
          ].map((s) => (
            <g key={s.name}>
              <rect
                x={s.x}
                y="16"
                width="20"
                height="80"
                rx="2"
                fill={s.best ? 'var(--accent-soft)' : 'var(--panel)'}
                stroke={s.best ? 'var(--cyan)' : 'var(--line)'}
                strokeWidth="2"
              />
              <rect x={s.x + 2} y="60" width="16" height="4" fill="#ffd166" />
              <text x={s.x + 10} y="111" textAnchor="middle" fill={s.best ? 'var(--cyan)' : 'var(--muted)'} fontSize="10.5" fontWeight="bold">
                {s.name}
              </text>
            </g>
          ))}
        </svg>
      )
    case 'cooler':
      return (
        <svg viewBox="0 0 240 120" className="manual-svg" aria-hidden="true">
          <line x1="78" y1="22" x2="162" y2="98" stroke="#9ab0c4" strokeWidth="7" strokeLinecap="round" />
          <line x1="162" y1="22" x2="78" y2="98" stroke="#9ab0c4" strokeWidth="7" strokeLinecap="round" />
          <rect x="86" y="26" width="68" height="68" rx="4" fill="var(--panel-hi)" stroke="var(--line-strong)" strokeWidth="2" />
          <circle cx="120" cy="60" r="22" fill="var(--surface)" stroke="var(--cyan)" strokeWidth="2" />
          <circle cx="120" cy="60" r="5" fill="#c2cfda" />
          {[
            [74, 20, '1'],
            [166, 100, '2'],
            [166, 20, '3'],
            [74, 100, '4'],
          ].map(([cx, cy, n]) => (
            <g key={String(n)}>
              <circle cx={Number(cx)} cy={Number(cy)} r="10" fill="var(--cyan)" stroke="var(--accent-ink)" strokeWidth="1.5" />
              <text x={Number(cx)} y={Number(cy) + 3.5} textAnchor="middle" fill="var(--accent-ink)" fontSize="10" fontWeight="bold">
                {n}
              </text>
            </g>
          ))}
          <line x1="74" y1="20" x2="166" y2="100" stroke="var(--cyan)" strokeDasharray="3 3" opacity="0.7" />
          <line x1="166" y1="20" x2="74" y2="100" stroke="var(--cyan)" strokeDasharray="3 3" opacity="0.7" />
        </svg>
      )
    case 'drives':
      return (
        <svg viewBox="0 0 240 120" className="manual-svg" aria-hidden="true">
          <rect x="26" y="18" width="76" height="84" rx="3" fill="var(--panel)" stroke="var(--cyan)" strokeWidth="1.5" />
          <text x="64" y="58" textAnchor="middle" fill="var(--cyan)" fontSize="10.5" fontWeight="bold">2.5&quot; SSD</text>
          <circle cx="38" cy="28" r="4" fill="#ffd166" />
          <circle cx="90" cy="28" r="4" fill="#ffd166" />
          <circle cx="38" cy="90" r="4" fill="#ffd166" />
          <circle cx="90" cy="90" r="4" fill="#ffd166" />
          <rect x="124" y="34" width="90" height="58" rx="3" fill="var(--panel-hi)" stroke="var(--accent-2)" strokeWidth="1.5" />
          <text x="169" y="66" textAnchor="middle" fill="var(--accent-2)" fontSize="10.5" fontWeight="bold">3.5&quot; HDD</text>
          <circle cx="136" cy="46" r="4" fill="#ffd166" />
          <circle cx="202" cy="46" r="4" fill="#ffd166" />
          <circle cx="136" cy="80" r="4" fill="#ffd166" />
          <circle cx="202" cy="80" r="4" fill="#ffd166" />
        </svg>
      )
    case 'gpu':
      return (
        <svg viewBox="0 0 240 120" className="manual-svg" aria-hidden="true">
          <rect x="48" y="32" width="134" height="42" rx="3" fill="var(--panel-hi)" stroke="#ff7b72" strokeWidth="2" />
          <rect x="34" y="24" width="14" height="58" rx="2" fill="#879bb0" />
          <circle cx="41" cy="30" r="5" fill="#ffd166" />
          <circle cx="41" cy="74" r="5" fill="#ffd166" />
          <circle cx="92" cy="53" r="13" fill="var(--surface)" stroke="#ff7b72" />
          <circle cx="144" cy="53" r="13" fill="var(--surface)" stroke="#ff7b72" />
          <rect x="184" y="43" width="16" height="22" rx="2" fill="var(--accent-soft)" stroke="var(--cyan)" strokeWidth="2" />
          <text x="192" y="80" textAnchor="middle" fill="var(--cyan)" fontSize="9.5" fontWeight="bold">Çentik</text>
          <text x="120" y="106" textAnchor="middle" fill="var(--text-secondary)" fontSize="9.5">PCIe kapağı · x16 kilidi · 2 braket vidası</text>
        </svg>
      )
    case 'psu':
      return (
        <svg viewBox="0 0 240 120" className="manual-svg" aria-hidden="true">
          <rect x="28" y="22" width="102" height="64" rx="3" fill="var(--panel-hi)" stroke="#ffd166" strokeWidth="2" />
          <path d="M79 86 V108 M72 101 L79 108 L86 101" stroke="var(--good)" strokeWidth="2.5" fill="none" />
          <text x="79" y="56" textAnchor="middle" fill="var(--text)" fontSize="11" fontWeight="bold">FAN AŞAĞI</text>
          {/* Rear ATX PSU panel diagram */}
          <rect x="148" y="24" width="74" height="56" rx="2" fill="var(--surface)" stroke="var(--line-strong)" strokeWidth="1.5" />
          <rect x="158" y="34" width="26" height="36" fill="var(--panel)" stroke="var(--muted)" strokeDasharray="2 2" />
          <rect x="192" y="36" width="18" height="12" fill="var(--danger-bg)" stroke="var(--danger)" />
          <rect x="192" y="52" width="18" height="16" fill="var(--panel)" stroke="var(--line-strong)" />
          {[
            [153, 29],
            [217, 29],
            [153, 75],
            [217, 75],
          ].map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r="3.5" fill="#ffd166" />
          ))}
          <text x="185" y="98" textAnchor="middle" fill="var(--text-secondary)" fontSize="9.5">4 Arka Vida · I/O · C14</text>
        </svg>
      )
    case 'front_panel':
      return (
        <svg viewBox="0 0 240 120" className="manual-svg" aria-hidden="true">
          <rect x="18" y="10" width="204" height="100" rx="3" fill="var(--surface)" stroke="var(--line-strong)" strokeWidth="1.5" />
          <text x="120" y="25" textAnchor="middle" fill="var(--cyan)" fontSize="10" fontWeight="bold">MSI B550M PRO · JFP1 ÖN PANEL</text>
          <rect x="34" y="36" width="48" height="20" rx="2" fill="var(--good-bg)" stroke="var(--good)" />
          <text x="58" y="49" textAnchor="middle" fill="var(--good)" fontSize="8.5" fontWeight="bold">2+ PLED 4−</text>
          <rect x="88" y="36" width="60" height="20" rx="2" fill="var(--accent-soft)" stroke="var(--cyan)" />
          <text x="118" y="49" textAnchor="middle" fill="var(--cyan)" fontSize="8.5" fontWeight="bold">6-8 PWR SW</text>
          <circle cx="162" cy="46" r="4" fill="var(--panel)" stroke="var(--line-strong)" strokeDasharray="2 2" />
          <text x="188" y="49" textAnchor="middle" fill="var(--muted)" fontSize="8.5">10 Boş</text>
          <rect x="34" y="64" width="48" height="20" rx="2" fill="var(--warn-bg)" stroke="var(--warn)" />
          <text x="58" y="77" textAnchor="middle" fill="var(--warn)" fontSize="8.5" fontWeight="bold">1+ HDD 3−</text>
          <rect x="88" y="64" width="60" height="20" rx="2" fill="var(--panel-hi)" stroke="var(--accent-2)" />
          <text x="118" y="77" textAnchor="middle" fill="var(--accent-2)" fontSize="8.5" fontWeight="bold">5-7 RST SW</text>
          <circle cx="162" cy="74" r="4" fill="var(--muted)" />
          <text x="188" y="77" textAnchor="middle" fill="var(--muted)" fontSize="8.5">9 NC</text>
          <text x="120" y="100" textAnchor="middle" fill="var(--text-secondary)" fontSize="8.5">LED’lerde +/− yönü şart · Anahtarlarda polarite yok</text>
        </svg>
      )
    case 'case_io':
      return (
        <svg viewBox="0 0 240 120" className="manual-svg" aria-hidden="true">
          <rect x="46" y="14" width="148" height="92" rx="3" fill="#146664" stroke="var(--line-strong)" />
          <rect x="54" y="78" width="52" height="18" rx="2" fill="#2c2444" stroke="#c49eff" />
          <text x="80" y="90" textAnchor="middle" fill="#c49eff" fontSize="8.5" fontWeight="bold">JAUD1</text>
          <rect x="114" y="78" width="36" height="18" rx="2" fill="#243944" stroke="#9cd9e8" />
          <text x="132" y="90" textAnchor="middle" fill="#9cd9e8" fontSize="8.5" fontWeight="bold">JUSB1</text>
          <rect x="158" y="44" width="28" height="40" rx="2" fill="#19335c" stroke="#4c9aff" />
          <text x="172" y="67" textAnchor="middle" fill="#82b8ff" fontSize="8.5" fontWeight="bold">JUSB3</text>
        </svg>
      )
    case 'power_cables':
      return (
        <svg viewBox="0 0 240 120" className="manual-svg" aria-hidden="true">
          <rect x="46" y="14" width="148" height="92" rx="3" fill="#146664" stroke="var(--line-strong)" />
          <rect x="54" y="20" width="52" height="16" rx="2" fill="#3a2f15" stroke="#ffba52" />
          <text x="80" y="31" textAnchor="middle" fill="#ffba52" fontSize="8.5" fontWeight="bold">CPU_PWR1</text>
          <rect x="164" y="32" width="22" height="46" rx="2" fill="#3a2f15" stroke="#ffd166" />
          <text x="175" y="58" textAnchor="middle" fill="#ffd166" fontSize="8.5" fontWeight="bold">24P</text>
          <rect x="86" y="76" width="64" height="18" rx="2" fill="#233822" stroke="#a6df75" />
          <text x="118" y="88" textAnchor="middle" fill="#a6df75" fontSize="8.5" fontWeight="bold">GPU 8-PIN</text>
        </svg>
      )
    case 'drive_fan_cables':
      return (
        <svg viewBox="0 0 240 120" className="manual-svg" aria-hidden="true">
          <rect x="24" y="14" width="192" height="92" rx="3" fill="var(--panel)" stroke="var(--line-strong)" />
          <text x="120" y="38" textAnchor="middle" fill="var(--good)" fontSize="10.5" fontWeight="bold">CPU_FAN1 · SYS_FAN1</text>
          <text x="120" y="62" textAnchor="middle" fill="var(--cyan)" fontSize="10.5" fontWeight="bold">SATA1 (SSD) + SATA2 (HDD)</text>
          <text x="120" y="86" textAnchor="middle" fill="var(--warn)" fontSize="10.5" fontWeight="bold">SSD &amp; HDD SATA Güç + Güç Düğmesi</text>
        </svg>
      )
  }
}

export function TrainingManual({
  state,
  initialPage,
  onClose,
}: {
  state: TrainingState
  initialPage: number
  onClose: () => void
}) {
  const [pageIndex, setPageIndex] = useState(initialPage)
  const [direction, setDirection] = useState<-1 | 0 | 1>(0)
  const [fold, setFold] = useState<{ direction: -1 | 1; amount: number }>({ direction: 1, amount: 0 })
  const drag = useRef<{ id: number; direction: -1 | 1; x: number; y: number; distance: number } | null>(null)
  const sheet = useRef<HTMLElement>(null)
  const book = useRef<HTMLDivElement>(null)
  const page = MANUAL_PAGES[pageIndex]
  const checks = manualPageChecks(state, pageIndex)
  const last = MANUAL_PAGES.length - 1

  useLayoutEffect(() => {
    if (!direction || !book.current) return
    const active = document.activeElement
    if (!book.current.contains(active) || active?.matches(':disabled')) {
      sheet.current?.focus({ preventScroll: true })
    }
  }, [pageIndex, direction])

  function turn(next: number) {
    if (next === pageIndex || next < 0 || next > last) return
    drag.current = null
    setFold(previous => ({ ...previous, amount: 0 }))
    setDirection(next > pageIndex ? 1 : -1)
    setPageIndex(next)
  }

  function cornerAmount(event: React.PointerEvent, held: NonNullable<typeof drag.current>) {
    const across = (held.x - event.clientX) * held.direction
    const up = Math.max(0, held.y - event.clientY)
    return Math.max(0, Math.min(1, (across + Math.min(up, across > 0 ? across * 0.3 : 0)) / held.distance))
  }

  function corner(side: -1 | 1) {
    if (pageIndex + side < 0 || pageIndex + side > last) return null
    return (
      <span
        className={'booklet-corner ' + (side === 1 ? 'next' : 'previous')}
        data-testid={side === 1 ? 'booklet-corner-next' : 'booklet-corner-prev'}
        aria-hidden="true"
        onPointerDown={event => {
          if (event.button !== 0 || drag.current || !sheet.current) return
          event.preventDefault()
          event.currentTarget.setPointerCapture(event.pointerId)
          drag.current = {
            id: event.pointerId, direction: side, x: event.clientX, y: event.clientY,
            distance: sheet.current.clientWidth * 0.48,
          }
          setFold({ direction: side, amount: 0 })
        }}
        onPointerMove={event => {
          const held = drag.current
          if (held?.id === event.pointerId) setFold({ direction: side, amount: cornerAmount(event, held) })
        }}
        onPointerUp={event => {
          const held = drag.current
          if (held?.id !== event.pointerId) return
          drag.current = null
          const amount = cornerAmount(event, held)
          if (amount >= 0.6) turn(pageIndex + side)
          else setFold({ direction: side, amount: 0 })
        }}
        onLostPointerCapture={event => {
          if (drag.current?.id !== event.pointerId) return
          drag.current = null
          setFold({ direction: side, amount: 0 })
        }}
      />
    )
  }

  return (
    <Modal open onClose={onClose} labelledBy="training-booklet-title" cardClassName="modal-card training-booklet" cardTestId="manual-panel">
      <div
        ref={book}
        onKeyDown={event => {
          if (event.altKey || event.ctrlKey || event.metaKey) return
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
          event.preventDefault()
          turn(pageIndex + (event.key === 'ArrowRight' ? 1 : -1))
        }}
      >
        <header className="booklet-cover">
          <div>
            <small>Kasa Açık! / Montaj Eğitimi</small>
            <h2 id="training-booklet-title">Atölye Kitapçığı</h2>
          </div>
          <button type="button" className="secondary" data-testid="booklet-close" data-autofocus={initialPage > 0 || undefined} onClick={onClose}>
            <Icon k="close" size={14} /> Kapat
          </button>
        </header>

        <nav className="booklet-index" aria-label="Kılavuz sayfaları">
          {MANUAL_PAGES.map(item => (
            <button
              key={item.index}
              type="button"
              title={item.title}
              aria-label={item.title}
              aria-current={item.index === pageIndex ? 'page' : undefined}
              data-testid={`manual-jump-${item.index + 1}`}
              onClick={() => turn(item.index)}
            >
              {item.index + 1}
            </button>
          ))}
        </nav>

        <div className="booklet-binding">
          <section
            ref={sheet}
            tabIndex={-1}
            key={pageIndex}
            className={'booklet-sheet ' + (direction === 1 ? 'turn-forward' : direction === -1 ? 'turn-back' : '')}
            aria-labelledby="booklet-page-title"
          >
            <div className="booklet-page-content">
              <small className="booklet-part">{page.partName}</small>
              <h3 id="booklet-page-title" aria-live="polite">{page.title}</h3>
              <div className="booklet-instructions">
                <div className="booklet-diagram"><ManualDiagram type={page.diagram} /></div>
                <div>
                  <p>{page.whereText}</p>
                  <p className="booklet-check-tip">{page.checkText}</p>
                </div>
              </div>
              {[1, 4, 5, 7, 8].includes(pageIndex) && (
                <p className="booklet-warning">
                  <strong>Vida oturdu, sıkmayı bırak.</strong> Sıkmaya devam edersen vida yalama olur.
                  Hasarlı vidayı hizala ve <strong>Vidayı Değiştir</strong> düğmesiyle yeniden dene.
                </p>
              )}
              <ul className="booklet-checks">
                {checks.map(check => (
                  <li key={check.label} className={check.done ? 'done' : ''}>
                    <span aria-label={check.done ? 'Tamamlandı' : 'Bekliyor'}>{check.done ? '✓' : '○'}</span>
                    {check.label}
                  </li>
                ))}
              </ul>
            </div>
            <span
              aria-hidden="true"
              className={'booklet-fold ' + (fold.direction === 1 ? 'next' : 'previous') + (drag.current ? ' dragging' : '')}
              style={{ '--fold': fold.amount } as React.CSSProperties}
            />
            {corner(-1)}
            {corner(1)}
          </section>
        </div>

        <footer className="booklet-footer">
          <div className="booklet-pagination" aria-label="Sayfa çevirme">
            <button type="button" className="secondary" aria-label="Önceki sayfa" disabled={pageIndex === 0} onClick={() => turn(pageIndex - 1)}>
              <Icon k="arrowLeft" size={15} />
            </button>
            <span aria-live="polite">{pageIndex + 1} / {MANUAL_PAGES.length}</span>
            <button type="button" className="secondary" aria-label="Sonraki sayfa" disabled={pageIndex === last} onClick={() => turn(pageIndex + 1)}>
              <Icon k="arrow" size={15} />
            </button>
          </div>
          {pageIndex === 0 && (
            <button type="button" className="primary" data-testid="booklet-start" data-autofocus onClick={onClose}>
              Montaja başla <Icon k="arrow" size={15} />
            </button>
          )}
        </footer>
      </div>
    </Modal>
  )
}

import { CheckLine } from './ServiceArt'
import rig from '../assets/catalog/showcase.webp'
import { useEffect, useMemo, useRef, useState } from 'react'
import { fmt, labels, parts, ramSlots, slots } from '../catalog'
import { activeOrder, checkOrderRequirements, canTest, evaluateBuild, missingSlots, type Action, type Game } from '../game'
import { Icon } from './Icons'

export function BenchmarkView({
  game,
  act,
  goDesk,
  goOrders, goShop,
}: {
  game: Game
  act: (a: Action, msg: string) => boolean
  goDesk: () => void
  goOrders: () => void
  goShop: () => void
}) {
  const [running, setRunning] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const actRef = useRef(act)
  actRef.current = act

  const order = activeOrder(game)
  const isSandbox = game.mode === 'sandbox'
  const ready = useMemo(() => canTest(game.build), [game.build])
  const missing = useMemo(() => missingSlots(game.build), [game.build])
  const liveEval = useMemo(
    () => evaluateBuild(game.build, game.thermalPaste),
    [game.build, game.thermalPaste]
  )
  const shown = game.benchmark

  useEffect(() => {
    if (!running) return
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const timer = window.setTimeout(() => {
      setRunning(false)
      actRef.current({ type: 'test' }, 'UstaBench testi tamamlandı.')
    }, reduced ? 120 : 1300)
    return () => window.clearTimeout(timer)
  }, [running])

  const cpuPart = game.build.cpu ? parts[game.build.cpu] : null
  const gpuPart = game.build.gpu ? parts[game.build.gpu] : null
  const coolerPart = game.build.cooler ? parts[game.build.cooler] : null
  const ssdPart = game.build.ssd ? parts[game.build.ssd] : null
  const casePart = game.build.case ? parts[game.build.case] : null

  const blocked = !ready || !liveEval.psuOk
  const scoreDiff = shown ? shown.score - order.minimum : null
  const bestSaleScore =
    game.sales.length > 0 ? Math.max(...game.sales.map((s) => s.score)) : null

  const wattPct =
    liveEval.psuWattage > 0
      ? Math.min(100, Math.round((liveEval.totalTdp / liveEval.psuWattage) * 100))
      : 100
  const wattHeadroom = liveEval.psuWattage - liveEval.totalTdp

  const cpuEvalItem = cpuPart ? liveEval.breakdown.find((b) => b.label === cpuPart.name) : null
  const cpuPts = cpuEvalItem?.points ?? 0
  const gpuPts = gpuPart?.points ?? 0
  const pairMaxPts = Math.max(cpuPts, gpuPts, 1)

  const readyForSale = useMemo(() => !isSandbox && checkOrderRequirements(game).met, [game, isSandbox])
  const inStock = Object.values(game.inventory).some(n => n > 0)
  const passed = scoreDiff !== null && scoreDiff >= 0
  const percentage = shown ? Math.min(100, 100 * shown.score / (isSandbox ? 15000 : order.minimum)) : 0
  const title = running ? 'Test sürüyor' : blocked ? !ready ? 'Önce montajı tamamla' : 'Güç kaynağı yetersiz'
    : !shown ? 'Bilgisayar teste hazır' : isSandbox ? 'Test tamamlandı' : readyForSale ? 'Teslimata hazır'
    : passed ? 'Puan yeterli, eksikler var' : 'Hedefe ulaşamadın'
  const hint = running ? 'İşlemci, ekran kartı ve bellek ölçülüyor.' : blocked
    ? !ready ? missing.join(', ') + ' eksik.' : (liveEval.totalTdp - liveEval.psuWattage) + ' W daha fazla güç gerekiyor.'
    : isSandbox ? 'Parçaları değiştirip yeni bir test yapabilirsin.'
    : !shown ? 'Hedefin en az ' + fmt(order.minimum) + ' puan.'
    : !passed ? fmt(Math.abs(scoreDiff!)) + ' puan daha gerekiyor.'
    : !readyForSale ? 'Sipariş ekranından kalan donanım koşullarını kontrol et.'
    : scoreDiff === 0 ? 'Tam hedef puanı aldın.' : 'Hedefi ' + fmt(scoreDiff!) + ' puan geçtin.'

  return (
    <section className="svc">
      <div className="svc-row svc-head"><h1>UstaBench</h1>
        {!isSandbox && <button className="secondary" onClick={goOrders} disabled={running}><Icon k="orders"/>Siparişi gör</button>}
      </div>
      <div className="svc-grid">
        <div className="svc-panel svc-test">
          <svg className="svc-dial" viewBox="0 0 440 250" aria-hidden="true">
            <path d="M24 222A196 196 0 0 1 416 222" fill="none" stroke="var(--line-strong)" strokeWidth="20" strokeLinecap="round"/>
            <path d="M24 222A196 196 0 0 1 416 222" pathLength="100" fill="none" stroke={shown && !running && (passed || isSandbox) ? 'var(--good)' : 'var(--cyan)'}
              strokeWidth="20" strokeLinecap="round" strokeDasharray={(percentage || 0.1) + ' 101'} className={running ? 'svc-running' : ''}/>
            {Array.from({length:41},(_,i)=><path key={i} transform={'rotate('+i*4.5+' 220 222)'} d={i%5?'M48 222h8':'M48 222h18'} stroke="var(--muted)" strokeWidth={i%5?2:3}/>)}
            <g textAnchor="middle"><text x="220" y="183" fontWeight="700" fontSize="68" fill="var(--text)">{running?'…':shown ? fmt(shown.score):'—'}</text>
            <text x="220" y="220" fontSize="20" fill="var(--text-secondary)">{isSandbox?'UstaBench puanı':'Hedef '+fmt(order.minimum)}</text></g>
          </svg>
          <h2 role="status">{title}</h2><p>{hint}</p>
          {blocked ? <button className="primary" onClick={!ready && inStock ? goDesk : goShop}>{!ready && inStock ? 'Montaja devam et' : 'Mağazaya git'} <Icon k="arrow"/></button>
            : shown && !running && !isSandbox ? <button className="primary" onClick={goOrders}>{readyForSale?'Teslimata geç':'Siparişi kontrol et'} <Icon k="arrow"/></button> : null}
          {!blocked && <button className={shown && !isSandbox ? 'secondary' : 'primary'} disabled={running} data-testid="run-bench-btn" onClick={()=>setRunning(true)}>
            <Icon k="play"/>{running?'Test sürüyor…':shown?'Yeniden test et':'Testi başlat'}</button>}
          {blocked && (!inStock || ready) && <button className="secondary" onClick={goDesk}>3D tezgâhı aç</button>}
        </div>
        <div className="svc-panel">
          <div className="svc-machine">
            <img src={rig} alt=""/>
            <div><small>{isSandbox ? 'Serbest atölye' : order.customer}</small><h2>{isSandbox ? 'Deneme sistemi' : order.purpose}</h2>
            <b className="text-accent">{isSandbox?'Serbest test':fmt(order.minimum)+' puan gerekli'}</b></div>
          </div>
          <div className="svc-pad">
            <h2>{shown && !running ? 'Test özeti' : 'Başlamadan önce'}</h2>
            <CheckLine ok={ready} title={ready?'Montaj tamamlandı':'Montaj eksik'} note={ready?'Gerekli parçalar takılı.':missing.length+' parça türü eksik.'}/>
            <CheckLine ok={!!liveEval.psuWattage && liveEval.psuOk} title={!liveEval.psuWattage?'Güç kaynağı yok':liveEval.psuOk?'Güç kaynağı yeterli':'Güç yetersiz'}
              note={liveEval.psuWattage ? liveEval.totalTdp+' W kullanım · '+liveEval.psuWattage+' W kapasite' : 'Sisteme uygun bir güç kaynağı tak.'}/>
            <CheckLine ok={!!cpuPart && !!coolerPart && !liveEval.thermalThrottled} title="İşlemci soğutması"
              note={!cpuPart?'İşlemci takılmadı.':!game.thermalPaste?'Termal macun eksik.':!coolerPart?'Soğutucu takılmadı.':liveEval.cpuTemp+' °C'+(liveEval.thermalThrottled?' · Isı nedeniyle performans düştü.':' · Yük altında')}/>
            {bestSaleScore !== null && !isSandbox && <small>En iyi teslimat · {fmt(bestSaleScore)} puan</small>}
          </div>
        </div>
      </div>
      <details className="svc-panel svc-fold" onToggle={e=>setExpanded(e.currentTarget.open)}>
        <summary>Teknik ayrıntılar ve takılı parçalar</summary>
        {expanded && <div className="bench-view">
          <p>Bu değerler oyun içi simülasyona aittir. Test öncesi puanlar tahminidir.</p>
          {liveEval.warnings.map(w=><p key={w} className="warning">{w}</p>)}
        <div className="bench-telemetry-stack">
          {/* CPU / GPU Balance & Bottleneck */}
          <div className="panel bench-subpanel">
            <div className="row">
              <h2>CPU / GPU Dengesi</h2>
              <span
                className={
                  'bench-tag ' +
                  (!cpuPart || !gpuPart
                    ? 'neutral'
                    : liveEval.bottleneck.side === 'balanced'
                    ? 'good'
                    : 'warn')
                }
              >
                {cpuPart && gpuPart ? liveEval.bottleneck.label : 'Parça Bekleniyor'}
              </span>
            </div>

            <div className="bench-compare-bars">
              <div className="bench-cbar-row">
                <span className="bench-cbar-label">CPU</span>
                <div className="bench-cbar-track" aria-hidden="true">
                  <div
                    className="bench-cbar-fill cpu"
                    style={{ width: `${cpuPart ? Math.max(8, Math.round((cpuPts / pairMaxPts) * 100)) : 0}%` }}
                  />
                </div>
                <b className="tabular-nums">{cpuPart ? fmt(cpuPts) : '—'}</b>
              </div>
              <div className="bench-cbar-row">
                <span className="bench-cbar-label">GPU</span>
                <div className="bench-cbar-track" aria-hidden="true">
                  <div
                    className="bench-cbar-fill gpu"
                    style={{ width: `${gpuPart ? Math.max(8, Math.round((gpuPts / pairMaxPts) * 100)) : 0}%` }}
                  />
                </div>
                <b className="tabular-nums">{gpuPart ? fmt(gpuPts) : '—'}</b>
              </div>
            </div>

            <p className="bench-detail-note">
              {cpuPart && gpuPart
                ? liveEval.bottleneck.detail
                : 'Darboğaz analizi için işlemci ve ekran kartı takılmalıdır.'}
            </p>
          </div>

          {/* Power & Thermal Limits */}
          <div className="panel bench-subpanel">
            <div className="row">
              <h2>Güç &amp; Termal Sınırlar</h2>
              <span className="bench-inline-mono">
                {liveEval.totalTdp} W / {liveEval.psuWattage > 0 ? `${liveEval.psuWattage} W` : 'PSU Yok'}
              </span>
            </div>

            {liveEval.psuWattage > 0 && (
              <div className="meter-block">
                <div className="meter">
                  <div
                    className={!liveEval.psuOk ? 'bad' : wattPct >= 85 ? 'warn' : ''}
                    style={{ width: `${wattPct}%` }}
                  />
                </div>
                <small className={liveEval.psuOk ? 'bench-meter-cap' : 'text-warn'}>
                  {liveEval.psuOk
                    ? `+${wattHeadroom} W güç payı (%${wattPct} yük)`
                    : `${Math.abs(wattHeadroom)} W güç açığı!`}
                </small>
              </div>
            )}

            <div className="bench-mini-stats">
              <div className="stat">
                <small>Termal Macun</small>
                <b className={!cpuPart ? '' : game.thermalPaste ? 'text-good' : 'text-warn'}>
                  {!cpuPart ? 'CPU Takılmadı' : game.thermalPaste ? 'Sürüldü' : 'Eksik (+22 °C · %12 kısılma)'}
                </b>
              </div>
              <div className="stat">
                <small>Yük Sıcaklığı (Sınır 88 °C)</small>
                <b
                  className={
                    !cpuPart || !coolerPart
                      ? ''
                      : liveEval.thermalThrottled
                      ? 'text-warn'
                      : 'text-good'
                  }
                >
                  {cpuPart && coolerPart
                    ? `${liveEval.cpuTemp} °C${liveEval.thermalThrottled ? ' · Kısılma' : ''}`
                    : '—'}
                </b>
              </div>
              <div className="stat">
                <small>Soğutma &amp; Hava Akışı</small>
                <b>
                  {coolerPart ? `${coolerPart.coolingWatt} W kapasite` : 'Soğutucu Yok'}
                  {casePart?.airflow ? ` · -${casePart.airflow} °C kasa` : ''}
                </b>
              </div>
            </div>
          </div>

          {/* Memory Topology & Storage */}
          <div className="panel bench-subpanel">
            <div className="row">
              <h2>Bellek &amp; Depolama</h2>
              <span
                className={
                  'ram-badge ' +
                  (liveEval.ram.isOptimal
                    ? 'good'
                    : liveEval.ram.isDualChannel
                    ? 'ok'
                    : liveEval.ram.stickCount > 0
                    ? 'warn'
                    : '')
                }
              >
                {liveEval.ram.label}
              </span>
            </div>

            <div className="dimm-mini-row">
              {ramSlots.map((rs) => {
                const p = game.build[rs] ? parts[game.build[rs]!] : null
                const isPrim = rs === 'ramA2' || rs === 'ramB2'
                return (
                  <div key={rs} className={'dimm-mini ' + (p ? 'filled ' : '') + (isPrim ? 'prim' : '')}>
                    <b>{rs.replace('ram', '')}</b>
                    <small>{p ? `${p.ramGb} GB` : 'Boş'}</small>
                  </div>
                )
              })}
            </div>

            <div className="bench-mini-stats">
              <div className="stat">
                <small>Bellek Bant Kazancı</small>
                <b>
                  {liveEval.ram.totalGb} GB · ×{liveEval.ram.ramMultiplier.toFixed(2)} RAM · +%
                  {Math.round(liveEval.ram.cpuBonusRatio * 100)} CPU
                </b>
              </div>
              <div className="stat">
                <small>Depolama Birimi</small>
                <b>
                  {ssdPart ? `${ssdPart.name} (+${fmt(ssdPart.points)} p)` : 'Takılmadı'}
                </b>
              </div>
            </div>
          </div>
        </div>

      {/* Bottom Row: Component Score Breakdown & Installed Hardware Matrix */}
      <div className="two-col" style={{ marginTop: 18 }}>
        <div className="panel">
          <div className="row" style={{ marginBottom: 8 }}>
            <h2>Bileşen Puan Kırılımı</h2>
            {liveEval.score > 0 && (
              <span className="bench-inline-mono">Toplam {fmt(liveEval.score)} p</span>
            )}
          </div>
          {liveEval.breakdown.length === 0 ? (
            <p className="empty">Montaj başladığında bileşen bazlı puan katkıları burada listelenir.</p>
          ) : (
            (() => {
              const maxPoints = Math.max(...liveEval.breakdown.map((x) => Math.abs(x.points)), 1)
              const totalScore = Math.max(liveEval.score, 1)
              return liveEval.breakdown.map((b, i) => {
                const pct = Math.min(100, Math.max(6, Math.round((Math.abs(b.points) / maxPoints) * 100)))
                const share = Math.round((b.points / totalScore) * 100)
                const isPenalty = b.points < 0
                return (
                  <div className="breakdown-row" key={i}>
                    <div className="row" style={{ gap: 12 }}>
                      <div>
                        <b>{b.label}</b>
                        <small style={{ display: 'block' }}>{b.detail}</small>
                      </div>
                      <div className="breakdown-pts">
                        <b className={isPenalty ? 'text-warn' : 'text-good'}>
                          {b.points >= 0 ? `+${fmt(b.points)}` : fmt(b.points)}
                        </b>
                        <small className="tabular-nums">%{share}</small>
                      </div>
                    </div>
                    <div className="breakdown-bar" aria-hidden="true">
                      <div className={isPenalty ? 'bad' : ''} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )
              })
            })()
          )}
        </div>

        <div className="panel">
          <h2>Test Kurulumu Donanım Tablosu</h2>
          <div className="bench-rig-grid">
            {slots.map((s) => {
              const installed = game.build[s] ? parts[game.build[s]!] : null
              return (
                <div className={'bench-rig-row ' + (installed ? 'filled' : 'empty-slot')} key={s}>
                  <small>{labels[s]}</small>
                  <b>{installed ? installed.name : 'Boş'}</b>
                </div>
              )
            })}
          </div>
        </div>
      </div>
        </div>}
      </details>
    </section>
  )
}

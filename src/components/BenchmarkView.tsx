import { useEffect, useMemo, useRef, useState } from 'react'
import { fmt, labels, parts, ramSlots, slots } from '../catalog'
import { activeOrder, canTest, evaluateBuild, missingSlots, type Action, type Game } from '../game'
import { isPerfOverlayEnabled, usePerfCommitCounter } from '../sceneUtils'
import { Icon } from './Icons'

export function BenchmarkView({
  game,
  act,
  goDesk,
  goOrders,
}: {
  game: Game
  act: (a: Action, msg: string) => boolean
  goDesk: () => void
  goOrders: () => void
}) {
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState(0)
  const actRef = useRef(act)
  actRef.current = act
  const perfEnabled = useMemo(isPerfOverlayEnabled, [])
  const benchCommitsRef = useRef(0)
  if (perfEnabled) benchCommitsRef.current += 1
  usePerfCommitCounter('bench')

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
    const duration = reduced ? 240 : 900
    const start = performance.now()
    let raf = 0
    let cancelled = false
    let completed = false

    const tick = (now: number) => {
      if (cancelled) return
      const pct = Math.min(100, ((now - start) / duration) * 100)
      setProgress(pct)
      if (pct < 100) {
        raf = requestAnimationFrame(tick)
      } else if (!completed) {
        completed = true
        setRunning(false)
        actRef.current({ type: 'test' }, 'UstaBench stres testi tamamlandı.')
      }
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
    }
  }, [running])

  const startTest = () => {
    if (running) return
    if (!ready || !liveEval.psuOk) {
      actRef.current({ type: 'test' }, 'UstaBench stres testi tamamlandı.')
      return
    }
    setProgress(0)
    setRunning(true)
  }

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

  const targetBarPct =
    shown && order.minimum > 0
      ? Math.min(100, Math.round((shown.score / Math.max(order.minimum * 1.25, shown.score)) * 100))
      : 0
  const targetMarkerPct =
    order.minimum > 0 && shown
      ? Math.min(96, Math.round((order.minimum / Math.max(order.minimum * 1.25, shown.score)) * 100))
      : 80

  const headerStatus = blocked
    ? { cls: 'bench-status warn', label: 'TEST ENGELLENDİ' }
    : shown !== null
    ? { cls: 'bench-status good', label: 'RESMİ SONUÇ KAYITLI' }
    : { cls: 'bench-status ready', label: 'ÖN KONTROL HAZIR' }

  return (
    <section className="bench-view">
      {perfEnabled && (
        <div className="perf-hud" data-testid="bench-perf-hud" style={{ position: 'static', marginBottom: 8 }}>
          <span>Bench Commits: <b>{benchCommitsRef.current}</b></span>
        </div>
      )}
      <div className="section-title bench-head">
        <div className="bench-head-left">
          <h1>UstaBench</h1>
          <span className={headerStatus.cls}>{headerStatus.label}</span>
        </div>
        <div className="bench-head-meta">
          {!isSandbox ? (
            <span className="pill">
              Sipariş Hedefi: <b className="tabular-nums">{fmt(order.minimum)}</b> puan
            </span>
          ) : (
            <span className="mode-tag sandbox">SERBEST TEST</span>
          )}
          {!isSandbox && bestSaleScore !== null && (
            <span className="bench-ref-tag">
              En İyi Teslimat: <b className="tabular-nums">{fmt(bestSaleScore)}</b>
            </span>
          )}
        </div>
      </div>

      <div className="bench-hero-grid">
        {/* Left: Official Score & Benchmark Execution Console */}
        <div className="panel bench-score-panel">
          <div className="bench-console-top">
            <span className="spec-label">
              {running
                ? 'STRES TESTİ ÇALIŞIYOR'
                : shown !== null
                ? 'RESMİ USTABENCH PUANI'
                : blocked
                ? 'ÖN KONTROL BAŞARISIZ'
                : 'ÖN KONTROL · KAYITLI TEST YOK'}
            </span>
            <Icon k="bench" size={20} />
          </div>

          <div className="bench-score-readout">
            <strong className={blocked ? 'is-blocked' : shown ? 'is-scored' : ''}>
              {running
                ? fmt(Math.round((liveEval.score * progress) / 100))
                : shown
                ? fmt(shown.score)
                : '—'}
            </strong>
            <div className="bench-score-sub">
              {running ? (
                <span>Tahmini puan hesaplanıyor · %{Math.round(progress)}</span>
              ) : shown ? (
                <>
                  <span>
                    RAM: <b>{shown.ram.label}</b> · Yük: <b className="tabular-nums">{shown.cpuTemp} °C</b>
                  </span>
                  {!isSandbox && scoreDiff !== null && (
                    <span className={scoreDiff >= 0 ? 'text-good' : 'text-warn'}>
                      {scoreDiff >= 0
                        ? `Sipariş hedefinin +${fmt(scoreDiff)} puan üzerinde`
                        : `Sipariş hedefine ${fmt(Math.abs(scoreDiff))} puan eksik`}
                    </span>
                  )}
                </>
              ) : (
                <span>
                  {blocked
                    ? !ready
                      ? `Eksik donanım (${missing.length} yuva): ${missing.join(', ')}`
                      : `PSU kapasitesi aşıldı (${liveEval.totalTdp} W yük / ${liveEval.psuWattage} W PSU)`
                    : `Kurulum doğrulandı (${liveEval.totalTdp} W yük). Resmi puanı kaydetmek için testi başlat.`}
                </span>
              )}
            </div>
          </div>

          {running && (
            <div className="bench-progress-wrap">
              <div
                className="bench-progress"
                role="progressbar"
                aria-label="UstaBench stres testi ilerlemesi"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress)}
              >
                <div style={{ width: `${progress}%` }} />
              </div>
              <small>CPU, Çift Kanal Bellek, GPU ve Termal Yük Test Ediliyor... %{Math.round(progress)}</small>
            </div>
          )}

          {!running && shown && !isSandbox && (
            <div className="bench-target-meter">
              <div className="bench-target-head">
                <small>Hedef Karşılaştırması ({fmt(order.minimum)} min.)</small>
                <b className={scoreDiff! >= 0 ? 'text-good' : 'text-warn'}>
                  {scoreDiff! >= 0 ? `+${fmt(scoreDiff!)} puan` : `-${fmt(Math.abs(scoreDiff!))} puan`}
                </b>
              </div>
              <div className="bench-target-track">
                <div
                  className={'bench-target-fill ' + (scoreDiff! >= 0 ? 'good' : 'warn')}
                  style={{ width: `${targetBarPct}%` }}
                />
                <span
                  className="bench-target-marker"
                  style={{ left: `${targetMarkerPct}%` }}
                  title={`Hedef: ${fmt(order.minimum)}`}
                />
              </div>
            </div>
          )}

          {blocked && (
            <div className="bench-blocked-box" role="alert">
              <Icon k="alert" size={16} />
              <div>
                <strong>{!ready ? 'Test Başlatılamıyor — Eksik Parça' : 'Test Başlatılamıyor — Yetersiz PSU'}</strong>
                <span>
                  {!ready
                    ? `Eksik yuvaları 3D Tezgâh’ta tamamla: ${missing.join(', ')}.`
                    : `Toplam yük (${liveEval.totalTdp} W), PSU kapasitesini (${liveEval.psuWattage} W) aşıyor.`}
                </span>
              </div>
            </div>
          )}

          <div className="actions bench-actions">
            <button
              type="button"
              className="primary"
              data-testid="run-bench-btn"
              disabled={running || blocked}
              title={
                !ready
                  ? `Eksik parçalar: ${missing.join(', ')}`
                  : !liveEval.psuOk
                  ? 'Güç kaynağı kapasitesi yetersiz'
                  : undefined
              }
              onClick={startTest}
            >
              <Icon k="bench" size={16} />
              {running ? 'Test Çalışıyor...' : shown ? 'Testi Yeniden Çalıştır' : 'Testi çalıştır'}
            </button>

            {blocked ? (
              <button type="button" className="primary" disabled={running} onClick={goDesk}>
                3D Tezgâha Dön <Icon k="arrow" size={15} />
              </button>
            ) : shown && !isSandbox ? (
              <>
                <button type="button" className="primary" disabled={running} onClick={goOrders}>
                  Siparişi Aç <Icon k="arrow" size={15} />
                </button>
                <button type="button" className="secondary" disabled={running} onClick={goDesk}>
                  3D Tezgâh
                </button>
              </>
            ) : (
              <button type="button" className="secondary" disabled={running} onClick={goDesk}>
                3D Tezgâha Dön
              </button>
            )}
          </div>

          {liveEval.warnings.length > 0 && (
            <div className="warn-list">
              {liveEval.warnings.map((w, idx) => (
                <p key={idx} className="warning">
                  {w}
                </p>
              ))}
            </div>
          )}

          <small className="sim-disclaimer">
            Simülasyon notu: UstaBench puanları ve sıcaklık değerleri oyun içi deterministik donanım modelidir; gerçek laboratuvar ölçümlerini temsil etmez.
          </small>
        </div>

        {/* Right: Genuine Hardware Telemetry Stack */}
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
    </section>
  )
}

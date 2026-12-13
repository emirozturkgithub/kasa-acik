import { CheckLine, JobArt, Portrait } from './ServiceArt'
import { useEffect, useState } from 'react'
import { fmt, labels, money, parts, slots } from '../catalog'
import {
  activeOrder,
  buildCost,
  canRescue,
  checkOrderRequirements,
  getShopLevel,
  canTest, evaluateBuild,
  totalAssets,
  type Action,
  type Game,
  type Order,
} from '../game'
import { Icon } from './Icons'
import { Modal } from './Modal'

export function OrdersView({
  game,
  act,
  goShop, goBench,
  goDesk,
}: {
  game: Game
  act: (a: Action, msg: string) => boolean
  goShop: () => void
  goBench: () => void
  goDesk: () => void
}) {
  const [expandedSaleKey, setExpandedSaleKey] = useState<string | null>(null)
  const [confirmLossSale, setConfirmLossSale] = useState(false)
  const [confirmRefreshOffers, setConfirmRefreshOffers] = useState(false)
  const [saleReceipt, setSaleReceipt] = useState<{
    order: Order
    score: number
    cost: number
    profit: number
    prevLevel: ReturnType<typeof getShopLevel>
    nextLevel: ReturnType<typeof getShopLevel>
  } | null>(null)

  const isSandbox = game.mode === 'sandbox'
  const order = activeOrder(game)
  const cost = buildCost(game.build)
  const profit = order.budget - cost
  const reqCheck = checkOrderRequirements(game)
  const complete = canTest(game.build)
  const needsTest = complete && !game.benchmark && evaluateBuild(game.build, game.thermalPaste).psuOk
  const hasStock = Object.values(game.inventory).some(n=>n>0)
  const [historyOpen, setHistoryOpen] = useState(false)
  const hasActiveParts =
    Object.keys(game.build).length > 0 || Object.values(game.inventory).some((q) => q > 0)

  useEffect(() => {
    setConfirmLossSale(false)
  }, [order.id, profit, reqCheck.met])

  useEffect(() => {
    if (!hasActiveParts) setConfirmRefreshOffers(false)
  }, [hasActiveParts])

  const executeSale = () => {
    const prevLevel = getShopLevel(game.reputation)
    const nextLevel = getShopLevel(game.reputation + 1)
    const snapOrder = order
    const snapScore = game.benchmark?.score ?? 0
    const snapCost = cost
    const snapProfit = profit
    if (
      act(
        { type: 'sell' },
        'Bilgisayar müşteriye teslim edildi! Ödeme alındı ve yeni teklif geldi.'
      )
    ) {
      setConfirmLossSale(false)
      setSaleReceipt({
        order: snapOrder,
        score: snapScore,
        cost: snapCost,
        profit: snapProfit,
        prevLevel,
        nextLevel,
      })
    }
  }

  const totalRevenue = game.sales.reduce((sum, s) => sum + s.order.budget, 0)
  const totalProfit = game.sales.reduce((sum, s) => sum + s.profit, 0)

  if (isSandbox) {
    return (
      <section className="orders-view">
        <div className="section-title">
          <h1>Sandbox Sipariş Masası</h1>
          <span className="mode-tag sandbox">SERBEST ATÖLYE</span>
        </div>
        <div className="panel">
          <h2>Sandbox Modunda Müşteri Kısıtlaması Yok</h2>
          <p style={{ marginTop: 10 }}>
            Sınırsız modda dilediğin donanımları bir araya getirebilir, farklı RAM kanal dizilimlerini ve
            soğutucuları deneyip UstaBench rekorları kırabilirsin. Kariyer iş emirleri almak için üst
            menüden giriş ekranına dönüp <b>Kariyer</b> modunu seçebilirsin.
          </p>
          <div className="actions">
            <button type="button" className="primary" onClick={goDesk}>
              3D Tezgâha Dön
            </button>
            <button type="button" className="secondary" onClick={goBench}>
              UstaBench Testine Git
            </button>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="orders-view">
      <div className="svc">
        <div className="svc-row svc-head">
          <h1>Siparişler</h1>
          <button className="secondary" onClick={()=>setHistoryOpen(true)}><Icon k="clock"/>Teslimatlarım ({game.sales.length})</button>
        </div>
        <div className="svc-orders">
          <div className="svc-offers">
            {game.offers.map(offer => (
              <button key={offer.id} className="svc-choice" aria-pressed={order.id===offer.id}
                onClick={() => {
                  if (order.id !== offer.id) act({type:'selectOffer',orderId:offer.id}, offer.customer + ' seçildi.')
                  if (window.matchMedia('(max-width:860px)').matches) {
                    document.getElementById('job-detail')?.scrollIntoView({block:'start'})
                  }
                }}>
                <Portrait order={offer}/>
                <div><b>{offer.customer}</b><small>{offer.purpose}</small><strong>{money(offer.budget)}</strong></div>
                <Icon k={order.id===offer.id?'check':'chevronRight'} size={22}/>
              </button>
            ))}
          {confirmRefreshOffers ? (
            <div className="confirm-box" role="group" aria-label="Teklif yenileme onayı">
              <span>Mevcut teklifler değiştirilsin mi?</span>
              <button
                type="button"
                className="danger"
                data-testid="confirm-refresh-offers"
                onClick={() => {
                  setConfirmRefreshOffers(false)
                  act({ type: 'refreshOffers' }, 'Yeni müşteri teklifleri masaya geldi.')
                }}
              >
                Evet, Yenile
              </button>
              <button type="button" className="subtle" onClick={() => setConfirmRefreshOffers(false)}>
                Vazgeç
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="secondary"
              data-testid="refresh-offers-btn"
              onClick={() => {
                if (hasActiveParts) {
                  setConfirmRefreshOffers(true)
                } else {
                  act({ type: 'refreshOffers' }, 'Yeni müşteri teklifleri masaya geldi.')
                }
              }}
            >
              <Icon k="rotateCw" size={14} /> Teklifleri Yenile
            </button>
          )}
      {canRescue(game) && (
        <div className="panel rescue-panel">
          <div>
            <h2>Acil İşletme Kredisi Mevcut</h2>
            <small>
              Toplam varlığın ({money(totalAssets(game))}) temel bir sistem toplamak için sınırın altında kaldı.
              Atölyeni ayakta tutmak için tek seferlik destek alabilirsin.
            </small>
          </div>
          <button
            type="button"
            className="primary"
            onClick={() => act({ type: 'rescue' }, '+18.000 ₺ kurtarma desteği bakiyeye eklendi!')}
          >
            +18.000 ₺ Destek Al
          </button>
        </div>
      )}

          </div>
          <section id="job-detail" className="svc-panel">
            <div className="svc-brief">
              <JobArt order={order}/>
              <b>{order.customer} · #{String(order.id).padStart(4,'0')}</b>
              <h2>{order.purpose}</h2>
              <p>“{order.note}”</p>
            </div>
            <div className="svc-pad">
              <div className="svc-values">
                <div><small>Ödeme</small><b>{money(order.budget)}</b></div>
                <div><small>Parça maliyeti</small><b>{money(cost)}</b></div>
                <div><small>{complete ? (profit < 0 ? 'Zarar' : 'Kâr') : 'Kalan bütçe'}</small><b className={profit<0?'text-warn':'text-good'}>{money(profit)}</b></div>
              </div>
              <h2>Teslimat koşulları</h2>
              {reqCheck.checks.map(c=><CheckLine key={c.label} ok={c.ok} title={c.label} note={c.detail}/>)}
          {cost > 0 && profit < 0 && (
            <p className="warning" style={{ marginTop: 10 }}>
              Zarar uyarısı: Takılı parçaların maliyeti müşteri bütçesini aşıyor. Bu teslimatta{' '}
              <b>{money(Math.abs(profit))}</b> zarar edeceksin! Daha uygun parça veya daha yüksek bütçeli bir iş emri seçebilirsin.
            </p>
          )}

          {confirmLossSale && reqCheck.met && profit < 0 && (
            <div className="confirm-box" style={{ marginTop: 10 }} role="group" aria-label="Zararına satış onayı">
              <span>
                Bu teslimat <b>{money(Math.abs(profit))}</b> zarar ettirecek. Yine de satılsın mı?
              </span>
              <button
                type="button"
                className="danger"
                data-testid="confirm-loss-sell-btn"
                onClick={executeSale}
              >
                Zararına Sat
              </button>
              <button type="button" className="subtle" onClick={() => setConfirmLossSale(false)}>
                Vazgeç
              </button>
            </div>
          )}

              <div className="svc-actions">
                {reqCheck.met ? <button className="primary" data-testid="sell-pc-btn" disabled={confirmLossSale} onClick={() => profit<0 ? setConfirmLossSale(true) : executeSale()}>
                  <Icon k="check"/>Bilgisayarı teslim et
                </button> : needsTest ? <button className="primary" onClick={goBench}>UstaBench’e git <Icon k="arrow"/></button>
                  : <button className="primary" onClick={hasStock ? goDesk : goShop}>{hasStock ? 'Montaja devam et' : 'Mağazaya git'} <Icon k="arrow"/></button>}
                {!reqCheck.met && <button className="secondary" onClick={!needsTest && hasStock ? goShop : goDesk}>{!needsTest && hasStock ? 'Mağaza' : '3D Tezgâh'}</button>}
              </div>
            </div>
          </section>
        </div>
      </div>
      <Modal open={historyOpen} onClose={()=>setHistoryOpen(false)} labelledBy="history-title" cardClassName="modal-card wide">
        <div className="svc-row"><h2 id="history-title">Teslimatlarım</h2><button className="secondary" onClick={()=>setHistoryOpen(false)}>Kapat</button></div>
          <div className="row" style={{ marginBottom: 6 }}>

            {game.sales.length > 0 && (
              <small className="tabular-nums">
                Ciro: <b>{money(totalRevenue)}</b> · Kâr:{' '}
                <b className={totalProfit < 0 ? 'text-warn' : 'text-good'}>
                  {totalProfit >= 0 ? `+${money(totalProfit)}` : money(totalProfit)}
                </b>
              </small>
            )}
          </div>

          {game.sales.length === 0 ? (
            <div className="orders-empty-ledger">
              <p className="empty">
                Henüz tamamlanmış teslimat yok. Aktif iş emrine uygun kasayı 3D Tezgâh’ta toplayıp UstaBench’ten geçirdikten sonra satış kayıtları burada tutulur.
              </p>
              <button type="button" className="subtle" onClick={goDesk}>
                3D Tezgâha Git <Icon k="arrow" size={14} />
              </button>
            </div>
          ) : (
            game.sales.map((s, idx) => {
              const saleKey = `${s.order.id}-${s.score}-${s.cost}-${idx}`
              const isOpen = expandedSaleKey === saleKey
              return (
                <div className="sale" key={saleKey}>
                  <div className="row">
                    <span className="serial">#{String(s.order.id).padStart(4, '0')} · {s.order.customer}</span>
                    <span className={s.profit >= 0 ? 'profit-pill good' : 'profit-pill bad'}>
                      {s.profit >= 0 ? `+${money(s.profit)} kâr` : `${money(s.profit)} zarar`}
                    </span>
                  </div>
                  <small className="tabular-nums">
                    {s.order.purpose} · {fmt(s.score)} puan · Maliyet: {money(s.cost)}
                  </small>
                  <div className="row">
                    <strong className="tabular-nums">{money(s.order.budget)}</strong>
                    <button
                      type="button"
                      className="subtle"
                      aria-expanded={isOpen}
                      onClick={() => setExpandedSaleKey(isOpen ? null : saleKey)}
                    >
                      {isOpen ? 'Parçaları Gizle' : 'Parçaları Gör'}
                    </button>
                  </div>
                  {isOpen && (
                    <div className="sale-parts">
                      {slots
                        .filter((sl) => s.build[sl])
                        .map((sl) => (
                          <div key={sl}>
                            <small>{labels[sl]}</small>
                            <span>{parts[s.build[sl]!]?.name}</span>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              )
            })
          )}
      </Modal>

      <Modal
        open={Boolean(saleReceipt)}
        onClose={() => setSaleReceipt(null)}
        labelledBy="receipt-title"
        cardClassName="modal-card sale-receipt-modal"
        cardTestId="sale-summary-modal"
      >
        {saleReceipt && (
          <>
            <div className="modal-head">
              <div className="bios-title-wrap">
                <span className="live">
                  <i /> TESLİMAT TAMAMLANDI · #{String(saleReceipt.order.id).padStart(4, '0')}
                </span>
                <h2 id="receipt-title">Teslimat &amp; Kâr Özeti</h2>
              </div>
              <button
                type="button"
                className="close-btn"
                aria-label="Kapat"
                onClick={() => setSaleReceipt(null)}
              >
                <Icon k="close" size={16} />
              </button>
            </div>

            {saleReceipt.nextLevel.level > saleReceipt.prevLevel.level && (
              <div className="level-up-banner">
                <Icon k="star" size={16} />
                <span>
                  Seviye Atladın! Yeni atölye unvanı:{' '}
                  <b>Sv.{saleReceipt.nextLevel.level} {saleReceipt.nextLevel.name}</b>
                </span>
              </div>
            )}

            <div className="stat">
              <small>Müşteri &amp; Amaç</small>
              <b>{saleReceipt.order.customer} · {saleReceipt.order.purpose}</b>
            </div>
            <div className="stat">
              <small>UstaBench Sonucu</small>
              <b className="text-good tabular-nums">
                {fmt(saleReceipt.score)} / min {fmt(saleReceipt.order.minimum)} puan
              </b>
            </div>
            <div className="stat">
              <small>Parça Maliyeti</small>
              <b className="tabular-nums">{money(saleReceipt.cost)}</b>
            </div>
            <div className="stat">
              <small>Müşteri Ödemesi</small>
              <b className="tabular-nums">{money(saleReceipt.order.budget)}</b>
            </div>
            <div className="stat">
              <small>Net Kâr / Zarar</small>
              <b className={'tabular-nums ' + (saleReceipt.profit >= 0 ? 'text-good' : 'text-warn')}>
                {saleReceipt.profit >= 0 ? `+${money(saleReceipt.profit)}` : money(saleReceipt.profit)}
              </b>
            </div>

            <div className="modal-foot">
              <button type="button" className="primary" onClick={() => setSaleReceipt(null)}>
                Yeni İş Emrine Geç <Icon k="arrow" size={15} />
              </button>
            </div>
          </>
        )}
      </Modal>
    </section>
  )
}

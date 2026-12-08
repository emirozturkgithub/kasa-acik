import { useEffect, useState } from 'react'
import { fmt, labels, money, parts, slots } from '../catalog'
import {
  activeOrder,
  buildCost,
  canRescue,
  checkOrderRequirements,
  getShopLevel,
  totalAssets,
  type Action,
  type Game,
  type Order,
} from '../game'
import { Icon } from './Icons'
import { Modal } from './Modal'

function offerRequirementTags(offer: Order): string[] {
  const tags: string[] = [`UstaBench ≥ ${fmt(offer.minimum)}`]
  const r = offer.requirements
  if (r.requireDualChannel) tags.push('Çift Kanal RAM')
  if (r.minRamGb) tags.push(`Min ${r.minRamGb} GB RAM`)
  if (r.gpuBrand) tags.push(`${r.gpuBrand} GPU`)
  if (r.minStorageGb) {
    tags.push(
      `Min ${r.minStorageGb >= 1000 ? `${r.minStorageGb / 1000} TB` : `${r.minStorageGb} GB`} SSD`
    )
  }
  if (r.requireLiquidCooling) tags.push('Sıvı Soğutma')
  return tags
}

export function OrdersView({
  game,
  act,
  goBench,
  goDesk,
}: {
  game: Game
  act: (a: Action, msg: string) => boolean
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
  const missingReqCount = reqCheck.checks.filter((c) => !c.ok).length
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
      <div className="section-title orders-head">
        <div className="orders-head-left">
          <h1>İş Emirleri &amp; Teslimat</h1>
          <span className="orders-tally">
            <b className="tabular-nums">{game.sales.length}</b> teslimat
            {game.sales.length > 0 && (
              <>
                {' · '}Net:{' '}
                <b className={'tabular-nums ' + (totalProfit < 0 ? 'text-warn' : 'text-good')}>
                  {totalProfit >= 0 ? `+${money(totalProfit)}` : money(totalProfit)}
                </b>
              </>
            )}
          </span>
        </div>

        <div className="row">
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
        </div>
      </div>

      {/* 3 Selectable Technical Work Orders */}
      <div className="offers-grid">
        {game.offers.map((offer) => {
          const isSelected = offer.id === order.id
          const offerNet = offer.budget - cost
          const reqTags = offerRequirementTags(offer)
          return (
            <button
              key={offer.id}
              type="button"
              aria-pressed={isSelected}
              className={'offer-card ' + (isSelected ? 'selected' : '')}
              onClick={() => act({ type: 'selectOffer', orderId: offer.id }, `#${offer.id} numaralı sipariş seçildi.`)}
            >
              <div className="row">
                <span className="serial">İŞ EMRİ #{String(offer.id).padStart(4, '0')}</span>
                <span className={'offer-badge ' + (isSelected ? 'active' : '')}>
                  {isSelected && <Icon k="check" size={12} />}
                  {isSelected ? 'Aktif' : 'Seç'}
                </span>
              </div>

              <div className="offer-title-block">
                <strong>{offer.customer}</strong>
                <span className="offer-purpose">{offer.purpose}</span>
              </div>

              <div className="offer-req-tags" aria-label="İş emri teknik koşulları">
                {reqTags.map((tag, i) => (
                  <span key={i} className="offer-req-tag">
                    {tag}
                  </span>
                ))}
              </div>

              <div className="offer-nums">
                <span>
                  Bütçe: <b className="tabular-nums">{money(offer.budget)}</b>
                </span>
                {cost > 0 ? (
                  <span>
                    Net:{' '}
                    <b className={'tabular-nums ' + (offerNet < 0 ? 'text-warn' : 'text-good')}>
                      {offerNet >= 0 ? `+${money(offerNet)}` : money(offerNet)}
                    </b>
                  </span>
                ) : (
                  <span>
                    Min: <b className="tabular-nums">{fmt(offer.minimum)} p</b>
                  </span>
                )}
              </div>

              <small className="offer-note">{offer.note}</small>
            </button>
          )
        })}
      </div>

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

      <div className="two-col" style={{ marginTop: 16 }}>
        {/* Left: Active Work Order Inspection & Delivery */}
        <div className="panel delivery">
          <div className="row delivery-head">
            <div>
              <h2>
                Teslimat Dosyası · #{String(order.id).padStart(4, '0')} ({order.customer})
              </h2>
              <small>{order.purpose} — {order.note}</small>
            </div>
            <span className={'delivery-ready-pill ' + (reqCheck.met ? 'ok' : 'pending')}>
              {reqCheck.met ? 'TESLİMATA HAZIR' : `${missingReqCount} KOŞUL EKSİK`}
            </span>
          </div>

          {/* Immediate 3-Column Financial Summary */}
          <div className="order-ledger" aria-label="Teslimat finans özeti">
            <div>
              <small>Müşteri Ödemesi</small>
              <b className="tabular-nums">{money(order.budget)}</b>
            </div>
            <div>
              <small>Montaj Maliyeti</small>
              <b className="tabular-nums">{money(cost)}</b>
            </div>
            <div>
              <small>{cost === 0 ? 'Tahmini Net (Montaj Yok)' : profit < 0 ? 'Tahmini Zarar' : 'Tahmini Net Kâr'}</small>
              <b
                className={
                  'tabular-nums ' + (cost === 0 ? '' : profit < 0 ? 'text-warn' : 'text-good')
                }
              >
                {profit >= 0 ? `+${money(profit)}` : money(profit)}
              </b>
            </div>
          </div>

          <div className="req-list">
            {reqCheck.checks.map((c, idx) => (
              <div className={'req-row ' + (c.ok ? 'ok' : 'no')} key={idx}>
                <span className="req-label">
                  <Icon k={c.ok ? 'check' : 'alert'} size={14} />
                  <span>{c.label}</span>
                </span>
                <small className="tabular-nums">{c.detail}</small>
              </div>
            ))}
          </div>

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

          <div className="actions">
            <button
              type="button"
              className="primary"
              data-testid="sell-pc-btn"
              disabled={!reqCheck.met}
              title={!reqCheck.met ? 'Teslimat için önce yukarıdaki sipariş koşullarını tamamla' : undefined}
              onClick={() => {
                if (!reqCheck.met) return
                if (profit < 0) {
                  setConfirmLossSale(true)
                  return
                }
                executeSale()
              }}
            >
              Müşteriye sat <Icon k="arrow" size={16} />
            </button>
            <button type="button" className={reqCheck.met ? 'secondary' : 'primary'} onClick={goBench}>
              UstaBench Testi
            </button>
            <button type="button" className="subtle" onClick={goDesk}>
              3D Tezgâh
            </button>
          </div>
        </div>

        {/* Right: Delivery & Accounting Ledger */}
        <div className="panel">
          <div className="row" style={{ marginBottom: 6 }}>
            <h2>Teslimat Kayıtları</h2>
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
        </div>
      </div>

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

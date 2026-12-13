import { useMemo, useState } from 'react'
import {
  catalog,
  categories,
  categoryLabels,
  fmt,
  money,
  parts,
  slots,
  type Part,
  type PartCategory,
} from '../catalog'
import {
  activeOrder, performanceRules,
  buildCost,
  evaluateOrderChecklist,
  getEffectiveCompatibility,
  type Action,
  type CompatibilityResult,
  type Game,
  type Order,
} from '../game'
import { CatalogBook, picture } from './CatalogBook'
import { Modal } from './Modal'

const normalize = (s: string) => s.toLocaleLowerCase('tr').replaceAll('ı', 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const featured = ['rtx4060', 'r5', 'h5', 'd4_16', 'b550', 'ak620']
const ordered = [...featured.map(id => parts[id]).filter(Boolean), ...catalog.filter(p => !featured.includes(p.id))]
const searchText = new Map(catalog.map(p => [p.id, normalize([p.name, p.spec, p.brand, p.socket, p.ddr, p.slot, categoryLabels[p.slot]].join(' '))]))
const explains: Record<PartCategory, string> = {
  case: 'Parçaları bir arada tutar ve hava akışını sağlar.',
  board: 'Tüm parçaları birbirine bağlar.',
  cpu: 'Programların verdiği komutları işler.',
  ram: 'Açık programların o anda kullandığı bilgileri tutar.',
  gpu: 'Ekran kartının grafik işlemcisi (GPU), çok sayıda hesabı aynı anda yapar. Oyunlarda ışığı, gölgeleri ve dokuları işler. Video düzenlerken efektleri ve dışa aktarmayı hızlandırabilir.',
  cooler: 'İşlemcinin aşırı ısınmasını önler.',
  ssd: 'Dosyaları ve oyunları saklar.',
  psu: 'Parçalara elektrik sağlar.',
}

import { Icon } from './Icons'

type SortKey = 'default' | 'price-asc' | 'price-desc' | 'points-desc' | 'value-desc'

function matchesOrderReq(p: Part, order: Order, rules: ReturnType<typeof performanceRules>): boolean {
  const req = order.requirements
  if (p.slot === 'gpu' || p.slot === 'cpu') return rules.some(rule => rule.accepts(p))
  if (req.requireLiquidCooling && p.slot === 'cooler' && Boolean(p.isLiquid)) return true
  if (req.minStorageGb && p.slot === 'ssd' && (p.storageGb ?? 0) >= req.minStorageGb) return true
  if ((req.requireDualChannel || req.minRamGb) && p.slot === 'ram') return (p.ramGb ?? 0) * 4 >= (req.minRamGb ?? 0)
  return false
}

function formatPowerLabel(p: Part): string {
  if (p.wattage) return `${p.wattage} W PSU`
  if (p.coolingWatt) return `${p.coolingWatt} W soğutma`
  if (p.tdp > 0) return `${p.tdp} W TDP`
  return 'Düşük güç'
}

export function ShopView({
  game,
  act,
  cart, setCart, goDesk,
}: {
  game: Game
  act: (a: Action, msg: string) => boolean
  cart: Record<string, number>
  setCart: (items: Record<string, number>) => void
  goDesk: () => void
}) {
  const [filter, setFilter] = useState<PartCategory | ''>('')
  const [query, setQuery] = useState('')
  const [onlyCompatible, setOnlyCompatible] = useState(false)
  const [sortBy, setSortBy] = useState<SortKey>('default')
  const [compareIds, setCompareIds] = useState<string[]>([])
  const [invOpen, setInvOpen] = useState(false)

  const [detail, setDetail] = useState<Part | null>(null)
  const [showOrder, setShowOrder] = useState(false)
  const [basket, setBasket] = useState(false)
  const isSandbox = game.mode === 'sandbox'
  const order = activeOrder(game)
  const rules = useMemo(() => performanceRules(order.requirements), [order])

  const invEntries = useMemo(
    () =>
      Object.entries(game.inventory)
        .filter(([, q]) => q > 0)
        .map(([id, qty]) => ({ part: parts[id], qty }))
        .filter((x): x is { part: Part; qty: number } => Boolean(x.part)),
    [game.inventory]
  )

  const inventoryCount = useMemo(() => invEntries.reduce((sum, x) => sum + x.qty, 0), [invEntries])
  const inventoryValue = useMemo(() => invEntries.reduce((sum, x) => sum + x.part.price * x.qty, 0), [invEntries])
  const currentBuildCost = useMemo(() => buildCost(game.build), [game.build])
  const projectedProfit = order.budget - currentBuildCost

  const mountedCounts = useMemo(() => {
    const map: Record<string, number> = {}
    for (const s of slots) {
      const id = game.build[s]
      if (id) map[id] = (map[id] ?? 0) + 1
    }
    return map
  }, [game.build])

  const categoryStatus = useMemo(() => {
    const ownedByCat: Partial<Record<PartCategory, boolean>> = {}
    const mountedByCat: Partial<Record<PartCategory, boolean>> = {}
    for (const s of slots) {
      const id = game.build[s]
      if (id && parts[id]) mountedByCat[parts[id]!.slot] = true
    }
    for (const entry of invEntries) {
      ownedByCat[entry.part.slot] = true
    }
    const counts: Record<string, number> = { '': catalog.length }
    for (const cat of categories) {
      counts[cat] = catalog.filter((p) => p.slot === cat).length
    }
    return { ownedByCat, mountedByCat, counts }
  }, [game.build, invEntries])

  const orderChecklist = useMemo(() => {
    if (isSandbox) return []
    return evaluateOrderChecklist(game, order)
  }, [isSandbox, game, order])

  const compatMap = useMemo(() => {
    const map: Record<string, CompatibilityResult> = {}
    for (const p of catalog) {
      map[p.id] = getEffectiveCompatibility(game.build, game.inventory, p)
    }
    return map
  }, [game.build, game.inventory])

  const filteredParts = useMemo(() => {
    const words = normalize(query.trim()).split(/\s+/)
    const list = ordered.filter(p =>
      (!filter || p.slot === filter) &&
      (!onlyCompatible || compatMap[p.id]?.ok) &&
      words.every(word => searchText.get(p.id)?.includes(word))
    )
    if (sortBy === 'price-asc') return [...list].sort((a, b) => a.price - b.price)
    if (sortBy === 'price-desc') return [...list].sort((a, b) => b.price - a.price)
    if (sortBy === 'points-desc') return [...list].sort((a, b) => b.points - a.points)
    if (sortBy === 'value-desc') {
      return [...list].sort((a, b) => b.points / Math.max(b.price, 1) - a.points / Math.max(a.price, 1))
    }
    return list
  }, [filter, query, onlyCompatible, sortBy, compatMap])

  const compareParts = useMemo(
    () => compareIds.map((id) => parts[id]).filter((p): p is Part => Boolean(p)),
    [compareIds]
  )

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id)
      if (prev.length >= 2) return [prev[1], id]
      return [...prev, id]
    })
  }

  const hasActiveFilters = Boolean(filter || query.trim() || onlyCompatible || sortBy !== 'default')

  const clearFilters = () => {
    setFilter('')
    setQuery('')
    setOnlyCompatible(false)
    setSortBy('default')
  }

  const lines = Object.entries(cart)
  const count = lines.reduce((n, [, qty]) => n + qty, 0)
  const total = isSandbox ? 0 : lines.reduce((n, [id, qty]) => n + parts[id].price * qty, 0)
  function change(id: string, qty: number) {
    const next = { ...cart }
    if (qty <= 0) delete next[id]
    else next[id] = Math.min(4, qty)
    setCart(next)
  }
  function checkout() {
    if (act({ type: 'checkout', items: cart }, count + ' parça envantere eklendi.')) {
      setCart({})
      setBasket(false)
    }
  }
  function status(p: Part) {
    const tags = []
    if (!compatMap[p.id].ok) tags.push('Uyumsuz')
    else if (!isSandbox && matchesOrderReq(p, order, rules)) tags.push(p.slot === 'ram' && order.requirements.minRamGb && (p.ramGb ?? 0) < order.requirements.minRamGb ? 'Birden fazla gerekli' : 'Siparişe uygun')
    else if (!isSandbox && rules.some(rule => rule.cat === p.slot)) tags.push('Şartı karşılamıyor')
    if (mountedCounts[p.id]) tags.push('Takılı')
    if (game.inventory[p.id]) tags.push('Stok ×' + game.inventory[p.id])
    return tags.length ? ' · ' + tags.join(' · ') : ''
  }

  return (
    <section className="shop-shell book-shop">
      <div className="section-title shop-head">
        <div>
          <h1>Parça kataloğu</h1>
          <p className="shop-subtitle">
            {isSandbox
              ? 'Serbest atölye · Tüm parçalar ücretsiz'
              : `${filteredParts.length} / ${catalog.length} donanım gösteriliyor`}
          </p>
        </div>
        <div className="shop-head-actions">
          {inventoryCount > 0 && (
            <button
              type="button"
              className={'secondary ' + (invOpen ? 'is-toggled' : '')}
              aria-expanded={invOpen}
              data-testid="shop-inventory-toggle"
              onClick={() => setInvOpen((v) => !v)}
            >
              <Icon k="box" size={16} />
              <span>Envanter ({inventoryCount})</span>
            </button>
          )}
          {!isSandbox && <button className="secondary" aria-expanded={showOrder} onClick={() => setShowOrder(!showOrder)}>Sipariş bilgisi</button>}
          <button type="button" className="primary" onClick={() => setBasket(true)}>Sepetim ({count})</button>
          <button type="button" className="secondary" onClick={goDesk}>
            <span>3D Tezgâh</span>
            <Icon k="arrow" size={16} />
          </button>
        </div>
      </div>

      {!isSandbox && showOrder && (
        <div className="context-bar">
          <div className="context-bar-lead">
            <div className="row" style={{ gap: 8, justifyContent: 'flex-start', flexWrap: 'wrap' }}>
              <span className="serial">#{String(order.id).padStart(4, '0')}</span>
              <b>{order.purpose}</b>
              <small>· {order.customer}</small>
            </div>
            <small>{order.note}</small>
            <div className="shop-req-chips" data-testid="shop-req-chips">
              {orderChecklist.map((c, idx) =>
                c.cat ? (
                  <button
                    key={idx}
                    type="button"
                    className={`req-chip req-chip-btn ${c.state}`}
                    title={`${categoryLabels[c.cat]} kategorisine filtrele`}
                    onClick={() => {
                      setQuery('')
                      setFilter(filter === c.cat ? '' : c.cat!)
                    }}
                  >
                    <Icon k={c.state === 'ok' ? 'check' : c.state === 'inv' ? 'box' : 'clock'} size={12} />
                    <span>
                      {c.label}
                      {c.state === 'inv' ? ' (Stokta)' : ''}
                    </span>
                  </button>
                ) : (
                  <span key={idx} className={`req-chip ${c.state}`}>
                    <Icon k={c.state === 'ok' ? 'check' : 'clock'} size={12} />
                    <span>{c.label}</span>
                  </span>
                )
              )}
            </div>
          </div>

          <div className="shop-finance-strip" aria-label="Bütçe ve maliyet özeti">
            <div>
              <small>Müşteri Bütçesi</small>
              <b>{money(order.budget)}</b>
            </div>
            <div>
              <small>Kurulum Maliyeti</small>
              <b>{money(currentBuildCost)}</b>
            </div>
            <div>
              <small>Kalan Bütçe</small>
              <b className={projectedProfit < 0 ? 'text-warn' : 'text-good'}>
                {projectedProfit >= 0 ? `+${money(projectedProfit)}` : money(projectedProfit)}
              </b>
            </div>
            <div>
              <small>Kasa Bakiye</small>
              <b className="text-accent">{money(game.balance)}</b>
            </div>
          </div>
        </div>
      )}

      {invOpen && invEntries.length > 0 && (
        <div className="shop-inv-tray" data-testid="shop-inventory-tray" aria-label="Envanterdeki parçalar">
          <div className="shop-inv-head">
            <div className="row" style={{ gap: 10 }}>
              <Icon k="box" size={16} />
              <b>Envanterdeki Parçalar ({inventoryCount} adet)</b>
              {!isSandbox && <small>Toplam stok değeri: {money(inventoryValue)}</small>}
            </div>
            <button type="button" className="subtle" onClick={() => setInvOpen(false)}>
              Gizle
            </button>
          </div>
          <div className="shop-inv-items">
            {invEntries.map(({ part, qty }) => (
              <div key={part.id} className="shop-inv-chip">
                <div>
                  <b>{part.name}</b>
                  <small>
                    {categoryLabels[part.slot]} · ×{qty}
                    {!isSandbox ? ` · ${money(part.price)}` : ''}
                  </small>
                </div>
                <button
                  type="button"
                  className="subtle"
                  onClick={() =>
                    act(
                      { type: 'return', id: part.id },
                      isSandbox ? 'Parça envanterden çıkarıldı.' : 'İade bedeli bakiyeye eklendi.'
                    )
                  }
                >
                  <Icon k="undo" size={13} />
                  <span>{isSandbox ? 'Çıkar' : 'İade'}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {compareParts.length > 0 && (
        <div className="shop-compare-bar" data-testid="shop-compare-bar" aria-label="Parça karşılaştırma">
          <div className="shop-compare-head">
            <div className="row" style={{ gap: 8 }}>
              <Icon k="compare" size={15} />
              <b>Donanım Karşılaştırma ({compareParts.length}/2)</b>
              {compareParts.length === 1 && <small>Yan yana kıyaslamak için ikinci bir parça seç.</small>}
            </div>
            <button type="button" className="subtle" onClick={() => setCompareIds([])}>
              Temizle
            </button>
          </div>
          <div className="shop-compare-grid">
            {compareParts.map((cp) => {
              const eff = cp.points > 0 && cp.price > 0 ? Math.round((cp.points / cp.price) * 1000) : 0
              return (
                <div key={cp.id} className="shop-compare-item">
                  <div className="row">
                    <div>
                      <span className="spec-label">{cp.brand} · {categoryLabels[cp.slot]}</span>
                      <strong>{cp.name}</strong>
                    </div>
                    <button
                      type="button"
                      className="close-x"
                      aria-label={`${cp.name} karşılaştırmadan çıkar`}
                      onClick={() => toggleCompare(cp.id)}
                    >
                      <Icon k="close" size={14} />
                    </button>
                  </div>
                  <small>{cp.spec}</small>
                  <div className="shop-compare-metrics">
                    <span>Fiyat: <b>{isSandbox ? 'Ücretsiz' : money(cp.price)}</b></span>
                    <span>Puan: <b className="text-accent">{cp.points > 0 ? `+${fmt(cp.points)}` : 'Altyapı'}</b></span>
                    <span>Güç: <b>{formatPowerLabel(cp)}</b></span>
                    {eff > 0 && !isSandbox && <span>Verim: <b>{eff} p/1k₺</b></span>}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <div className="shop-toolbar">
        <div className="search-wrap">
          <Icon k="search" size={15} />
          <input
            type="search"
            className="search-input"
            placeholder="Ürün, marka veya özellik ara"
            aria-label="Parça ara"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select className="sort-select" value={filter} aria-label="Kategori" onChange={e => setFilter(e.target.value as PartCategory | '')}>
          <option value="">Tüm parçalar</option>
          {categories.map(k => <option key={k} value={k}>{categoryLabels[k]} ({categoryStatus.counts[k]}){categoryStatus.mountedByCat[k] ? ' · Takılı' : categoryStatus.ownedByCat[k] ? ' · Stokta' : ''}</option>)}
        </select>
        <button
          type="button"
          className={'toggle-pill ' + (onlyCompatible ? 'active' : '')}
          aria-pressed={onlyCompatible}
          onClick={() => setOnlyCompatible((v) => !v)}
        >
          <Icon k="filter" size={14} />
          <span>Sadece Uyumlu</span>
        </button>
        <select
          className="sort-select"
          aria-label="Sıralama"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortKey)}
        >
          <option value="default">Öne çıkanlar</option>
          <option value="price-asc">Fiyat: Düşükten Yükseğe</option>
          <option value="price-desc">Fiyat: Yüksekten Düşüğe</option>
          <option value="points-desc">UstaBench Puanı: En Yüksek</option>
          <option value="value-desc">Fiyat / Performans</option>
        </select>
        {hasActiveFilters && (
          <button type="button" className="subtle" onClick={clearFilters}>
            Sıfırla
          </button>
        )}
      </div>

      {filteredParts.length === 0 ? (
        <div className="panel shop-empty-state">
          <Icon k="search" size={24} />
          <div>
            <h2>Eşleşen donanım bulunamadı</h2>
            <p>
              {onlyCompatible
                ? 'Seçili soket/DDR uyumluluk filtresi ve arama terimi bu kategoride parça bırakmadı.'
                : 'Arama terimine uyan parça bulunamadı.'}
            </p>
          </div>
          <button type="button" className="primary" data-testid="shop-clear-filters" onClick={clearFilters}>
            Filtreleri Temizle
          </button>
        </div>
      ) : (
        <CatalogBook
          key={JSON.stringify([filter, query, sortBy, onlyCompatible, filteredParts.map(p => p.id)])}
          list={filteredParts} cart={cart} sandbox={isSandbox} status={status}
          label={query.trim() ? 'ARAMA' : filter ? categoryLabels[filter].toLocaleUpperCase('tr') : 'KATALOG'}
          inspect={setDetail} basket={() => setBasket(true)} reset={clearFilters}
          add={p => compatMap[p.id].ok ? change(p.id, 1) : setDetail(p)}
        />
      )}

      <Modal open={!!detail} onClose={() => setDetail(null)} labelledBy="part-title" cardClassName="modal-card shop-dialog">
        {detail && <>
          <div className="row">
            <h2 id="part-title">{detail.name}</h2>
            <button className="secondary" onClick={() => setDetail(null)} aria-label="Kapat">×</button>
          </div>
          <img alt="" src={picture(detail.id)} />
          <p>{explains[detail.slot]}</p>
          {!isSandbox && rules.filter(rule => rule.cat === detail.slot).map(rule =>
            <p key={rule.cat} className={rule.accepts(detail) ? 'text-good' : 'text-warn'}>Müşteri isteği · {rule.label} (oyun içi parça puanına göre)</p>
          )}
          <b>{detail.spec}</b>
          <p>{formatPowerLabel(detail)} · {fmt(detail.points)} puan · {isSandbox ? 'Ücretsiz' : money(detail.price)}</p>
          <p className={compatMap[detail.id].ok ? 'text-good' : 'text-warn'}>
            {compatMap[detail.id].ok ? 'Uyumlu' : compatMap[detail.id].reason}
            {status(detail)}
          </p>
          {!isSandbox && detail.price > game.balance && <p className="text-warn">{money(detail.price-game.balance)} eksik.</p>}
          <div className="row">
            <button className="primary" disabled={cart[detail.id] >= 4}
              onClick={() => { change(detail.id, (cart[detail.id] ?? 0) + 1); setDetail(null) }}>
              {cart[detail.id] >= 4 ? 'Sepette 4 adet' : 'Sepete ekle'}
            </button>
            {detail.slot === 'ram' && <button className="secondary" disabled={cart[detail.id] > 2}
              onClick={() => { change(detail.id, (cart[detail.id] ?? 0) + 2); setDetail(null) }}>Çift ekle (×2)</button>}
            <button className="secondary" aria-pressed={compareIds.includes(detail.id)}
              onClick={() => { toggleCompare(detail.id); setDetail(null) }}>
              {compareIds.includes(detail.id) ? 'Karşılaştırmadan çıkar' : 'Karşılaştır'}
            </button>
            {!!game.inventory[detail.id] && <button className="secondary" onClick={() => {
              if (act({ type: 'return', id: detail.id }, 'Parça envanterden çıkarıldı.')) setDetail(null)
            }}>{isSandbox ? 'Çıkar' : 'İade et'}</button>}
          </div>
        </>}
      </Modal>
      <Modal open={basket} onClose={() => setBasket(false)} labelledBy="basket-title" cardClassName="modal-card shop-dialog">
        <div className="row">
          <h2 id="basket-title">Sepetim ({count})</h2>
          <button className="secondary" onClick={() => setBasket(false)} aria-label="Kapat">×</button>
        </div>
        {!count && <p>Sepetin boş. Katalogdan parça ekleyebilirsin.</p>}
        {lines.map(([id, qty]) => (
          <div key={id} className="row basket-line">
            <div><b>{parts[id].name}</b>
              {!isSandbox && <p>{money(parts[id].price * qty)}</p>}
              {!compatMap[id].ok && <p className="text-warn">{compatMap[id].reason}</p>}
            </div>
            <div className="row">
              <button className="secondary" aria-label={parts[id].name + ' azalt'} onClick={() => change(id, qty-1)}>−</button>
              <b>{qty}</b>
              <button className="secondary" aria-label={parts[id].name + ' artır'} disabled={qty >= 4} onClick={() => change(id, qty+1)}>+</button>
            </div>
          </div>
        ))}
        {!!count && !isSandbox && <>
          <div className="row">Toplam <b>{money(total)}</b></div>
          <div className="row" aria-live="polite">{total > game.balance ? 'Eksik bakiye' : 'Kalan bakiye'} <b>{money(Math.abs(game.balance-total))}</b></div>
        </>}
        <div className="row">
          <button className="secondary" onClick={() => setBasket(false)}>Kataloğa dön</button>
          {!!count && <button className="primary" disabled={!isSandbox && total > game.balance} onClick={checkout}>
            {isSandbox ? 'Envantere ekle' : money(total) + ' öde'}
          </button>}
        </div>
      </Modal>
    </section>
  )
}

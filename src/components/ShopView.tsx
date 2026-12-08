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
  activeOrder,
  analyzeRam,
  buildCost,
  isBuildCompatibleWithPart,
  type Action,
  type Build,
  type Game,
  type Order,
} from '../game'
import Illustration from '../Illustration'
import { Icon } from './Icons'

type SortKey = 'default' | 'price-asc' | 'price-desc' | 'points-desc' | 'value-desc'

function matchesOrderReq(p: Part, order: Order, compatOk: boolean): boolean {
  const req = order.requirements
  if (req.gpuBrand && p.slot === 'gpu' && p.gpuBrand === req.gpuBrand) return true
  if (req.requireLiquidCooling && p.slot === 'cooler' && Boolean(p.isLiquid)) return true
  if (req.minStorageGb && p.slot === 'ssd' && (p.storageGb ?? 0) >= req.minStorageGb) return true
  if ((req.requireDualChannel || req.minRamGb) && p.slot === 'ram' && compatOk) return true
  return false
}

function getEffectiveCompatibility(
  build: Build,
  inventory: Record<string, number>,
  part: Part
): { ok: boolean; reason?: string } {
  const base = isBuildCompatibleWithPart(build, part)
  if (!base.ok) return base

  // Also check against unmounted board/cpu in inventory when build slot is still empty
  const invBoards = !build.board
    ? Object.entries(inventory)
        .filter(([id, qty]) => qty > 0 && parts[id]?.slot === 'board')
        .map(([id]) => parts[id]!)
    : []
  const invCpus = !build.cpu
    ? Object.entries(inventory)
        .filter(([id, qty]) => qty > 0 && parts[id]?.slot === 'cpu')
        .map(([id]) => parts[id]!)
    : []

  if (invBoards.length === 1) {
    const invBoard = invBoards[0]
    if (part.slot === 'cpu' && part.socket && invBoard.socket && part.socket !== invBoard.socket) {
      return {
        ok: false,
        reason: `Envanterdeki anakart (${invBoard.socket}) ile uyumsuz — ${part.socket} soket.`,
      }
    }
    if (part.slot === 'ram' && part.ddr && invBoard.ddr && part.ddr !== invBoard.ddr) {
      return {
        ok: false,
        reason: `Envanterdeki anakart ${invBoard.ddr} destekliyor — bu modül ${part.ddr}.`,
      }
    }
  }

  if (invCpus.length === 1 && part.slot === 'board') {
    const invCpu = invCpus[0]
    if (part.socket && invCpu.socket && part.socket !== invCpu.socket) {
      return {
        ok: false,
        reason: `Envanterdeki işlemci (${invCpu.socket}) ile uyumsuz — ${part.socket} anakart.`,
      }
    }
  }

  return { ok: true }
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
  goDesk,
}: {
  game: Game
  act: (a: Action, msg: string) => boolean
  goDesk: () => void
}) {
  const [filter, setFilter] = useState<PartCategory | ''>('')
  const [query, setQuery] = useState('')
  const [onlyCompatible, setOnlyCompatible] = useState(false)
  const [sortBy, setSortBy] = useState<SortKey>('default')
  const [compareIds, setCompareIds] = useState<string[]>([])
  const [invOpen, setInvOpen] = useState(false)

  const isSandbox = game.mode === 'sandbox'
  const order = activeOrder(game)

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
    const req = order.requirements
    const ramInfo = analyzeRam(game.build)

    const items: Array<{ label: string; state: 'ok' | 'inv' | 'pending'; cat?: PartCategory }> = [
      {
        label: `UstaBench ≥ ${fmt(order.minimum)}`,
        state: game.benchmark && game.benchmark.psuOk && game.benchmark.score >= order.minimum ? 'ok' : 'pending',
      },
    ]

    if (req.requireDualChannel) {
      const hasInvPair = invEntries.some(
        (x) => x.part.slot === 'ram' && x.qty + (mountedCounts[x.part.id] ?? 0) >= 2
      )
      items.push({
        label: 'Çift Kanal RAM',
        state: ramInfo.isDualChannel ? 'ok' : hasInvPair ? 'inv' : 'pending',
        cat: 'ram',
      })
    }
    if (req.minRamGb) {
      const boardDdr = game.build.board ? parts[game.build.board]?.ddr : undefined
      const invRamGb = invEntries
        .filter((x) => x.part.slot === 'ram' && (!boardDdr || x.part.ddr === boardDdr))
        .reduce((sum, x) => sum + (x.part.ramGb ?? 0) * x.qty, 0)
      items.push({
        label: `Min ${req.minRamGb} GB RAM`,
        state:
          ramInfo.totalGb >= req.minRamGb
            ? 'ok'
            : ramInfo.totalGb + invRamGb >= req.minRamGb
            ? 'inv'
            : 'pending',
        cat: 'ram',
      })
    }
    if (req.gpuBrand) {
      const mountedGpu = game.build.gpu ? parts[game.build.gpu] : null
      const invGpu = invEntries.some((x) => x.part.slot === 'gpu' && x.part.gpuBrand === req.gpuBrand)
      items.push({
        label: `${req.gpuBrand} GPU`,
        state: mountedGpu?.gpuBrand === req.gpuBrand ? 'ok' : invGpu ? 'inv' : 'pending',
        cat: 'gpu',
      })
    }
    if (req.minStorageGb) {
      const mountedSsd = game.build.ssd ? parts[game.build.ssd] : null
      const invSsd = invEntries.some(
        (x) => x.part.slot === 'ssd' && (x.part.storageGb ?? 0) >= req.minStorageGb!
      )
      const capLabel =
        req.minStorageGb >= 1000 ? `${req.minStorageGb / 1000} TB SSD` : `${req.minStorageGb} GB SSD`
      items.push({
        label: `Min ${capLabel}`,
        state: (mountedSsd?.storageGb ?? 0) >= req.minStorageGb ? 'ok' : invSsd ? 'inv' : 'pending',
        cat: 'ssd',
      })
    }
    if (req.requireLiquidCooling) {
      const mountedCooler = game.build.cooler ? parts[game.build.cooler] : null
      const invLiquid = invEntries.some((x) => x.part.slot === 'cooler' && Boolean(x.part.isLiquid))
      items.push({
        label: 'Sıvı Soğutma',
        state: mountedCooler?.isLiquid ? 'ok' : invLiquid ? 'inv' : 'pending',
        cat: 'cooler',
      })
    }
    return items
  }, [isSandbox, order, game.build, invEntries, game.benchmark, mountedCounts])

  const compatMap = useMemo(() => {
    const map: Record<string, { ok: boolean; reason?: string }> = {}
    for (const p of catalog) {
      map[p.id] = getEffectiveCompatibility(game.build, game.inventory, p)
    }
    return map
  }, [game.build, game.inventory])

  const filteredParts = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr')
    const list = catalog.filter((p) => {
      if (filter && p.slot !== filter) return false
      if (
        q &&
        !`${p.name} ${p.spec} ${p.brand} ${p.socket ?? ''} ${p.ddr ?? ''} ${categoryLabels[p.slot]}`
          .toLocaleLowerCase('tr')
          .includes(q)
      ) {
        return false
      }
      if (onlyCompatible && !compatMap[p.id]?.ok) return false
      return true
    })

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

  return (
    <section className="shop-shell">
      <div className="section-title shop-head">
        <div>
          <h1>Parça Mağazası</h1>
          <p className="shop-subtitle">
            {isSandbox
              ? 'Sandbox kataloğu · Tüm 27 donanım ücretsiz olarak envantere eklenir'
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
          <button type="button" className="primary" onClick={goDesk}>
            <span>3D Tezgâh</span>
            <Icon k="arrow" size={16} />
          </button>
        </div>
      </div>

      {isSandbox ? (
        <div className="context-bar sandbox">
          <div className="context-bar-lead">
            <b>Sandbox (Sınırsız Mod) Etkin</b>
            <small>Bütçe sınırı olmadan parça ekle, farklı soket ve çift kanal kombinasyonlarını karşılaştır.</small>
          </div>
          <span className="pill">Ücretsiz Tedarik</span>
        </div>
      ) : (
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
                    onClick={() => setFilter(filter === c.cat ? '' : c.cat!)}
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
            placeholder="Model, soket (AM4/AM5/LGA1700), DDR veya marka ara..."
            aria-label="Parça ara"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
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
          <option value="default">Varsayılan Sıra</option>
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

      <div className="filters" role="group" aria-label="Parça kategorileri">
        {(['', ...categories] as const).map((cat) => {
          const isMounted = cat ? Boolean(categoryStatus.mountedByCat[cat]) : false
          const isOwned = cat ? Boolean(categoryStatus.ownedByCat[cat]) : false
          return (
            <button
              key={cat}
              type="button"
              aria-pressed={filter === cat}
              onClick={() => setFilter(cat)}
            >
              <span>{cat ? categoryLabels[cat] : 'Tümü'}</span>
              <span className="filter-count">{categoryStatus.counts[cat] ?? 0}</span>
              {(isMounted || isOwned) && (
                <i
                  className={'filter-dot ' + (isMounted ? 'mounted' : 'owned')}
                  title={isMounted ? 'Kasada takılı' : 'Envanterde mevcut'}
                  aria-hidden="true"
                />
              )}
            </button>
          )
        })}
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
        <div className="products">
          {filteredParts.map((p) => {
            const compat = compatMap[p.id] ?? { ok: true }
            const mountedCount = mountedCounts[p.id] ?? 0
            const invCount = game.inventory[p.id] ?? 0
            const canAffordOne = isSandbox || game.balance >= p.price
            const canAffordTwo = isSandbox || game.balance >= p.price * 2
            const deficit = !canAffordOne ? p.price - game.balance : 0
            const isOrderMatch = !isSandbox && matchesOrderReq(p, order, compat.ok)
            const isComparing = compareIds.includes(p.id)
            const hasOtherInSlot =
              p.slot !== 'ram' && Boolean(game.build[p.slot as keyof typeof game.build]) && mountedCount === 0
            const powerLabel = formatPowerLabel(p)
            const specTags = [p.socket, p.ddr, p.gpuBrand, p.isLiquid ? 'Sıvı' : undefined].filter(
              (x): x is string => Boolean(x)
            )

            return (
              <article
                className={
                  'product ' +
                  (!compat.ok ? 'incompatible ' : '') +
                  (isOrderMatch ? 'order-match ' : '') +
                  (isComparing ? 'is-comparing' : '')
                }
                key={p.id}
              >
                <div className="product-art grid-bg">
                  <Illustration slot={p.slot} partId={p.id} />
                  <span className="art-cat">{categoryLabels[p.slot]}</span>

                  <div className="badge-stack">
                    {isOrderMatch && (
                      <span className="badge order-match-badge">
                        <Icon k="star" size={11} />
                        <span>Sipariş Uyumu</span>
                      </span>
                    )}
                    {mountedCount > 0 && (
                      <span className="badge mounted-badge">
                        <Icon k="check" size={11} />
                        <span>Kasada {mountedCount > 1 ? `×${mountedCount}` : 'takılı'}</span>
                      </span>
                    )}
                    {invCount > 0 && (
                      <span className="badge inv-badge">
                        <Icon k="box" size={11} />
                        <span>Stok ×{invCount}</span>
                      </span>
                    )}
                  </div>

                  {!compat.ok && (
                    <span className="badge warn-badge" title={compat.reason}>
                      <Icon k="alert" size={11} />
                      <span>Uyumsuz</span>
                    </span>
                  )}
                </div>

                <div className="product-body">
                  <div className="product-meta-top">
                    <span className="product-brand">{p.brand}</span>
                    {specTags.length > 0 && (
                      <div className="product-spec-tags">
                        {specTags.map((tag) => (
                          <span key={tag} className="spec-chip">
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <h2>{p.name}</h2>
                  <p>{p.spec}</p>

                  <div className="part-metrics">
                    <span className="metric-points">
                      {p.points > 0 ? `+${fmt(p.points)} puan` : 'Altyapı parçası'}
                    </span>
                    <span className="metric-watt">{powerLabel}</span>
                  </div>

                  {!compat.ok && <small className="compat-note">{compat.reason}</small>}
                  {hasOtherInSlot && compat.ok && (
                    <small className="slot-note">Bu yuvada başka model takılı</small>
                  )}
                  {deficit > 0 && (
                    <small className="deficit-note">Bütçe açığı: +{money(deficit)} eksik</small>
                  )}

                  <div className="row price-row">
                    <b>{isSandbox ? 'Ücretsiz' : money(p.price)}</b>
                    <div className="buy-group">
                      <button
                        type="button"
                        className="buy"
                        data-buy={p.id}
                        disabled={!canAffordOne}
                        title={!canAffordOne ? 'Bakiye yetersiz' : undefined}
                        onClick={() =>
                          act(
                            { type: 'buy', id: p.id, quantity: 1 },
                            `${p.name} envantere eklendi.`
                          )
                        }
                      >
                        <Icon k="plus" size={13} />
                        <span>{isSandbox ? 'Ekle' : 'Satın al'}</span>
                      </button>

                      {p.slot === 'ram' && (
                        <button
                          type="button"
                          className="buy pair-buy"
                          disabled={!canAffordTwo}
                          title={
                            !canAffordTwo
                              ? 'İkili alım için bakiye yetersiz'
                              : 'Çift Kanal (A2 + B2) için 2 adet al'
                          }
                          onClick={() =>
                            act(
                              { type: 'buy', id: p.id, quantity: 2 },
                              `2× ${p.name} (Çift Kanal çifti) envantere eklendi.`
                            )
                          }
                        >
                          ×2 Çift
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="product-foot">
                    <button
                      type="button"
                      className={'compare-toggle ' + (isComparing ? 'active' : '')}
                      aria-pressed={isComparing}
                      onClick={() => toggleCompare(p.id)}
                    >
                      <Icon k="compare" size={13} />
                      <span>{isComparing ? 'Karşılaştırılıyor' : 'Karşılaştır'}</span>
                    </button>

                    {invCount > 0 && (
                      <button
                        type="button"
                        className="return"
                        onClick={() =>
                          act(
                            { type: 'return', id: p.id },
                            isSandbox ? 'Parça envanterden çıkarıldı.' : 'İade bedeli bakiyeye eklendi.'
                          )
                        }
                      >
                        <Icon k="undo" size={12} />
                        <span>{isSandbox ? `Çıkar (${invCount})` : `İade et (${invCount})`}</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { catalog, fmt, labels, money, parts, ramSlots, slots, type Part } from './catalog'
import {
  activeOrder,
  analyzeRam,
  apply,
  buildCost,
  canTest,
  checkOrderRequirements,
  evaluateBuild,
  getShopLevel,
  type Action,
  type Game,
  type GameMode,
} from './game'
import {
  importSaveJson,
  load,
  loadSettings,
  resetSave,
  save,
  saveSettings,
  type Settings,
} from './storage'
import { Icon } from './components/Icons'
import { IntroScreen } from './components/IntroScreen'
import { HowToPlayModal } from './components/HowToPlayModal'
import { SettingsModal } from './components/SettingsModal'
import { BenchmarkView } from './components/BenchmarkView'
import { OrdersView } from './components/OrdersView'
import { resetTraining } from './training/trainingStorage'
import { playSound } from './sound'

// Lazy-load Three.js-heavy views & training mode so initial Intro startup stays ultra-lightweight
const Workbench = lazy(() => import('./Workbench'))
const ShopView = lazy(() => import('./components/ShopView').then((m) => ({ default: m.ShopView })))
const TrainingView = lazy(() =>
  import('./training/TrainingView').then((m) => ({ default: m.TrainingView }))
)

const pages = {
  home: 'Atölye',
  shop: 'Mağaza',
  desk: '3D Tezgâh',
  bench: 'UstaBench',
  orders: 'Siparişler',
} as const
type Page = keyof typeof pages
const pageNames = Object.keys(pages) as Page[]

function currentPage(): Page {
  const p = location.hash.slice(1)
  return pageNames.includes(p as Page) ? (p as Page) : 'home'
}

type Screen = 'intro' | 'tutorial' | 'app'

function LoadingFallback({ label }: { label: string }) {
  return (
    <div className="panel loading-fallback" role="status" aria-live="polite">
      <div className="loading-spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  )
}

function Ticket({ g, onOpenOrders }: { g: Game; onOpenOrders: () => void }) {
  const order = activeOrder(g)
  const cost = buildCost(g.build)
  const profit = order.budget - cost
  const ramInfo = analyzeRam(g.build)
  const req = order.requirements

  const mountedCounts: Record<string, number> = {}
  for (const s of slots) {
    const id = g.build[s]
    if (id) mountedCounts[id] = (mountedCounts[id] ?? 0) + 1
  }
  const invEntries = Object.entries(g.inventory)
    .filter(([, q]) => q > 0)
    .map(([id, qty]) => ({ part: parts[id], qty }))
    .filter((x): x is { part: Part; qty: number } => Boolean(x.part))

  const reqChips: Array<{ label: string; state: 'ok' | 'inv' | 'pending' }> = [
    {
      label: `UstaBench ≥ ${fmt(order.minimum)}`,
      state: g.benchmark && g.benchmark.psuOk && g.benchmark.score >= order.minimum ? 'ok' : 'pending',
    },
  ]
  if (req.requireDualChannel) {
    const hasInvPair = invEntries.some(
      (x) => x.part.slot === 'ram' && x.qty + (mountedCounts[x.part.id] ?? 0) >= 2
    )
    reqChips.push({
      label: 'Çift Kanal RAM',
      state: ramInfo.isDualChannel ? 'ok' : hasInvPair ? 'inv' : 'pending',
    })
  }
  if (req.minRamGb) {
    const boardDdr = g.build.board ? parts[g.build.board]?.ddr : undefined
    const invRamGb = invEntries
      .filter((x) => x.part.slot === 'ram' && (!boardDdr || x.part.ddr === boardDdr))
      .reduce((sum, x) => sum + (x.part.ramGb ?? 0) * x.qty, 0)
    reqChips.push({
      label: `Min ${req.minRamGb} GB RAM`,
      state:
        ramInfo.totalGb >= req.minRamGb
          ? 'ok'
          : ramInfo.totalGb + invRamGb >= req.minRamGb
          ? 'inv'
          : 'pending',
    })
  }
  if (req.gpuBrand) {
    const mountedGpu = g.build.gpu ? parts[g.build.gpu] : null
    const invGpu = invEntries.some((x) => x.part.slot === 'gpu' && x.part.gpuBrand === req.gpuBrand)
    reqChips.push({
      label: `${req.gpuBrand} GPU`,
      state: mountedGpu?.gpuBrand === req.gpuBrand ? 'ok' : invGpu ? 'inv' : 'pending',
    })
  }
  if (req.minStorageGb) {
    const mountedSsd = g.build.ssd ? parts[g.build.ssd] : null
    const invSsd = invEntries.some((x) => x.part.slot === 'ssd' && (x.part.storageGb ?? 0) >= req.minStorageGb!)
    const capLabel = req.minStorageGb >= 1000 ? `${req.minStorageGb / 1000} TB SSD` : `${req.minStorageGb} GB SSD`
    reqChips.push({
      label: `Min ${capLabel}`,
      state: (mountedSsd?.storageGb ?? 0) >= req.minStorageGb ? 'ok' : invSsd ? 'inv' : 'pending',
    })
  }
  if (req.requireLiquidCooling) {
    const mountedCooler = g.build.cooler ? parts[g.build.cooler] : null
    const invLiquid = invEntries.some((x) => x.part.slot === 'cooler' && Boolean(x.part.isLiquid))
    reqChips.push({
      label: 'Sıvı Soğutma',
      state: mountedCooler?.isLiquid ? 'ok' : invLiquid ? 'inv' : 'pending',
    })
  }

  return (
    <div className="ticket ws-order-panel">
      <div className="ws-panel-head">
        <div className="row" style={{ gap: 8 }}>
          <span className="spec-label">AKTİF İŞ EMRİ</span>
          <span className="serial">#{String(order.id).padStart(4, '0')}</span>
        </div>
        <button type="button" className="subtle" onClick={onOpenOrders}>
          Tüm teklifler ({g.offers.length})
        </button>
      </div>

      <div className="client">
        <div className="avatar">
          <Icon k="user" size={18} />
        </div>
        <div>
          <strong>{order.customer}</strong>
          <small>{order.purpose}</small>
        </div>
      </div>

      <p className="ticket-note">{order.note}</p>

      <div className="shop-req-chips" aria-label="Sipariş gereksinimleri">
        {reqChips.map((c, idx) => (
          <span key={idx} className={`req-chip ${c.state}`}>
            <Icon k={c.state === 'ok' ? 'check' : c.state === 'inv' ? 'box' : 'clock'} size={12} />
            <span>
              {c.label}
              {c.state === 'inv' ? ' (Stokta)' : ''}
            </span>
          </span>
        ))}
      </div>

      <div className="ticket-values">
        <div>
          <small>Müşteri bütçesi</small>
          <b>{money(order.budget)}</b>
        </div>
        <div>
          <small>Min. UstaBench</small>
          <b>
            {fmt(order.minimum)} <em>puan</em>
          </b>
        </div>
        <div>
          <small>{cost > 0 ? 'Tahmini net' : 'Mevcut maliyet'}</small>
          <b className={cost === 0 ? '' : profit < 0 ? 'text-warn' : 'text-good'}>
            {cost === 0 ? '0 ₺' : profit >= 0 ? `+${money(profit)}` : money(profit)}
          </b>
        </div>
      </div>
    </div>
  )
}

export default function App() {
  const [careerInit] = useState(() => load('career'))
  const [sandboxInit] = useState(() => load('sandbox'))

  const [careerGame, setCareerGame] = useState<Game>(careerInit.game)
  const [sandboxGame, setSandboxGame] = useState<Game>(sandboxInit.game)
  const [careerWritable, setCareerWritable] = useState(careerInit.writable)
  const [sandboxWritable, setSandboxWritable] = useState(sandboxInit.writable)
  const [careerWarning, setCareerWarning] = useState(careerInit.warning)
  const [sandboxWarning, setSandboxWarning] = useState(sandboxInit.warning)

  const [screen, setScreen] = useState<Screen>('intro')
  const [mode, setMode] = useState<GameMode>('career')
  const [page, setPage] = useState<Page>(currentPage)
  const [deskMounted, setDeskMounted] = useState(() => currentPage() === 'desk')

  const [settings, setSettings] = useState<Settings>(loadSettings)
  const [howToOpen, setHowToOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [trainingResetKey, setTrainingResetKey] = useState(0)
  const [notice, setNotice] = useState({ text: '', bad: false, num: 0 })
  const [toastPaused, setToastPaused] = useState(false)

  useEffect(() => {
    if (careerInit.writable) {
      try {
        save(careerInit.game)
      } catch {
        setCareerWarning('Oyun kaydedilemedi. Tarayıcı depolamasını kontrol et.')
      }
    }
  }, [careerInit])

  useEffect(() => {
    if (screen === 'app' && page === 'desk' && !deskMounted) {
      setDeskMounted(true)
    }
  }, [screen, page, deskMounted])

  const game = mode === 'sandbox' ? sandboxGame : careerGame
  const live = useRef(game)
  live.current = game
  const writable = mode === 'sandbox' ? sandboxWritable : careerWritable
  const warning = mode === 'sandbox' ? sandboxWarning : careerWarning

  const notify = useCallback(
    (text: string, bad = true) => {
      setNotice((prev) => ({ text, bad, num: prev.num + 1 }))
      if (bad) playSound('error', settings)
    },
    [settings]
  )

  useEffect(() => {
    if (!notice.text || toastPaused) return
    const timer = setTimeout(() => setNotice((v) => ({ ...v, text: '' })), 4800)
    return () => clearTimeout(timer)
  }, [notice.num, notice.text, toastPaused])

  useEffect(() => {
    const onHash = () => {
      if (location.hash === '#training') return
      const next = currentPage()
      setPage(next)
      if (next === 'desk') setDeskMounted(true)
      setNotice((v) => ({ ...v, text: '' }))
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const updateSettings = useCallback((next: Settings) => {
    setSettings(next)
    saveSettings(next)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme
    document.documentElement.dataset.gfx = settings.graphicsQuality
  }, [settings.theme, settings.graphicsQuality])

  const go = useCallback((p: Page) => {
    location.hash = p
    setPage(p)
    if (p === 'desk') setDeskMounted(true)
  }, [])

  const act = useCallback(
    (a: Action, msg: string) => {
      try {
        const next = apply(live.current, a)
        live.current = next
        if (next.mode === 'sandbox') {
          setSandboxGame(next)
          if (sandboxWritable) {
            try {
              save(next)
              setSandboxWarning('')
            } catch {
              setSandboxWarning('Sandbox kaydedilemedi. Bu oturumdaki ilerleme geçici.')
            }
          }
        } else {
          setCareerGame(next)
          if (careerWritable) {
            try {
              save(next)
              setCareerWarning('')
            } catch {
              setCareerWarning('Oyun kaydedilemedi. Bu oturumdaki ilerleme geçici.')
            }
          }
        }

        if (a.type === 'install') playSound('mount', settings)
        else if (a.type === 'remove' || a.type === 'clearBuild') playSound('remove', settings)
        else if (a.type === 'paste') playSound('paste', settings)
        else if (a.type === 'buy' || a.type === 'return' || a.type === 'rescue') playSound('buy', settings)
        else if (a.type === 'togglePower') playSound('power', settings)
        else if (a.type === 'test') playSound('bench', settings)
        else if (a.type === 'sell') playSound('sell', settings)
        else playSound('click', settings)

        notify(msg, false)
        return true
      } catch (e) {
        notify((e as Error).message, true)
        return false
      }
    },
    [careerWritable, sandboxWritable, settings, notify]
  )

  const handleResetMode = (targetMode: GameMode) => {
    try {
      const fresh = resetSave(targetMode)
      if (targetMode === 'sandbox') {
        setSandboxGame(fresh)
        setSandboxWritable(true)
        setSandboxWarning('')
      } else {
        setCareerGame(fresh)
        setCareerWritable(true)
        setCareerWarning('')
      }
      if (mode === targetMode) {
        live.current = fresh
      }
      notify(`${targetMode === 'sandbox' ? 'Sandbox' : 'Kariyer'} kaydı sıfırlandı.`, false)
    } catch {
      notify('Tarayıcı depolamasına yazılamadı.')
    }
  }

  const handleImportCareer = (jsonText: string) => {
    const imported = importSaveJson(jsonText, 'career')
    try {
      save(imported)
      setCareerWritable(true)
      setCareerWarning('')
    } catch {
      setCareerWritable(false)
      setCareerWarning('İçe aktarılan kayıt tarayıcı depolamasına yazılamadı; bu oturum geçici.')
    }
    setCareerGame(imported)
    live.current = imported
    setMode('career')
    setScreen('app')
    go('home')
    notify('Kariyer kaydı başarıyla içe aktarıldı.', false)
  }

  const enterMode = (targetMode: GameMode) => {
    playSound('click', settings)
    live.current = targetMode === 'sandbox' ? sandboxGame : careerGame
    setMode(targetMode)
    setScreen('app')
    const targetPage: Page = targetMode === 'sandbox' && page === 'orders' ? 'desk' : page
    go(targetPage)
  }

  const returnToMenu = useCallback(() => {
    setScreen('intro')
    try {
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
    } catch {
      // Ignore history restrictions in sandboxed/file contexts
    }
  }, [])

  const inventoryCount = useMemo(
    () => Object.values(game.inventory).reduce((a, b) => a + b, 0),
    [game.inventory]
  )
  const buildSlotsCount = useMemo(() => Object.keys(game.build).length, [game.build])
  const ramInfo = useMemo(() => analyzeRam(game.build), [game.build])
  const level = useMemo(() => getShopLevel(game.reputation), [game.reputation])
  const testReady = useMemo(() => canTest(game.build), [game.build])
  const orderCheck = useMemo(() => checkOrderRequirements(game), [game])
  const liveEval = useMemo(() => evaluateBuild(game.build, game.thermalPaste), [game.build, game.thermalPaste])
  const baseInstalled = useMemo(
    () =>
      (['case', 'board', 'cpu', 'cooler', 'gpu', 'ssd', 'psu'] as const).filter((s) => Boolean(game.build[s])).length +
      (ramInfo.stickCount > 0 ? 1 : 0),
    [game.build, ramInfo.stickCount]
  )

  const nextAction = useMemo(() => {
    if (mode === 'career' && orderCheck.met) {
      return {
        label: 'Siparişi Teslim Et',
        target: 'orders' as Page,
        hint: 'Tüm sipariş koşulları sağlandı — teslimat masasında satışı tamamla.',
        secondaryLabel: '3D Tezgâh',
        secondaryTarget: 'desk' as Page,
      }
    }
    if (testReady && game.benchmark === null) {
      return {
        label: 'UstaBench Testini Çalıştır',
        target: 'bench' as Page,
        hint: 'Kurulum tamamlandı — performans, güç ve sıcaklık doğrulaması için testi çalıştır.',
        secondaryLabel: '3D Tezgâh',
        secondaryTarget: 'desk' as Page,
      }
    }
    if (buildSlotsCount > 0 || inventoryCount > 0) {
      return {
        label: 'Montaja Devam Et',
        target: 'desk' as Page,
        hint:
          inventoryCount > 0
            ? `Envanterde ${inventoryCount} parça hazır — 3D Tezgâh'ta montajı sürdür.`
            : `Kasada ${baseInstalled}/8 ana aşama kurulu — kalan parçaları tamamla.`,
        secondaryLabel: 'Parça Mağazası',
        secondaryTarget: 'shop' as Page,
      }
    }
    return {
      label: 'Parça Satın Al',
      target: 'shop' as Page,
      hint:
        mode === 'sandbox'
          ? 'Sandbox kataloğundan ücretsiz parçalar seçip tezgâha aktar.'
          : 'Aktif iş emrinin bütçe ve donanım koşullarına göre mağazadan parça tedarik et.',
      secondaryLabel: '3D Tezgâhı Aç',
      secondaryTarget: 'desk' as Page,
    }
  }, [mode, orderCheck.met, testReady, game.benchmark, buildSlotsCount, inventoryCount, baseInstalled])

  return (
    <>
      {screen === 'intro' && (
        <IntroScreen
          careerGame={careerGame}
          theme={settings.theme}
          graphicsQuality={settings.graphicsQuality}
          onChangeTheme={(theme) => updateSettings({ ...settings, theme })}
          onPlayCareer={() => enterMode('career')}
          onHowToPlay={() => {
            playSound('click', settings)
            setHowToOpen(true)
          }}
          onPlaySandbox={() => enterMode('sandbox')}
          onTutorialMode={() => {
            playSound('click', settings)
            setScreen('tutorial')
            try {
              window.history.replaceState(null, '', window.location.pathname + window.location.search + '#training')
            } catch {
              location.hash = 'training'
            }
          }}
          onSettings={() => {
            playSound('click', settings)
            setSettingsOpen(true)
          }}
        />
      )}

      {screen === 'tutorial' && (
        <main className="main-training">
          <Suspense fallback={<LoadingFallback label="3D Montaj Eğitimi yükleniyor..." />}>
            <TrainingView
              key={trainingResetKey}
              settings={settings}
              theme={settings.theme}
              onChangeTheme={(theme) => updateSettings({ ...settings, theme })}
              onToggleSound={() => updateSettings({ ...settings, soundEnabled: !settings.soundEnabled })}
              onOpenSettings={() => {
                playSound('click', settings)
                setSettingsOpen(true)
              }}
              onBackMenu={returnToMenu}
              notify={notify}
            />
          </Suspense>
        </main>
      )}

      {screen === 'app' && (
        <>
          <header>
            <div className="header-inner">
              <button type="button" className="menu-back-btn" onClick={returnToMenu} title="Giriş Ekranına Dön">
                <Icon k="arrowLeft" size={14} />
                <span>Menü</span>
              </button>

              <a
                className="brand"
                href="#home"
                onClick={(e) => {
                  e.preventDefault()
                  go('home')
                }}
              >
                <i>
                  <Icon k="chip" size={22} />
                </i>
                Kasa Açık<span>!</span>
              </a>

              <nav aria-label="Ana menü">
                {pageNames
                  .filter((p) => !(mode === 'sandbox' && p === 'orders'))
                  .map((p) => (
                    <a
                      key={p}
                      href={'#' + p}
                      aria-current={p === page ? 'page' : undefined}
                      onClick={(e) => {
                        e.preventDefault()
                        go(p)
                      }}
                    >
                      <Icon k={p} />
                      {pages[p]}
                    </a>
                  ))}
              </nav>

              <div className="header-tools">
                <span className={'mode-tag ' + mode}>
                  {mode === 'sandbox' ? 'SANDBOX' : `Sv.${level.level} ${level.name}`}
                </span>

                <div className="funds">
                  <Icon k="wallet" />
                  <div>
                    <small>{mode === 'sandbox' ? 'Bütçe' : 'Bakiye'}</small>
                    <b>{mode === 'sandbox' ? '∞ Sınırsız' : money(game.balance)}</b>
                  </div>
                </div>

                <button
                  type="button"
                  className="icon-tool-btn"
                  data-testid="global-help-btn"
                  aria-label="Nasıl Oynanır?"
                  title="Nasıl Oynanır? (Rehber)"
                  onClick={() => {
                    playSound('click', settings)
                    setHowToOpen(true)
                  }}
                >
                  <Icon k="book" size={18} />
                </button>

                <button
                  type="button"
                  className="icon-tool-btn"
                  aria-label={settings.soundEnabled ? 'Sesi kapat' : 'Sesi aç'}
                  title={settings.soundEnabled ? 'Sesi kapat' : 'Sesi aç'}
                  onClick={() => updateSettings({ ...settings, soundEnabled: !settings.soundEnabled })}
                >
                  <Icon k={settings.soundEnabled ? 'volumeOn' : 'volumeOff'} size={18} />
                </button>

                <button
                  type="button"
                  className="icon-tool-btn"
                  aria-label="Ayarlar"
                  title="Ayarlar"
                  onClick={() => setSettingsOpen(true)}
                >
                  <Icon k="settings" size={18} />
                </button>
              </div>
            </div>
          </header>

          <main>
            {warning && (
              <div className="warning row" role="alert">
                <span>{warning}</span>
                <button className="subtle" onClick={() => handleResetMode(mode)}>
                  Kaydı Sıfırla ve Kalıcı Et
                </button>
              </div>
            )}

            {page === 'home' && (
              <div className="ws-home">
                <section className="ws-command-bar" aria-label="Atölye durumu">
                  <div className="ws-cmd-main">
                    <div className="ws-cmd-top">
                      <span className="live">
                        <i /> {mode === 'sandbox' ? 'SANDBOX SERBEST TEZGÂH' : `ATÖLYE AÇIK · SV.${level.level} ${level.name.toUpperCase()}`}
                      </span>
                    </div>
                    <h1>Atölye Kontrol Masası</h1>
                    <p className="ws-cmd-hint">{nextAction.hint}</p>
                  </div>

                  <div className="ws-kpi-strip" aria-label="Hızlı telemetri">
                    <div className="ws-kpi">
                      <small>Kurulu</small>
                      <b>{baseInstalled} / 8</b>
                    </div>
                    <div className="ws-kpi">
                      <small>Envanter</small>
                      <b>{inventoryCount} parça</b>
                    </div>
                    <div className="ws-kpi">
                      <small>Bellek</small>
                      <b className={ramInfo.isOptimal ? 'text-good' : ramInfo.stickCount > 0 && !ramInfo.isDualChannel ? 'text-warn' : ''}>
                        {ramInfo.stickCount > 0 ? `${ramInfo.totalGb} GB` : 'Yok'}
                      </b>
                    </div>
                    <div className="ws-kpi">
                      <small>UstaBench</small>
                      <b className={game.benchmark ? 'text-good' : ''}>
                        {game.benchmark ? fmt(game.benchmark.score) : testReady ? 'Hazır' : 'Bekliyor'}
                      </b>
                    </div>
                  </div>

                  <div className="ws-cmd-actions">
                    <button type="button" className="primary" onClick={() => go(nextAction.target)}>
                      {nextAction.label} <Icon k="arrow" size={16} />
                    </button>
                    <button type="button" className="secondary" onClick={() => go(nextAction.secondaryTarget)}>
                      {nextAction.secondaryLabel}
                    </button>
                  </div>
                </section>

                <div className="ws-grid">
                  <div className="ws-left-col">
                    <section className="panel ws-rig-panel" aria-label="Aktif kasa konfigürasyonu">
                      <div className="ws-panel-head">
                        <div className="row" style={{ gap: 8 }}>
                          <h2>Tezgâh Konfigürasyonu</h2>
                          <span className="ws-inline-stat">
                            {liveEval.totalTdp > 0 ? `${liveEval.totalTdp} W` : '0 W'}
                            {liveEval.psuWattage > 0 ? ` / ${liveEval.psuWattage} W PSU` : ''}
                          </span>
                        </div>
                        <button type="button" className="subtle" onClick={() => go('desk')}>
                          3D Tezgâhı Aç <Icon k="arrow" size={14} />
                        </button>
                      </div>

                      {game.build.cpu && !game.build.cooler && !game.thermalPaste && (
                        <div className="ws-paste-alert">
                          <Icon k="alert" size={14} />
                          <span>İşlemciye soğutucu takmadan önce 3D Tezgâh’ta termal macun sür (+22 °C risk).</span>
                        </div>
                      )}

                      <div className="ws-slot-matrix">
                        {(['case', 'board', 'cpu', 'cooler', 'gpu', 'ssd', 'psu'] as const).map((s) => {
                          const part = game.build[s] ? parts[game.build[s]!] : null
                          return (
                            <button
                              key={s}
                              type="button"
                              className={'ws-slot-row ' + (part ? 'is-filled' : '')}
                              onClick={() => go('desk')}
                            >
                              <span className="ws-slot-key">{labels[s]}</span>
                              <span className="ws-slot-val">{part ? part.name : 'Takılmadı'}</span>
                            </button>
                          )
                        })}
                        <button
                          type="button"
                          className={'ws-slot-row ' + (ramInfo.stickCount > 0 ? 'is-filled' : '')}
                          onClick={() => go('desk')}
                        >
                          <span className="ws-slot-key">Bellek ({ramSlots.filter((rs) => Boolean(game.build[rs])).length}/4)</span>
                          <span className={'ws-slot-val ' + (ramInfo.isOptimal ? 'text-good' : ramInfo.stickCount > 0 && !ramInfo.isDualChannel ? 'text-warn' : '')}>
                            {ramInfo.stickCount > 0 ? `${ramInfo.totalGb} GB · ${ramInfo.label}` : 'Takılmadı'}
                          </span>
                        </button>
                      </div>
                    </section>

                    <div className="ws-stations" aria-label="Atölye istasyonları">
                      <button type="button" className="ws-station" onClick={() => go('shop')}>
                        <span className="ws-station-icon">
                          <Icon k="shop" size={18} />
                        </span>
                        <span className="ws-station-body">
                          <b>Parça Mağazası</b>
                          <small>{catalog.length} donanım modeli</small>
                        </span>
                        <Icon k="arrow" size={15} />
                      </button>

                      <button type="button" className="ws-station" onClick={() => go('desk')}>
                        <span className="ws-station-icon alt">
                          <Icon k="desk" size={18} />
                        </span>
                        <span className="ws-station-body">
                          <b>3D Tezgâh</b>
                          <small>{baseInstalled}/8 aşama · {inventoryCount} stok</small>
                        </span>
                        <Icon k="arrow" size={15} />
                      </button>

                      <button type="button" className="ws-station" onClick={() => go('bench')}>
                        <span className="ws-station-icon good">
                          <Icon k="bench" size={18} />
                        </span>
                        <span className="ws-station-body">
                          <b>UstaBench</b>
                          <small>
                            {game.benchmark === null
                              ? testReady
                                ? 'Teste hazır'
                                : 'Montaj bekleniyor'
                              : `${fmt(game.benchmark.score)} puan`}
                          </small>
                        </span>
                        <Icon k="arrow" size={15} />
                      </button>
                    </div>
                  </div>

                  <div className="ws-right-col">
                    {mode === 'sandbox' ? (
                      <div className="ticket ws-order-panel">
                        <div className="ws-panel-head">
                          <span className="spec-label">SERBEST MOD TELEMETRİSİ</span>
                          <span className="mode-tag sandbox">SANDBOX</span>
                        </div>
                        <p className="ticket-note" style={{ marginTop: 10 }}>
                          Tüm 27 donanım ücretsizdir. Çift kanal (A2+B2) bellek yerleşimini, sıvı/hava soğutma
                          sıcaklıklarını ve CPU/GPU darboğaz dengesini sınırsız deneyebilirsin.
                        </p>
                        <div className="ticket-values">
                          <div>
                            <small>Tahmini Puan</small>
                            <b>{liveEval.score > 0 ? fmt(liveEval.score) : '—'}</b>
                          </div>
                          <div>
                            <small>Sıcaklık</small>
                            <b>{game.build.cpu && game.build.cooler ? `${liveEval.cpuTemp} °C` : '—'}</b>
                          </div>
                          <div>
                            <small>Darboğaz</small>
                            <b>{game.build.cpu && game.build.gpu ? liveEval.bottleneck.label : '—'}</b>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <Ticket g={game} onOpenOrders={() => go('orders')} />
                    )}
                  </div>
                </div>
              </div>
            )}

            {page === 'shop' && (
              <Suspense fallback={<LoadingFallback label="Parça mağazası yükleniyor..." />}>
                <ShopView game={game} act={act} goDesk={() => go('desk')} />
              </Suspense>
            )}

            {/* Lazy-mounted on first visit to 3D Desk, then persistent across tab switches */}
            {deskMounted && (
              <Suspense fallback={page === 'desk' ? <LoadingFallback label="3D Tezgâh hazırlanıyor..." /> : null}>
                <Workbench
                  active={page === 'desk'}
                  game={game}
                  settings={settings}
                  act={act}
                  notify={notify}
                  shop={() => go('shop')}
                  bench={() => go('bench')}
                />
              </Suspense>
            )}

            {page === 'bench' && (
              <BenchmarkView
                game={game}
                act={act}
                goDesk={() => go('desk')}
                goOrders={() => go('orders')}
              />
            )}

            {page === 'orders' && (
              <OrdersView
                game={game}
                act={act}
                goBench={() => go('bench')}
                goDesk={() => go('desk')}
              />
            )}

            <footer>
              <span>
                <i /> {writable ? 'Yerel kayıt etkin' : 'Geçici oturum'} ·{' '}
                {mode === 'sandbox' ? 'Sandbox Modu' : 'Kariyer Modu'}
              </span>
              <span>
                Kasa Açık! <b>/</b> v3.0
              </span>
            </footer>
          </main>
        </>
      )}

      <HowToPlayModal open={howToOpen} onClose={() => setHowToOpen(false)} />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={updateSettings}
        careerGame={careerGame}
        onResetMode={handleResetMode}
        onResetTraining={() => {
          resetTraining()
          setTrainingResetKey((k) => k + 1)
          notify('3D Montaj Eğitimi kaydı sıfırlandı.', false)
        }}
        onImportCareer={handleImportCareer}
        hasCorruptSave={!careerWritable}
      />

      {notice.text && (
        <div
          className={'toast ' + (notice.bad ? 'error' : '')}
          role={notice.bad ? 'alert' : 'status'}
          aria-live="polite"
          onMouseEnter={() => setToastPaused(true)}
          onMouseLeave={() => setToastPaused(false)}
          onFocus={() => setToastPaused(true)}
          onBlur={() => setToastPaused(false)}
        >
          <span className="toast-icon" aria-hidden="true">
            <Icon k={notice.bad ? 'alert' : 'check'} size={16} />
          </span>
          <div>{notice.text}</div>
          <button
            type="button"
            aria-label="Bildirimi kapat"
            onClick={() => {
              setToastPaused(false)
              setNotice((v) => ({ ...v, text: '' }))
            }}
          >
            <Icon k="close" size={15} />
          </button>
        </div>
      )}
    </>
  )
}

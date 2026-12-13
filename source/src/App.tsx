import { Portrait } from './components/ServiceArt'
import workshopImage from './assets/intro-workshop-with-tools.webp'
import './components/service.css'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { catalog, fmt, labels, money, parts, ramSlots } from './catalog'
import {
  activeOrder,
  analyzeRam,
  apply,
  buildCost,
  canTest,
  checkOrderRequirements,
  evaluateBuild,
  evaluateOrderChecklist,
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
import { loadTrainingSave, resetTraining } from './training/trainingStorage'
import { createSaveSession, SAVE_CONFLICT, SaveConflictError } from './saveSession'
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
  const reqChips = evaluateOrderChecklist(g, order)

  return (
    <section className="svc-panel svc-ticket">
      <div className="svc-row"><h2>Aktif sipariş</h2><button className="secondary" onClick={onOpenOrders}>Tüm teklifler</button></div>
      <div className="svc-person"><Portrait order={order}/><div><b>{order.customer}</b><p>{order.purpose}</p></div></div>
      <p>{order.note}</p>
      <div className="svc-values">
        <div><small>Ödeme</small><b>{money(order.budget)}</b></div>
        <div><small>Maliyet</small><b>{money(cost)}</b></div>
        <div><small>{canTest(g.build) ? 'Kâr' : 'Kalan bütçe'}</small><b className={profit < 0 ? 'text-warn' : 'text-good'}>{money(profit)}</b></div>
      </div>
      <div className="svc-chips">{reqChips.map(c => <span key={c.label} className={c.state === 'ok' ? 'text-good' : ''}>
        <Icon k={c.state === 'ok' ? 'check' : c.state === 'inv' ? 'box' : 'clock'} size={15}/>
        {c.label}{c.state === 'inv' && ' · stokta'}
      </span>)}</div>
    </section>
  )
}

export default function App() {
  const [gameSaves] = useState(createSaveSession)
  const [trainingSaves, setTrainingSaves] = useState(() => {
    const session = createSaveSession()
    loadTrainingSave(session.reader)
    return session
  })
  const [careerInit] = useState(() => load('career', gameSaves.reader))
  const [sandboxInit] = useState(() => load('sandbox', gameSaves.reader))

  const [carts, setCarts] = useState<Record<GameMode, Record<string, number>>>({ career: {}, sandbox: {} })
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
  const pendingGameReplacement = useRef(new Set<GameMode>())

  useEffect(() => {
    if (screen === 'app' && page === 'desk' && !deskMounted) {
      setDeskMounted(true)
    }
  }, [screen, page, deskMounted])

  const game = mode === 'sandbox' ? sandboxGame : careerGame
  const live = useRef(game)
  live.current = game
  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const writableRef = useRef({ career: careerWritable, sandbox: sandboxWritable })
  writableRef.current = { career: careerWritable, sandbox: sandboxWritable }
  const writable = mode === 'sandbox' ? sandboxWritable : careerWritable
  const warning = mode === 'sandbox' ? sandboxWarning : careerWarning

  const notify = useCallback((text: string, bad = true) => {
    setNotice((prev) => ({ text, bad, num: prev.num + 1 }))
    if (bad) playSound('error', settingsRef.current)
  }, [])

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
      if (pendingGameReplacement.current.has(live.current.mode)) {
        notify('Kayıt işlemi tamamlanıyor. Biraz sonra tekrar dene.')
        return false
      }
      try {
        const next = apply(live.current, a)
        live.current = next
        if (next.mode === 'sandbox') {
          setSandboxGame(next)
          if (writableRef.current.sandbox) {
            void gameSaves.write(store => save(next, store)).then(
              () => setSandboxWarning(''),
              error => setSandboxWarning(error instanceof SaveConflictError ? SAVE_CONFLICT : 'Sandbox kaydedilemedi. Bu oturumdaki ilerleme geçici.'),
            )
          }
        } else {
          setCareerGame(next)
          if (writableRef.current.career) {
            void gameSaves.write(store => save(next, store)).then(
              () => setCareerWarning(''),
              error => setCareerWarning(error instanceof SaveConflictError ? SAVE_CONFLICT : 'Oyun kaydedilemedi. Bu oturumdaki ilerleme geçici.'),
            )
          }
        }

        const curSettings = settingsRef.current
        if (a.type === 'install') playSound('mount', curSettings)
        else if (a.type === 'remove' || a.type === 'clearBuild') playSound('remove', curSettings)
        else if (a.type === 'paste') playSound('paste', curSettings)
        else if (a.type === 'checkout' || a.type === 'buy' || a.type === 'return' || a.type === 'rescue') playSound('buy', curSettings)
        else if (a.type === 'togglePower') playSound('power', curSettings)
        else if (a.type === 'test') playSound('bench', curSettings)
        else if (a.type === 'sell') playSound('sell', curSettings)
        else playSound('click', curSettings)

        notify(msg, false)
        return true
      } catch (e) {
        notify((e as Error).message, true)
        return false
      }
    },
    [gameSaves, notify]
  )

  const handleResetMode = async (targetMode: GameMode) => {
    if (pendingGameReplacement.current.has(targetMode)) return
    pendingGameReplacement.current.add(targetMode)
    try {
      const fresh = await gameSaves.write(store => resetSave(targetMode, store))
      if (targetMode === 'sandbox') {
        setSandboxGame(fresh)
        setCarts(prev => ({ ...prev, sandbox: {} }))
        setSandboxWritable(true)
        setSandboxWarning('')
      } else {
        setCareerGame(fresh)
        setCarts(prev => ({ ...prev, career: {} }))
        setCareerWritable(true)
        setCareerWarning('')
      }
      if (mode === targetMode) {
        live.current = fresh
      }
      notify(`${targetMode === 'sandbox' ? 'Sandbox' : 'Kariyer'} kaydı sıfırlandı.`, false)
    } catch (error) {
      notify(error instanceof SaveConflictError ? SAVE_CONFLICT : 'Tarayıcı depolamasına yazılamadı.')
    } finally {
      pendingGameReplacement.current.delete(targetMode)
    }
  }

  const handleImportCareer = async (jsonText: string) => {
    const imported = importSaveJson(jsonText, 'career')
    if (pendingGameReplacement.current.has('career')) throw new Error('Başka bir kayıt işlemi sürüyor.')
    pendingGameReplacement.current.add('career')
    try {
      await gameSaves.write(store => save(imported, store))
      setCareerWritable(true)
      setCareerWarning('')
    } catch (error) {
      if (error instanceof SaveConflictError) throw error
      setCareerWritable(false)
      setCareerWarning('İçe aktarılan kayıt tarayıcı depolamasına yazılamadı; bu oturum geçici.')
    } finally {
      pendingGameReplacement.current.delete('career')
    }
    setCareerGame(imported)
    setCarts(prev => ({ ...prev, career: {} }))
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
  const buildComplete = useMemo(() => canTest(game.build), [game.build])
  const orderCheck = useMemo(() => checkOrderRequirements(game), [game])
  const liveEval = useMemo(() => evaluateBuild(game.build, game.thermalPaste), [game.build, game.thermalPaste])
  const psuInsufficient = buildComplete && !liveEval.psuOk
  const testReady = buildComplete && liveEval.psuOk
  const baseInstalled = useMemo(
    () =>
      (['case', 'board', 'cpu', 'cooler', 'gpu', 'ssd', 'psu'] as const).filter((s) => Boolean(game.build[s])).length +
      (ramInfo.stickCount > 0 ? 1 : 0),
    [game.build, ramInfo.stickCount]
  )

  const nextAction = useMemo(() => {
    if (psuInsufficient) {
      return {
        label: 'Güç Kaynağını Değiştir',
        target: 'desk' as Page,
        hint: `Sistem ${liveEval.totalTdp} W gerektiriyor. Takılı ${liveEval.psuWattage} W güç kaynağı UstaBench için yetersiz.`,
      }
    }
    if (mode === 'career' && orderCheck.met) {
      return {
        label: 'Siparişi teslim et',
        target: 'orders' as Page,
        hint: 'Tüm sipariş koşulları sağlandı — teslimat masasında satışı tamamla.',
      }
    }
    if (testReady && game.benchmark === null) {
      return {
        label: 'Performansı ölç',
        target: 'bench' as Page,
        hint: 'Kurulum tamamlandı — performans, güç ve sıcaklık doğrulaması için testi çalıştır.',
      }
    }
    if (game.benchmark && testReady) {
      return mode === 'sandbox' ? {
        label: 'Test sonucunu gör', target: 'bench' as Page,
        hint: 'Sistemin ' + fmt(game.benchmark.score) + ' puan aldı. Parçaları değiştirip tekrar deneyebilirsin.',
      } : {
        label: 'Eksikleri gör', target: 'orders' as Page,
        hint: 'Test tamamlandı. Teslimat için hâlâ karşılanması gereken müşteri istekleri var.',
      }
    }
    if (inventoryCount > 0) {
      return {
        label: 'Montaja devam et',
        target: 'desk' as Page,
        hint: 'Envanterde ' + inventoryCount + ' parça hazır. Montajı 3D tezgâhta sürdür.',
      }
    }
    return {
      label: buildSlotsCount ? 'Eksik parçaları seç' : 'Kataloğu aç',
      target: 'shop' as Page,
      hint:
        mode === 'sandbox'
          ? 'Katalogdaki tüm parçalar ücretsiz. İstediğin sistemi topla ve performansını ölç.'
          : 'Müşterinin isteğine ve bütçesine göre parçaları seç. Ardından 3D tezgâhta montaja başla.',
    }
  }, [mode, orderCheck.met, testReady, psuInsufficient, liveEval, game.benchmark, buildSlotsCount, inventoryCount, baseInstalled])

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
            setTrainingSaves(createSaveSession())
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
            saveSession={trainingSaves}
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
                {warning !== SAVE_CONFLICT && <button className="subtle" onClick={() => handleResetMode(mode)}>
                  Kaydı Sıfırla ve Kalıcı Et
                </button>}
              </div>
            )}

            {page === 'home' && (
              <div className="svc">
                <div className="svc-row svc-head">
                  <h1>Atölye</h1><span>{mode === 'sandbox' ? 'Serbest atölye' : level.name + ' · ' + game.sales.length + ' teslimat'}</span>
                </div>
                <div className="svc-grid">
                  <section className="svc-panel svc-hero" style={{backgroundImage: 'linear-gradient(90deg, #09121efc, #0b1625db 44%, #0a142541),url(' + workshopImage + ')'}}>
                    <div className="svc-kicker">Sıradaki adım</div>
                    <h2>{nextAction.label}</h2>
                    <p>{nextAction.hint}</p>
                    <button className="primary" onClick={() => go(nextAction.target)}>{{shop:"Mağazaya git",desk:"Tezgâhı aç",bench:"UstaBench’i aç",orders:"Siparişleri aç",home:"Atölyeye dön"}[nextAction.target]} <Icon k="arrow"/></button>
                    <div className="svc-meter"><div className="svc-row"><b>Montaj</b><b>{baseInstalled} / 8</b></div>
                      <div>{Array.from({length:8},(_,i)=><i key={i} className={baseInstalled>i?'filled':''}/>)}</div>
                    </div>
                  </section>
                  {mode === 'sandbox' ? <section className="svc-panel svc-ticket">
                    <h2>Deneme sistemi</h2>
                    <p>Serbest modda müşteri ve bütçe sınırı yok. Farklı işlemcileri, bellekleri ve soğutucuları karşılaştırabilirsin.</p>
                    <div className="svc-values">
                      <div><small>Tahmini puan</small><b>{buildComplete ? fmt(liveEval.score) : '—'}</b></div>
                      <div><small>İşlemci</small><b>{game.build.cpu && game.build.cooler ? liveEval.cpuTemp + ' °C' : '—'}</b></div>
                      <div><small>Güç</small><b>{buildSlotsCount ? liveEval.totalTdp + ' W' : '—'}</b></div>
                    </div>
                    <button className="secondary" onClick={()=>go('desk')}>3D tezgâhı aç</button>
                  </section> : <Ticket g={game} onOpenOrders={() => go('orders')} />}
                </div>
                <div className="svc-links">
                  {(['shop','desk','bench'] as const).map((k,i)=><button key={k} onClick={()=>go(k)}>
                    <span><Icon k={k} size={24}/></span><div><b>{pages[k]}</b><small>{[
                      inventoryCount + ' parça envanterde',
                      baseInstalled === 8 ? 'Montaj tamamlandı' : (8-baseInstalled) + ' parça türü eksik',
                      psuInsufficient ? 'Güç yetersiz' : game.benchmark ? fmt(game.benchmark.score)+' puan' : testReady ? 'Teste hazır' : 'Montaj bekleniyor',
                    ][i]}</small></div><Icon k="chevronRight"/></button>)}
                </div>
                <details className="svc-panel svc-fold">
                  <summary>Takılı parçalar · {baseInstalled} / 8</summary>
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
                </details>
              </div>
            )}

            {page === 'shop' && (
              <Suspense fallback={<LoadingFallback label="Parça mağazası yükleniyor..." />}>
                <ShopView game={game} act={act} cart={carts[mode]}
                  setCart={cart => setCarts(prev => ({ ...prev, [mode]: cart }))}
                  goDesk={() => go('desk')} />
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
                goShop={() => go('shop')}
              />
            )}

            {page === 'orders' && (
              <OrdersView
                game={game}
                act={act}
                goBench={() => go('bench')}
                goShop={() => go('shop')}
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
        onResetTraining={async () => {
          try {
            if (!await trainingSaves.write(resetTraining)) throw new Error('Eğitim sıfırlanamadı. Tarayıcı depolamasına yazılamadı.')
            setTrainingResetKey((k) => k + 1)
            notify('3D Montaj Eğitimi kaydı sıfırlandı.', false)
          } catch (error) {
            notify((error as Error).message, true)
          }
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

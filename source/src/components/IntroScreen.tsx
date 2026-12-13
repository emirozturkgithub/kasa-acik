import type { Game } from '../game'
import type { GraphicsQuality, ThemeId } from '../storage'
import workshopBackground from '../assets/intro-workshop-with-tools.webp'
import { ThemePicker } from './ThemePicker'
import { IntroMotion } from './IntroMotion'

export function IntroScreen({
  careerGame,
  theme,
  graphicsQuality,
  onChangeTheme,
  onPlayCareer,
  onHowToPlay,
  onPlaySandbox,
  onTutorialMode,
  onSettings,
}: {
  careerGame: Game
  theme: ThemeId
  graphicsQuality: GraphicsQuality
  onChangeTheme: (theme: ThemeId) => void
  onPlayCareer: () => void
  onHowToPlay: () => void
  onPlaySandbox: () => void
  onTutorialMode: () => void
  onSettings: () => void
}) {
  const hasProgress =
    careerGame.sales.length > 0 ||
    Object.keys(careerGame.build).length > 0 ||
    Object.keys(careerGame.inventory).length > 0 ||
    careerGame.balance !== 25000

  return (
    <main className="intro-screen">
      <IntroMotion imageUrl={workshopBackground} quality={graphicsQuality} />

      <div className="intro-inner">
        <h1 className="intro-title">Kasa Açık<span>!</span></h1>

        <nav className="intro-menu" aria-label="Oyun modları">
          <button type="button" className="intro-action intro-action-primary" onClick={onPlayCareer}>
            {hasProgress ? 'Kariyere devam et' : 'Dükkânı aç'}
          </button>
          <button type="button" className="intro-action" onClick={onTutorialMode}>
            Montaj eğitimi
          </button>
          <button type="button" className="intro-action" onClick={onPlaySandbox}>
            Serbest atölye
          </button>
        </nav>

        <div className="intro-utilities" role="group" aria-label="Yardım ve ayarlar">
          <button type="button" className="intro-action" onClick={onSettings}>
            Ayarlar
          </button>
          <button type="button" className="intro-action intro-help" onClick={onHowToPlay}>
            Nasıl oynanır?
          </button>
        </div>
        <div className="intro-theme-picker">
          <p>Tema</p>
          <ThemePicker theme={theme} onChange={onChangeTheme} testIdPrefix="intro-theme" />
        </div>
      </div>
    </main>
  )
}

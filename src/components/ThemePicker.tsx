import { useId } from 'react'
import { THEMES, type ThemeId } from '../storage'

export function ThemePicker({
  theme,
  onChange,
  testIdPrefix = 'theme',
}: {
  theme: ThemeId
  onChange: (theme: ThemeId) => void
  testIdPrefix?: string
}) {
  const groupId = useId()

  return (
    <div className="theme-options" role="radiogroup" aria-label="Arayüz teması">
      {THEMES.map((option) => (
        <label className="theme-option" key={option.id}>
          <input
            type="radio"
            name={groupId}
            value={option.id}
            checked={theme === option.id}
            data-testid={`${testIdPrefix}-${option.id}`}
            onChange={() => onChange(option.id)}
          />
          <span className="theme-btn-dot" style={{ background: option.swatch }} aria-hidden="true" />
          <span>{option.short}</span>
        </label>
      ))}
    </div>
  )
}

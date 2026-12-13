import { Icon } from './Icons'
import { getOrderTemplateId, type Order } from '../game'

export function Portrait({ order }: { order: Order }) {
  const i = Math.abs(order.id - 1) % 3
  const longHair = ['Ece','Selin','İpek','Duru','Defne','Merve'].includes(order.customer.split(' ')[0])
  const style = longHair ? 1 : i === 1 ? 0 : i
  const hair = ['#34313f','#733d32','#27283a'][i]
  const skin = ['#f4ba88','#ffce9d','#c88a59'][i]
  return <svg className="svc-face" viewBox="0 0 80 80" aria-hidden="true">
    <circle cx="40" cy="40" r="40" fill={['#a9d3df','#f2c2ae','#cbbcec'][i]} />
    {longHair && <path fill={hair} d="M16 57Q10 6 40 7T64 58Z"/>}
    <path d="M7 84Q8 59 40 58T73 84" fill={['#286283','#b8534e','#5852a0'][i]}/>
    <path fill={skin} d="M33 47h14v14q-7 12-14 0z"/><ellipse cx="40" cy="36" rx="19" ry="23" fill={skin}/>
    <path fill={hair} d={['M20 36Q12 23 22 18L17 16Q24 6 42 8L53 5L51 10Q66 13 59 36L53 23Q41 29 26 24Z','M20 37Q16 9 39 10T60 38Q44 29 41 19Q36 31 20 37','M20 38Q9 31 16 23Q12 13 24 14Q28 3 36 9Q45 1 50 10Q66 7 62 21Q72 29 59 37L55 25Q38 30 24 24Z'][style]}/>
    <g fill="#30282a"><ellipse cx="32" cy="37" rx="2" ry="2.7"/><ellipse cx="48" cy="37" rx="2" ry="2.7"/></g>
    <path d="M35 47q5 5 10 0" fill="none" stroke="#884434" strokeWidth="2" strokeLinecap="round"/>
    {i===2 && <g stroke="#272331" strokeWidth="2" fill="none"><circle cx="32" cy="37" r="7"/><circle cx="48" cy="37" r="7"/><path d="M39 37h2"/></g>}
  </svg>
}

export function JobArt({ order }: { order: Order }) {
  const id = getOrderTemplateId(order) ?? ''
  return <svg className="svc-art" viewBox="0 0 160 130" aria-hidden="true">
    <g transform="rotate(-12 80 65)">
      <path d="M11 22h12m-6-6v12M132 106h13m-6-6v12" stroke="currentColor" strokeWidth="4" strokeLinecap="round"/>
      <circle cx="137" cy="25" r="4" fill="var(--accent-2)"/>
      {['video_editing_4k','stream_design_nv','photo_studio'].includes(id) ? <>
        <rect x="20" y="39" width="120" height="79" rx="11" fill="#101823"/>
        <path fill="#fff0c3" d="M22 29h116v22H22z"/><path stroke="#384956" strokeWidth="12" d="M45 29 29 51M75 29 59 51M105 29 89 51M135 29 119 51"/>
        <path fill="var(--accent-2)" d="M69 64v40l35-20z"/>
      </> : ['render_ai_3d','simulation'].includes(id) ? <>
        <path fill="currentColor" d="M26 40 80 13 134 40 80 68Z M26 48 76 75V125L26 97Z"/>
        <path fill="var(--accent-2)" d="M84 75 134 48V97L84 125Z"/>
      </> : <>
        <path fill="#131e2e" d="M24 55Q30 34 56 38H106Q130 36 136 62L148 98Q147 128 124 115L102 93H59L37 114Q10 129 11 97Z"/>
        <path fill={id==='esports_dual'?'var(--accent-2)':'currentColor'} d="M24 48Q30 27 56 31H106Q130 29 136 55L148 91Q147 121 124 108L102 86H59L37 107Q10 122 11 90Z"/>
        <path d="M46 49v24M34 61h24" stroke="#283442" strokeWidth="9" strokeLinecap="round"/><circle fill="#2a3440" cx="108" cy="66" r="7"/><circle fill="#f8fbff" cx="121" cy="52" r="7"/><rect x="68" y="43" width="24" height="7" rx="3" fill="#151e2b" opacity=".45"/>
      </>}
    </g>
  </svg>
}

export function CheckLine({ ok, title, note }: { ok: boolean; title: string; note: string }) {
  return <div className="svc-check">
    <span className={ok ? 'svc-pass' : 'svc-wait'} aria-label={ok ? 'Tamam' : 'Bekliyor'}><Icon k={ok ? 'check' : 'clock'}/></span>
    <div><b>{title}</b><small>{note}</small></div>
  </div>
}

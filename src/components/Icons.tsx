const paths = {
  home: 'M3 10 12 3l9 7v11H3z M8 21v-8h8v8',
  shop: 'M3 9 5 3h14l2 6v3c-1 2-4 2-5 0-2 2-5 2-7 0-2 2-5 2-6 0z M5 14v7h14v-7',
  desk: 'M3 15h18v4H3z M5 19v3m14-3v3 M5 12V3h12v9 M8 6h6m-6 3h3',
  bench: 'M2 13h5l3-8 4 15 3-9 2 2h3',
  orders: 'M7 4H4v17h16V4h-3 M8 2h8v4H8z M8 11h8m-8 5h6',
  chip: 'M6 6h12v12H6z M9 9h6v6H9z M9 2v4m6-4v4M9 18v4m6-4v4M2 9h4m-4 6h4m12-6h4m-4 6h4',
  wallet: 'M3 6h16v3H3z M3 8v12h18V9H4 M16 13h5v4h-5z',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  arrowLeft: 'M19 12H5m6 6-6-6 6-6',
  box: 'M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5m-9 5v10',
  user: 'M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M4 21v-2c0-7 16-7 16 0v2',
  check: 'm4 12 5 5L20 6',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
  play: 'M7 5v14l12-7z',
  book: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20 M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z',
  infinity: 'M18.178 8c5.096 0 5.096 8 0 8-5.095 0-7.133-8-12.739-8-4.585 0-4.585 8 0 8 5.606 0 7.644-8 12.74-8z',
  grad: 'M22 10v6M2 10l10-5 10 5-10 5z M6 12v5c3 3 9 3 12 0v-5',
  volumeOn: 'M11 5 6 9H2v6h4l5 4z M15.54 8.46a5 5 0 0 1 0 7.07 M19.07 4.93a10 10 0 0 1 0 14.14',
  volumeOff: 'M11 5 6 9H2v6h4l5 4z M22 9l-6 6 M16 9l6 6',
  plus: 'M12 5v14M5 12h14',
  star: 'M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.3 6.8 19.1l1-5.8-4.3-4.1 5.9-.9z',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M21 21l-4.35-4.35',
  filter: 'M3 5h18l-7 8v5l-4 2v-7z',
  compare: 'M10 4H4v16h6V4z M20 8h-6v12h6V8z M12 2v20',
  undo: 'M3 7v6h6 M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13',
  alert: 'M12 3L2 20h20L12 3z M12 9v5 M12 17h.01',
  wrench: 'M14.7 6.3a4 4 0 0 0-5.4 5.4l-5.6 5.6a1.5 1.5 0 1 0 2.1 2.1l5.6-5.6a4 4 0 0 0 5.4-5.4l-2.3 2.3-2.1-2.1z',
  power: 'M12 2v10 M18.4 6.6a9 9 0 1 1-12.8 0',
  close: 'M18 6 6 18 M6 6l12 12',
  layers: 'M12 2 2 7l10 5 10-5-10-5z M2 12l10 5 10-5 M2 17l10 5 10-5',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7v5l3 2',
  droplet: 'M12 2.7 6.3 10.1a7 7 0 1 0 11.4 0L12 2.7z',
  rotateCcw: 'M3 12a9 9 0 1 0 3-6.7L3 8 M3 3v5h5',
  rotateCw: 'M21 12a9 9 0 1 1-3-6.7L21 8 M21 3v5h-5',
  focus: 'M4 9V5h4 M20 9V5h-4 M4 15v4h4 M20 15v4h-4 M12 9v6 M9 12h6',
  target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M12 2v3m0 14v3M2 12h3m14 0h3',
  cable: 'M7 4v4 M11 4v4 M5 8h8v3a4 4 0 0 1-8 0V8z M9 15v2a3 3 0 0 0 6 0v-7a3 3 0 0 1 6 0v6',
  chevronLeft: 'M15 18l-6-6 6-6',
  chevronRight: 'M9 18l6-6-6-6',
  chevronUp: 'M18 15l-6-6-6 6',
  chevronDown: 'M6 9l6 6 6-6',
  trash: 'M3 6h18 M8 6V4h8v2 M6 6l1 14h10l1-14 M10 11v6 M14 11v6',
  eye: 'M2 12s3.8-7 10-7 10 7 10 7-3.8 7-10 7-10-7-10-7z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  external: 'M7 17 17 7 M8 7h9v9',
} as const

export type IconName = keyof typeof paths

export function Icon({ k, size = 18 }: { k: IconName; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[k]} />
    </svg>
  )
}

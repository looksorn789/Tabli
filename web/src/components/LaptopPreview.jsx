import { SiteScreen } from './SitePreview.jsx'

// A website on a laptop, on a table in a softly lit room. Takes what SiteScreen takes; `children` go on top.

// Out of focus, so the website is what you look at.
function Room() {
  return (
    <svg aria-hidden="true" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full">
      <defs>
        <linearGradient id="room-wall" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e6dccf" />
          <stop offset=".55" stopColor="#cfc0ae" />
          <stop offset="1" stopColor="#b7a591" />
        </linearGradient>
        <linearGradient id="room-table" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d9ccbc" />
          <stop offset="1" stopColor="#b5a390" />
        </linearGradient>
        <linearGradient id="room-clay" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#f0e8dd" />
          <stop offset=".6" stopColor="#d3c5b4" />
          <stop offset="1" stopColor="#a39180" />
        </linearGradient>
        <filter id="room-soft" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
        <filter id="room-shade" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="40" />
        </filter>
      </defs>
      <rect width="1600" height="900" fill="url(#room-wall)" />
      <path d="M-100 -100 L620 -100 L180 760 L-100 760 Z" fill="#fff" opacity=".28" filter="url(#room-shade)" />
      <rect y="730" width="1600" height="170" fill="url(#room-table)" filter="url(#room-soft)" />
      <g filter="url(#room-soft)">
        <g fill="none" stroke="#6f7a56" strokeWidth="5">
          <path d="M92 420 C96 270 130 130 236 20" />
          <path d="M84 420 C70 290 40 190 -20 110" />
        </g>
        <g fill="#7d8963">
          {[[104, 330, -50], [132, 296, 30], [112, 250, -45], [156, 214, 35], [146, 160, -40], [196, 130, 40], [186, 84, -30], [232, 48, 45], [62, 300, 50], [40, 250, -20], [48, 200, 55], [6, 168, -15]].map(([x, y, turn]) => (
            <ellipse key={`${x} ${y}`} cx={x} cy={y} rx="36" ry="11" transform={`rotate(${turn} ${x} ${y})`} />
          ))}
        </g>
        <path d="M58 400 h62 c2 60 74 110 74 220 c0 110 -44 170 -105 170 s-105 -60 -105 -170 c0 -110 72 -160 74 -220 Z" fill="url(#room-clay)" />
        <path d="M1452 610 h210 c0 100 -40 160 -105 160 s-105 -60 -105 -160 Z" fill="url(#room-clay)" />
        <ellipse cx="1557" cy="610" rx="105" ry="17" fill="#9c8b79" />
      </g>
      <ellipse cx="800" cy="850" rx="660" ry="34" fill="#4a3d30" opacity=".55" filter="url(#room-shade)" />
    </svg>
  )
}

export default function LaptopPreview({ children, ...screen }) {
  return (
    <div className="relative aspect-video overflow-hidden rounded-2xl bg-[#cfc0ae]">
      <Room />
      <div className="absolute top-[8%] left-1/2 w-[78%] -translate-x-1/2">
        <div className="rounded-t-[2.6%_4%] bg-[#0b0b0c] p-[1.7%] pb-[2.2%] shadow-[0_0_0_1px_#3a3a3d]">
          <div className="overflow-hidden rounded-[2px]">
            <SiteScreen {...screen} />
          </div>
        </div>
        <div aria-hidden="true" className="relative -mx-[8%] h-3 rounded-b-[40%_100%] bg-gradient-to-b from-[#d5d5d8] via-[#a5a5aa] to-[#66666b] shadow-[0_14px_22px_-6px_rgb(40_30_20/.6)] sm:h-4">
          <span className="absolute left-1/2 h-1/2 w-[16%] -translate-x-1/2 rounded-b-lg bg-[#87878c]" />
        </div>
      </div>
      {children}
    </div>
  )
}

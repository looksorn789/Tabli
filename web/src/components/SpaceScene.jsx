// The drawn night sky beside the sign-up form: planets, stars and shooting stars.

// Scattered the same way on every visit (a tiny seeded random generator).
function scatter(count, seed) {
  let n = seed
  const next = () => (n = (n * 16807) % 2147483647) / 2147483647
  return Array.from({ length: count }, () => ({
    x: Math.round(next() * 800),
    y: Math.round(next() * 1000),
    r: +(0.6 + next() * 1.5).toFixed(2),
    o: +(0.3 + next() * 0.6).toFixed(2),
  }))
}
const stars = scatter(170, 42)

const sparkles = [
  [710, 115, 24],
  [590, 880, 13],
  [668, 760, 20],
  [420, 545, 12],
  [470, 640, 14],
]
// x, y of the bright head, then how far the tail reaches back.
const meteors = [
  [745, 325, 175, 205],
  [660, 660, 62, 74],
  [505, 795, 105, 125],
]

export default function SpaceScene({ className = '' }) {
  return (
    <svg
      viewBox="0 0 800 1000"
      preserveAspectRatio="xMinYMin slice"
      aria-hidden="true"
      className={`pointer-events-none ${className}`}
    >
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0.6" y2="1">
          <stop stopColor="#0d0322" />
          <stop offset="0.55" stopColor="#1d0745" />
          <stop offset="1" stopColor="#12032b" />
        </linearGradient>
        <radialGradient id="nebula">
          <stop stopColor="#6d28d9" stopOpacity="0.6" />
          <stop offset="1" stopColor="#6d28d9" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="blue-glow">
          <stop offset="0.72" stopColor="#38bdf8" stopOpacity="0.55" />
          <stop offset="1" stopColor="#38bdf8" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="blue" x1="0.2" y1="0.1" x2="0.8" y2="0.9">
          <stop stopColor="#27307f" />
          <stop offset="0.5" stopColor="#2f8fc4" />
          <stop offset="1" stopColor="#a5eef3" />
        </linearGradient>
        <linearGradient id="moon" x1="0.3" y1="0" x2="0.65" y2="1">
          <stop stopColor="#4c2a80" />
          <stop offset="0.55" stopColor="#a878cf" />
          <stop offset="1" stopColor="#efdcfa" />
        </linearGradient>
        <radialGradient id="moon-glow">
          <stop offset="0.4" stopColor="#c084fc" stopOpacity="0.55" />
          <stop offset="1" stopColor="#c084fc" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ember" x1="0.2" y1="0.1" x2="0.8" y2="1">
          <stop offset="0.35" stopColor="#1d0745" />
          <stop offset="1" stopColor="#c26bb0" />
        </linearGradient>
        <radialGradient id="star-glow">
          <stop stopColor="#fff" />
          <stop offset="0.25" stopColor="#d8ccff" stopOpacity="0.6" />
          <stop offset="1" stopColor="#a78bfa" stopOpacity="0" />
        </radialGradient>
        {meteors.map(([x, y, dx, dy], i) => (
          <linearGradient key={i} id={`tail-${i}`} gradientUnits="userSpaceOnUse" x1={x} y1={y} x2={x - dx} y2={y - dy}>
            <stop stopColor="#fff" stopOpacity="0.9" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
        ))}
        <clipPath id="blue-clip">
          <circle cx="140" cy="95" r="350" />
        </clipPath>
        <clipPath id="moon-clip">
          <circle cx="590" cy="430" r="92" />
        </clipPath>
      </defs>

      <rect width="800" height="1000" fill="url(#sky)" />
      <ellipse cx="560" cy="430" rx="380" ry="340" fill="url(#nebula)" />
      <ellipse cx="330" cy="860" rx="420" ry="260" fill="url(#nebula)" opacity="0.7" />
      <path
        d="M0 720C50 560 190 600 300 610S470 580 455 500 380 420 330 380L0 420Z"
        fill="#4c1d95"
        opacity="0.22"
      />

      {stars.map((s, i) => (
        <circle
          key={i}
          cx={s.x}
          cy={s.y}
          r={s.r}
          fill="#fff"
          opacity={s.o}
          className={i % 6 === 0 ? 'star-twinkle' : undefined}
          style={i % 6 === 0 ? { animationDelay: `${-(i % 7)}s` } : undefined}
        />
      ))}

      {/* The big blue planet */}
      <circle cx="140" cy="95" r="440" fill="url(#blue-glow)" />
      <circle cx="140" cy="95" r="350" fill="url(#blue)" />
      <g clipPath="url(#blue-clip)" fill="#1b2a72">
        <path
          opacity="0.35"
          d="M-20 130C40 110 70 160 120 165S200 130 235 165 300 220 350 205 440 235 405 280 300 270 255 290 180 250 130 262 60 215 10 235L-30 240Z"
        />
        <path
          opacity="0.4"
          d="M130-20C150 40 220 30 250 70S330 95 360 130 440 150 430 190 500 200 520 160V-40Z"
        />
        <path opacity="0.45" d="M-20 320C30 300 80 320 85 360S130 400 95 425 20 400-20 420Z" />
        <path opacity="0.3" d="M-10 20C30 10 75 25 80 60S30 100-10 85Z" />
        <ellipse opacity="0.35" cx="215" cy="222" rx="24" ry="13" transform="rotate(18 215 222)" />
        <path opacity="0.18" d="M170 350C220 320 270 345 320 330S420 330 400 380 250 440 190 420 140 370 170 350Z" />
      </g>
      <g fill="none" stroke="#d6c8ff" strokeWidth="1.3">
        <path opacity="0.4" d="M-10 150C160 220 360 320 480 318S560 255 474 210" />
        <path opacity="0.28" d="M-10 182C170 250 440 372 570 368S660 280 484 205" />
      </g>

      {/* The purple moon */}
      <g className="hero-float">
        <circle cx="600" cy="445" r="185" fill="url(#moon-glow)" />
        <circle cx="590" cy="430" r="92" fill="url(#moon)" />
        <g clipPath="url(#moon-clip)" fill="#4c1d95">
          <circle opacity="0.3" cx="510" cy="405" r="28" />
          <circle opacity="0.28" cx="635" cy="388" r="18" />
          <circle opacity="0.18" cx="585" cy="484" r="24" />
          <circle opacity="0.18" cx="622" cy="462" r="11" />
        </g>
      </g>
      <circle cx="275" cy="725" r="58" fill="url(#ember)" />

      {meteors.map(([x, y, dx, dy], i) => (
        <g key={i}>
          <line x1={x} y1={y} x2={x - dx} y2={y - dy} stroke={`url(#tail-${i})`} strokeWidth="3" strokeLinecap="round" />
          <circle cx={x} cy={y} r="14" fill="url(#star-glow)" />
        </g>
      ))}
      {sparkles.map(([x, y, s], i) => (
        <g key={i} className="star-twinkle" style={{ animationDelay: `${-i * 1.3}s` }}>
          <circle cx={x} cy={y} r={s} fill="url(#star-glow)" opacity="0.6" />
          <path
            transform={`translate(${x} ${y}) scale(${s})`}
            d="M0-1Q.06-.06 1 0Q.06.06 0 1Q-.06.06-1 0Q-.06-.06 0-1Z"
            fill="#e4dcff"
          />
        </g>
      ))}
    </svg>
  )
}

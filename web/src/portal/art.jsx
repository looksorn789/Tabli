import { useId } from 'react'

// Drawings for the dashboard.

// Soft circles in a card's corner. The card needs `relative overflow-hidden`.
export const Glow = ({ className }) => (
  <span aria-hidden="true" className={`pointer-events-none absolute rounded-full border border-accent/25 bg-gradient-to-br from-accent/35 to-accent/5 ${className}`} />
)

export function Rocket({ className }) {
  const id = useId()
  return (
    <svg viewBox="0 0 96 96" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={id} x1="0" y1="1" x2="1" y2="0">
          <stop stopColor="#c4b5fd" />
          <stop offset=".6" stopColor="#fff" />
        </linearGradient>
      </defs>
      <g transform="rotate(45 48 48)">
        <path d="M41 74h14l-7 20z" fill="#fdba74" />
        <path d="M44 74h8l-4 11z" fill="#fff7ed" />
        <path d="M33 46 20 62v12l15-8zM63 46l13 16v12l-15-8z" fill="#a78bfa" />
        <path d="M48 2c13 11 18 26 18 40 0 13-4 23-8 31H38c-4-8-8-18-8-31C30 28 35 13 48 2z" fill={`url(#${id})`} />
        <path d="M48 2c6 5 10 11 13 17H35C38 13 42 7 48 2z" fill="#fb923c" />
        <circle cx="48" cy="37" r="9" fill="#6d28d9" stroke="#ddd6fe" strokeWidth="4" />
      </g>
    </svg>
  )
}

export function LaptopArt({ className }) {
  const id = useId()
  return (
    <svg viewBox="0 0 320 180" aria-hidden="true" className={className}>
      <defs>
        <radialGradient id={`${id}g`}>
          <stop stopColor="#7c3aed" stopOpacity=".5" />
          <stop offset="1" stopColor="#7c3aed" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}s`} x1="0" y1="1" x2="1" y2="0">
          <stop stopColor="#5b21b6" />
          <stop offset="1" stopColor="#1e1238" />
        </linearGradient>
        <linearGradient id={`${id}b`} x1="0" x2="1">
          <stop stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#4c1d95" />
        </linearGradient>
        <linearGradient id={`${id}c`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#a78bfa" />
          <stop offset="1" stopColor="#6d28d9" />
        </linearGradient>
      </defs>
      <ellipse cx="160" cy="122" rx="158" ry="56" fill={`url(#${id}g)`} />
      <path d="M112 30 238 12q7-1 6 6l-17 88-133 18 13-88q1-5 5-6z" fill={`url(#${id}s)`} stroke="#8b5cf6" strokeWidth="2" />
      <path d="M94 124 227 106l28 26q3 4-3 5L64 163q-7 1-3-5z" fill={`url(#${id}b)`} />
      <path d="m103 128 117-16 14 13-138 19z" fill="#1e1238" opacity=".75" />
      <path d="M61 158q-3 5 3 5l188-26q5-1 4-4v5q0 3-5 4L65 169q-6 1-4-11z" fill="#4c1d95" />
      <circle cx="240" cy="88" r="33" fill="#4c1d95" />
      <circle cx="236" cy="86" r="33" fill={`url(#${id}c)`} />
      <path d="m222 87 10 10 19-21" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

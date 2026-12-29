import { useCallback } from 'react'
import ChatBox from '../components/ChatBox.jsx'
import { portal } from './api.js'

export default function Chat({ onChatRead }) {
  const load = useCallback((query) => portal(`/chat${query}`), [])
  const post = useCallback((text) => portal('/chat', 'POST', { text }), [])
  return (
    <div>
      <h1 className="text-3xl font-semibold tracking-tight">Chat</h1>
      <p className="mt-1 text-muted">Message us here. If we’re away, your message is saved and we’ll answer when we’re back.</p>
      <ChatBox me="client" load={load} post={post} onRead={onChatRead} empty="Say hi, or ask us anything about your website." className="mt-6 h-[min(38rem,calc(100svh-17rem))] min-h-80" />
    </div>
  )
}

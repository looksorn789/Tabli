import { useCallback } from 'react'
import ChatBox from '../components/ChatBox.jsx'
import { portal } from './api.js'

export default function Chat({ onChatRead }) {
  const load = useCallback((query) => portal(`/chat${query}`), [])
  const post = useCallback((text) => portal('/chat', 'POST', { text }), [])
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">Chat</h1>
      <p className="mt-1 text-muted max-sm:hidden">Message us here. If we’re away, your message is saved and we’ll answer when we’re back.</p>
      <ChatBox me="client" load={load} post={post} onRead={onChatRead} empty="Say hi, or ask us anything about your website. If we’re away, we’ll answer when we’re back." className="mt-3 min-h-60 flex-1 sm:mt-6" />
    </div>
  )
}

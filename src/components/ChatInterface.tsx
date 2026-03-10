import { useState, useEffect, useRef } from 'react';
import { Send, User, Bot, Headphones, CheckCircle2, X, ChevronDown } from 'lucide-react';
import {
  listMessages,
  sendAdminMessage,
  setConversationStatus,
  type Conversation,
  type Message,
  type MessageSender,
} from '../lib/helpdeskApi';

interface ChatInterfaceProps {
  conversation: Conversation;
  onStatusChange: () => void;
  onClose?: () => void;
}

export function ChatInterface({ conversation, onStatusChange, onClose }: ChatInterfaceProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [agentName, setAgentName] = useState('');
  const [sending, setSending] = useState(false);
  const [statusLoading, setStatusLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const justSentRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      const data = await listMessages(conversation.conversation_id);
      if (cancelled) return;
      // copy message objects to avoid reference reuse causing unwanted re-renders
      setMessages(data.map((m) => ({ ...m })));
    };

    tick();
    const savedName = localStorage.getItem('agent_name') || '';
    setAgentName(savedName);

    // Auto-update status ke IN_PROGRESS jika pending
    if (
      conversation.status === 'BOT' ||
      conversation.status === 'WAITING_HELPDESK' ||
      conversation.status === 'PENDING'
    ) {
      setConversationStatus(conversation.conversation_id, 'IN_PROGRESS', savedName || undefined).then(onStatusChange);
    }

    const interval = window.setInterval(tick, 2000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [conversation.conversation_id]);

  // keep track whether user is near bottom; only auto-scroll when user is at bottom
  const handleScroll = () => {
    const el = messagesContainerRef.current;
    if (!el) return;
    const threshold = 120; // px from bottom to still consider "at bottom"
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < threshold;
    setIsAtBottom(atBottom);
  };

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    // prefer scrolling container to its bottom for smoother control
    const el = messagesContainerRef.current;
    if (el) {
      try {
        el.scrollTo({ top: el.scrollHeight, behavior });
        return;
      } catch {
        // fallback
      }
    }
    messagesEndRef.current?.scrollIntoView({ behavior });
  };

  useEffect(() => {
    if (isAtBottom) {
      scrollToBottom();
      justSentRef.current = false;
    }
  }, [messages, isAtBottom]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !agentName.trim()) return;

    setSending(true);
    localStorage.setItem('agent_name', agentName);

    if (conversation.status === 'BOT' || conversation.status === 'WAITING_HELPDESK' || conversation.status === 'PENDING') {
      await setConversationStatus(conversation.conversation_id, 'IN_PROGRESS', agentName);
      onStatusChange();
    }

    // mark that agent just sent a message so we can force-scroll once
    justSentRef.current = true;
    await sendAdminMessage(conversation.conversation_id, newMessage.trim());

    // refresh messages immediately so admin reply shows without reload
    try {
      const latest = await listMessages(conversation.conversation_id);
      setMessages(latest.map((m) => ({ ...m })));
      // ensure we scroll to show the message the agent just sent
      scrollToBottom('smooth');
      justSentRef.current = false;
    } catch (e) {
      // ignore
    }

    setNewMessage('');
    setSending(false);
    onStatusChange();
  };

  const handleStatusChange = async (newStatus: 'in_progress' | 'resolved') => {
    setStatusLoading(true);
    const mapped = newStatus === 'in_progress' ? 'IN_PROGRESS' : 'CLOSED';
    await setConversationStatus(
      conversation.conversation_id,
      mapped,
      mapped === 'IN_PROGRESS' ? agentName : conversation.assigned_to
    );
    setStatusLoading(false);
    onStatusChange();
  };

  const getSenderIcon = (sender: MessageSender) => {
    switch (sender) {
      case 'USER':
        return <User className="w-5 h-5" />;
      case 'BOT':
        return <Bot className="w-5 h-5" />;
      case 'ADMIN':
        return <Headphones className="w-5 h-5" />;
      default:
        return <User className="w-5 h-5" />;
    }
  };

  const getSenderColor = (sender: MessageSender) => {
    switch (sender) {
      case 'USER':
        return 'bg-gray-200 text-gray-800';
      case 'BOT':
        return 'bg-purple-100 text-purple-800';
      case 'ADMIN':
        return 'bg-blue-100 text-blue-800';
      default:
        return 'bg-gray-200 text-gray-800';
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-gray-50">
      <div className="relative bg-white border-b border-gray-200 p-4 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">{conversation.user_id}</h2>
          <p className="text-sm text-gray-500">{conversation.conversation_id}</p>
        </div>

        {/* right-side controls (status buttons) */}
        <div className="flex gap-2 items-center mr-12">
          {(conversation.status === 'BOT' || conversation.status === 'WAITING_HELPDESK') && (
            <button
              onClick={() => handleStatusChange('in_progress')}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
            >
              Ambil Chat
            </button>
          )}
          {conversation.status === 'IN_PROGRESS' && (
            statusLoading ? (
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 border-4 border-green-600 border-t-transparent rounded-full animate-spin" />
                <span>Selesaikan...</span>
              </div>
            ) : (
              <button
                onClick={() => handleStatusChange('resolved')}
                className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors text-sm font-medium flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                Selesaikan
              </button>
            )
          )}
        </div>

        {/* absolute-positioned close button at top-right, vertically centered */}
        <button
          onClick={() => onClose?.()}
          title="Close chat"
          aria-label="Close chat"
          className="absolute right-4 top-1/2 -translate-y-1/2 p-2 rounded-full bg-gray-100 border border-gray-200 text-gray-700 shadow-sm hover:bg-gray-200 transition"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div
        ref={messagesContainerRef}
        onScroll={handleScroll}
        className="relative flex-1 overflow-y-auto p-6 space-y-4"
      >
        {messages.map((message) => (
          <div
            key={message.id}
            className={`flex gap-3 ${message.sender === 'ADMIN' ? 'justify-end' : 'justify-start'}`}
          >
            {message.sender !== 'ADMIN' && (
              <div className={`w-10 h-10 rounded-full flex items-center justify-center ${getSenderColor(message.sender)}`}>
                {getSenderIcon(message.sender)}
              </div>
            )}
            <div
              className={`max-w-lg ${
                message.sender === 'ADMIN' ? 'bg-blue-600 text-white' : 'bg-white text-gray-900'
              } rounded-2xl px-4 py-3 shadow-sm`}
            >
              <p className="text-xs font-medium mb-1 opacity-75">
                {message.sender === 'ADMIN' ? agentName || 'Admin' : message.sender}
              </p>
              <p className="text-sm leading-relaxed">{message.message}</p>
              <p className="text-xs opacity-60 mt-1">
                {new Date(message.created_at).toLocaleTimeString('id-ID', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </p>
            </div>
            {message.sender === 'ADMIN' && (
              <div className={`w-10 h-10 rounded-full flex items-center justify-center ${getSenderColor(message.sender)}`}>
                {getSenderIcon(message.sender)}
              </div>
            )}
          </div>
        ))}
        <div ref={messagesEndRef} />
        {!isAtBottom && (
          <button
            onClick={() => {
              scrollToBottom('smooth');
              setIsAtBottom(true);
            }}
            aria-label="Scroll to bottom"
            className="absolute right-4 bottom-4 z-10 bg-blue-600 text-white rounded-full p-3 shadow-lg hover:bg-blue-700 transition"
          >
            <ChevronDown className="w-5 h-5" />
          </button>
        )}
      </div>

      {conversation.status !== 'CLOSED' && (
        <div className="bg-white border-t border-gray-200 p-4">
          <form onSubmit={handleSendMessage} className="space-y-3">
            {!localStorage.getItem('agent_name') && (
              <input
                type="text"
                value={agentName}
                onChange={(e) => setAgentName(e.target.value)}
                placeholder="Nama Anda..."
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            )}
            <div className="flex gap-2">
              <input
                type="text"
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                placeholder="Ketik pesan..."
                disabled={sending || !agentName.trim()}
                className="flex-1 px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-100 disabled:cursor-not-allowed"
              />
              <button
                type="submit"
                disabled={sending || !newMessage.trim() || !agentName.trim()}
                className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center gap-2 font-medium"
              >
                <Send className="w-5 h-5" />
                Kirim
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

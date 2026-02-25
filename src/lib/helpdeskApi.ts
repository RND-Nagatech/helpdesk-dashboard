export async function deleteConversation(conversationId: string) {
  await apiRequest(`/api/conversations/${encodeURIComponent(conversationId)}`, {
    method: 'DELETE',
  });
}
import { getAuthToken } from './auth';

export type DashboardFilter = 'all' | 'pending' | 'in_progress' | 'resolved';

export type ConversationStatus =
  | 'BOT'
  | 'WAITING_HELPDESK'
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'ON_PROGRESS'
  | 'CLOSED'
  | 'RESOLVED';
export type ConversationPriority = 'normal' | 'high' | 'urgent';

export type Conversation = {
  conversation_id: string;
  user_id: string;
  status: ConversationStatus;
  source: string;
  created_at: string;
  updated_at: string;
  assigned_to: string | null;
  priority: ConversationPriority;
};

export type MessageSender = 'USER' | 'BOT' | 'ADMIN';
export type Message = {
  id: string;
  conversation_id: string;
  sender: MessageSender;
  message: string;
  created_at: string;
  is_read: boolean;
};

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAuthToken();
  const headers = new Headers(init?.headers);
  headers.set('content-type', 'application/json');
  if (token) headers.set('authorization', `Bearer ${token}`);

  const res = await fetch(path, { ...init, headers });
  const data: unknown = await res.json().catch(() => null);

  if (!res.ok) {
    const message =
      typeof data === 'object' && data !== null && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : 'Request gagal';
    throw new Error(message);
  }
  return data as T;
}

export async function listConversations(filter: DashboardFilter): Promise<Conversation[]> {
  const qs = new URLSearchParams({ filter });
  return apiRequest<Conversation[]>(`/api/conversations?${qs.toString()}`);
}

export async function listMessages(conversationId: string): Promise<Message[]> {
  return apiRequest<Message[]>(`/api/conversations/${encodeURIComponent(conversationId)}/messages`);
}

export async function sendAdminMessage(conversationId: string, message: string) {
  await apiRequest(`/api/conversations/${encodeURIComponent(conversationId)}/messages`, {
    method: 'POST',
    body: JSON.stringify({ sender: 'ADMIN', message }),
  });
}

export async function setConversationStatus(
  conversationId: string,
  status: ConversationStatus,
  assigned_to?: string | null
): Promise<Conversation> {
  return apiRequest<Conversation>(`/api/conversations/${encodeURIComponent(conversationId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, assigned_to }),
  });
}


import { useState, useRef } from 'react';
import { toast } from 'react-toastify';
import { Clock, Mail, Trash2 } from 'lucide-react';
import { Conversation, deleteConversation } from '../lib/helpdeskApi';


interface ConversationListProps {
  conversations: Conversation[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onRefresh?: () => void;
}

export function ConversationList({ conversations, selectedId, onSelect, onRefresh }: ConversationListProps) {
  const [showDelete, setShowDelete] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const swipeRefs = useRef<{ [key: string]: number }>({});
  const handleDelete = async (conversation_id: string) => {
    setConfirmId(conversation_id);
  };
  const confirmDelete = async () => {
    if (confirmId) {
      await deleteConversation(confirmId);
      if (selectedId === confirmId) onSelect('');
      setConfirmId(null);
      setShowDelete(null);
      toast.success('Percakapan berhasil dihapus!');
      if (onRefresh) onRefresh();
    }
  };
  const cancelDelete = () => {
    setConfirmId(null);
    setShowDelete(null);
  };
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'BOT':
      case 'WAITING_HELPDESK':
      case 'PENDING':
        return 'bg-amber-100 text-amber-800';
      case 'IN_PROGRESS':
        return 'bg-blue-100 text-blue-800';
      case 'CLOSED':
        return 'bg-green-100 text-green-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'BOT':
      case 'WAITING_HELPDESK':
      case 'PENDING':
        return 'Menunggu';
      case 'IN_PROGRESS':
        return 'Diproses';
      case 'CLOSED':
        return 'Selesai';
      default:
        return status;
    }
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return 'Baru saja';
    if (diffMins < 60) return `${diffMins} menit lalu`;
    if (diffHours < 24) return `${diffHours} jam lalu`;
    if (diffDays < 7) return `${diffDays} hari lalu`;
    return date.toLocaleDateString('id-ID');
  };

  return (
    <div className="w-96 border-r border-gray-200 bg-white flex flex-col">
      <div className="p-6 border-b border-gray-200">
        <h1 className="text-2xl font-semibold text-gray-900">Helpdesk</h1>
        <p className="text-sm text-gray-500 mt-1">Kelola percakapan pelanggan</p>
      </div>

      <div className="flex-1 overflow-y-auto">
        {conversations.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full p-6 text-center">
            <Mail className="w-12 h-12 text-gray-300 mb-3" />
            <p className="text-gray-500 text-sm">Belum ada percakapan</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {conversations.map((conv) => (
              <div key={conv.conversation_id} className="relative">
                <button
                  onClick={() => onSelect(conv.conversation_id)}
                  className={`w-full p-4 text-left hover:bg-gray-50 transition-colors ${
                    selectedId === conv.conversation_id ? 'bg-blue-50 border-l-4 border-blue-500' : ''
                  }`}
                >
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex-1 min-w-0">
                      <h3 className="font-medium text-gray-900 truncate">{conv.user_id}</h3>
                      <p className="text-xs text-gray-500 truncate">{conv.conversation_id}</p>
                    </div>
                    <div className="flex flex-col items-end">
                      <span
                        className={`ml-2 px-2 py-1 text-xs font-medium rounded-full whitespace-nowrap ${getStatusColor(
                          conv.status
                        )}`}
                      >
                        {getStatusText(conv.status)}
                      </span>
                      {(conv.status === 'CLOSED' || conv.status === 'RESOLVED') && (
                        <button
                          onClick={e => {
                            e.stopPropagation();
                            handleDelete(conv.conversation_id);
                          }}
                          className="mt-2 p-1 bg-red-100 hover:bg-red-200 rounded-full text-red-600 z-10"
                          title="Hapus percakapan"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center text-xs text-gray-400">
                    <Clock className="w-3 h-3 mr-1" />
                    {formatTime(conv.updated_at)}
                  </div>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Confirmation dialog rendered once, outside the list */}
      {confirmId && (
        <div className="fixed inset-0 bg-black bg-opacity-10 flex items-center justify-center z-40">
          <div className="bg-white rounded-lg shadow-lg p-4 w-72 mx-auto text-center border border-gray-300">
            <h3 className="text-base font-semibold mb-3">Hapus percakapan ini?</h3>
            <div className="flex justify-center gap-3 mt-2">
              <button
                className="px-3 py-1 rounded bg-gray-200 text-gray-700 font-medium"
                onClick={cancelDelete}
              >Batal</button>
              <button
                className="px-3 py-1 rounded bg-red-600 text-white font-medium"
                onClick={confirmDelete}
              >Hapus</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

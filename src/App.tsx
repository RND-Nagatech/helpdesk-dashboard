import { useState, useEffect, useRef } from 'react';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { MessageSquare, LogOut, Clock, MessageCircle, CheckSquare } from 'lucide-react';
import { clearAuthToken, getMe, type AuthUser } from './lib/auth';
import { listConversations } from './lib/helpdeskApi';
import { ConversationList } from './components/ConversationList';
import { ChatInterface } from './components/ChatInterface';
import { LoginForm } from './components/LoginForm';
import { QuestionList } from './components/QuestionList';
import DashboardCards from './components/DashboardCards';

function App() {
  const [allConversations, setAllConversations] = useState<import('./lib/helpdeskApi').Conversation[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'pending' | 'in_progress' | 'resolved'>('all');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const getInitials = (name?: string) => {
    if (!name) return '';
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '';
    if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
    const first = parts[0][0];
    const last = parts[parts.length - 1][0];
    return (first + last).toUpperCase();
  };

  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    const me = await getMe();
    setUser(me);
    setLoading(false);
  };



  // Polling conversations setiap 2 detik dan sediakan fungsi refresh manual
  const pollingRef = useRef<number | null>(null);
  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    const fetchAll = async () => {
      try {
        const data = await listConversations('all');
        if (!cancelled) setAllConversations(data);
      } catch (e) {
        if (!cancelled) setAllConversations([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    setLoading(true);
    fetchAll();
    pollingRef.current = window.setInterval(fetchAll, 2000) as unknown as number;
    return () => {
      cancelled = true;
      if (pollingRef.current) window.clearInterval(pollingRef.current);
    };
  }, [user]);

  const refreshConversations = async () => {
    if (!user) return;
    try {
      const data = await listConversations('all');
      setAllConversations(data);
    } catch {
      setAllConversations([]);
    }
  };

  // Derive displayed conversations based on filter from allConversations
  const conversations = allConversations.filter((c) => {
    if (filter === 'all') return true;
    if (filter === 'pending') return c.status === 'PENDING';
    if (filter === 'in_progress') return c.status === 'IN_PROGRESS' || c.status === 'ON_PROGRESS';
    if (filter === 'resolved') return c.status === 'CLOSED' || c.status === 'RESOLVED';
    return true;
  });

  const selectedConversation = conversations.find((c) => c.conversation_id === selectedConversationId);

  const [showLogoutMenu, setShowLogoutMenu] = useState(false);
  const handleLogout = async () => {
    clearAuthToken();
    setUser(null);
  };

  const logoutBtnRef = useRef<HTMLButtonElement | null>(null);
  const logoutMenuRef = useRef<HTMLDivElement | null>(null);

  // Close logout menu when clicking outside
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      if (showLogoutMenu) {
        if (
          logoutBtnRef.current && logoutBtnRef.current.contains(target)
        ) {
          return; // clicked the button, let toggle handle it
        }
        if (logoutMenuRef.current && logoutMenuRef.current.contains(target)) {
          return; // clicked inside menu
        }
        setShowLogoutMenu(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showLogoutMenu]);

  // Hitung jumlah percakapan per status dari allConversations
  // Hanya status 'PENDING' untuk tab Menunggu
  const countPending = allConversations.filter(
    (c: import('./lib/helpdeskApi').Conversation) => c.status === 'PENDING'
  ).length;
  const countInProgress = allConversations.filter(
    (c: import('./lib/helpdeskApi').Conversation) =>
      c.status === 'IN_PROGRESS' || c.status === 'ON_PROGRESS'
  ).length;
  const countResolved = allConversations.filter(
    (c: import('./lib/helpdeskApi').Conversation) =>
      c.status === 'CLOSED' || c.status === 'RESOLVED'
  ).length;

  return (
    <>
      <ToastContainer position="top-right" autoClose={2000} hideProgressBar newestOnTop closeOnClick pauseOnFocusLoss draggable pauseOnHover />
      {loading ? (
        <div className="h-screen flex items-center justify-center bg-gray-100">
          <div className="text-center">
            <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
            <p className="text-gray-600">Loading...</p>
          </div>
        </div>
      ) : !user ? (
        <LoginForm onLoginSuccess={checkAuth} />
      ) : (
        <div className="h-screen flex flex-col bg-gray-100">
          <header className="bg-white border-b border-gray-200 px-6 py-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center">
                  <MessageSquare className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h1 className="text-xl font-semibold text-gray-900">Helpdesk Dashboard</h1>
                  <p className="text-sm text-gray-500">Kelola semua percakapan pelanggan</p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                {/* tabs as small chips */}
                <div className="flex gap-2 items-center">
                  <button
                    onClick={() => setFilter('all')}
                    className={`px-3 py-1 rounded-md text-sm font-medium transition-colors flex items-center gap-2 ${
                      filter === 'all' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>Semua</span>
                  </button>

                  <button
                    onClick={() => setFilter('pending')}
                    className={`px-3 py-1 rounded-md text-sm font-medium transition-colors relative flex items-center gap-2 ${
                      filter === 'pending' ? 'bg-amber-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    <Clock className="w-4 h-4" />
                    <span>Menunggu</span>
                    {countPending > 0 && (
                      <span className="absolute -top-2 -right-2 bg-red-600 text-white text-xs rounded-full px-2 py-0.5 font-bold">
                        {countPending}
                      </span>
                    )}
                  </button>

                  <button
                    onClick={() => setFilter('in_progress')}
                    className={`px-3 py-1 rounded-md text-sm font-medium transition-colors relative flex items-center gap-2 ${
                      filter === 'in_progress' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Diproses</span>
                    {countInProgress > 0 && (
                      <span className="absolute -top-2 -right-2 bg-blue-600 text-white text-xs rounded-full px-2 py-0.5 font-bold">
                        {countInProgress}
                      </span>
                    )}
                  </button>

                  <button
                    onClick={() => setFilter('resolved')}
                    className={`px-3 py-1 rounded-md text-sm font-medium transition-colors relative flex items-center gap-2 ${
                      filter === 'resolved' ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    <CheckSquare className="w-4 h-4" />
                    <span>Selesai</span>
                    {countResolved > 0 && (
                      <span className="absolute -top-2 -right-2 bg-green-600 text-white text-xs rounded-full px-2 py-0.5 font-bold">
                        {countResolved}
                      </span>
                    )}
                  </button>
                </div>

                {/* inline small status chips removed to avoid duplication with tabs */}

                {/* spacer to push email/logout to far right */}
                <div className="ml-auto" />

                {/* email + logout combined on the far right with confirmation menu */}
                <div className="flex items-center relative">
                  <button
                    ref={logoutBtnRef}
                    onClick={() => setShowLogoutMenu((s) => !s)}
                    className="px-3 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 flex items-center gap-3 text-sm"
                  >
                    <div className="inline-flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-white text-gray-800 flex items-center justify-center font-semibold">
                        {getInitials(user.fullName || user.email)}
                      </div>
                      <span className="text-gray-700 font-medium">{user.fullName || user.email}</span>
                    </div>
                    <LogOut className="w-4 h-4 text-gray-600 ml-2" />
                  </button>

                  {showLogoutMenu && (
                    <div ref={logoutMenuRef} className="absolute right-0 mt-20 w-40 bg-white rounded-md shadow-lg z-50">
                      <button
                        onClick={() => {
                          setShowLogoutMenu(false);
                          handleLogout();
                        }}
                        className="w-full text-left px-4 py-3 hover:bg-gray-100"
                      >
                        Logout
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </header>

          <div className="px-6 py-0 bg-gray-50 border-b border-gray-200">
            <QuestionList />
          </div>

          <div className="flex-1 flex overflow-hidden">

            <ConversationList
              conversations={conversations}
              selectedId={selectedConversationId}
              onSelect={setSelectedConversationId}
              onRefresh={refreshConversations}
            />

            {selectedConversation ? (
              <ChatInterface
                  key={selectedConversation.conversation_id}
                  conversation={selectedConversation}
                  onStatusChange={refreshConversations}
                  onClose={() => setSelectedConversationId(null)}
                />
            ) : (
              <DashboardCards
                pending={countPending}
                inProgress={countInProgress}
                resolved={countResolved}
                onSelectStatus={(f) => setFilter(f)}
              />
            )}
          </div>
        </div>
      )}
    </>
  );
}

export default App;

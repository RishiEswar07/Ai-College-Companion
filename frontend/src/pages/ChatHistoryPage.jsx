import { useCallback, useEffect, useState } from 'react';
import { History, Search, MessageSquareText, Trash2, ArrowRight, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import DashboardLayout from '../layouts/DashboardLayout';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import Badge from '../components/common/Badge';
import Skeleton from '../components/common/Skeleton';
import EmptyState from '../components/common/EmptyState';
import { chatApi } from '../services/api';
import { useToast } from '../context/ToastContext';

const moduleFilters = ['All', 'College', 'Academic', 'Placement', 'Regulation'];

const MODULE_ROUTE_MAP = {
  COLLEGE: '/assistant',
  ACADEMIC: '/academic',
  PLACEMENT: '/placement',
  REGULATION: '/regulations',
};

function formatDateTime(iso) {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function ChatHistoryPage() {
  const { toast } = useToast();
  const [chats, setChats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All');
  const [deletingId, setDeletingId] = useState(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (filter !== 'All') params.moduleType = filter.toUpperCase();
      if (search.trim()) params.search = search.trim();
      const data = await chatApi.getHistory(params);
      setChats(data.chats || []);
    } catch (err) {
      toast.error(err.userMessage || 'Failed to load chat history.');
    } finally {
      setLoading(false);
    }
  }, [filter, search, toast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadHistory();
    }, search ? 250 : 0);
    return () => clearTimeout(timer);
  }, [loadHistory, search]);

  const handleDelete = async (chat) => {
    const confirmed = window.confirm(`Delete conversation "${chat.title}"?`);
    if (!confirmed) return;

    setDeletingId(chat.id);
    try {
      await chatApi.remove(chat.id);
      setChats((prev) => prev.filter((item) => item.id !== chat.id));
      toast.success('Conversation deleted.');
    } catch (err) {
      toast.error(err.userMessage || 'Failed to delete conversation.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <DashboardLayout
      title="Chat History"
      subtitle="Review and manage your past conversations across all AI modules"
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search conversations..."
            className="input-field pl-10"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {moduleFilters.map((mod) => (
            <button
              key={mod}
              type="button"
              onClick={() => setFilter(mod)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                filter === mod
                  ? 'border-violet-600 bg-violet-600 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-violet-300 dark:border-navy-800 dark:bg-navy-900 dark:text-slate-300'
              }`}
            >
              {mod}
            </button>
          ))}
          <Button variant="secondary" size="sm" onClick={loadHistory} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      <Card className="mt-6 p-4 sm:p-6">
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : chats.length === 0 ? (
          <EmptyState
            icon={History}
            title="No saved conversations yet"
            description="Ask a question in the College Assistant to start a persisted conversation with exact document and page citations."
            action={
              <Link to="/assistant">
                <Button variant="secondary" size="sm">
                  <MessageSquareText className="h-3.5 w-3.5" />
                  Open College Assistant
                </Button>
              </Link>
            }
          />
        ) : (
          <div className="divide-y divide-slate-200/70 dark:divide-navy-800">
            {chats.map((chat) => {
              const route = MODULE_ROUTE_MAP[chat.moduleType] || '/assistant';
              return (
                <div
                  key={chat.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                >
                  <Link
                    to={`${route}?chatId=${chat.id}`}
                    className="group min-w-0 flex-1"
                  >
                    <p className="truncate text-sm font-semibold text-navy-900 transition group-hover:text-violet-600 dark:text-white dark:group-hover:text-violet-400">
                      {chat.title}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <Badge tone="violet">{chat.moduleType}</Badge>
                      <span>{chat.messageCount} message(s)</span>
                      <span>&middot;</span>
                      <span>{formatDateTime(chat.updatedAt)}</span>
                    </div>
                  </Link>
                  <div className="flex items-center gap-2">
                    <Link to={`${route}?chatId=${chat.id}`}>
                      <Button variant="secondary" size="sm">
                        Resume
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                    <button
                      type="button"
                      disabled={deletingId === chat.id}
                      onClick={() => handleDelete(chat)}
                      className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                      aria-label="Delete conversation"
                      title="Delete conversation"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </DashboardLayout>
  );
}

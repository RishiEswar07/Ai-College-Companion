import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { MessageSquareText, Filter, Plus, Loader2, AlertCircle } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import ChatComposer from '../components/chat/ChatComposer';
import ChatMessage from '../components/chat/ChatMessage';
import SuggestedPrompts from '../components/chat/SuggestedPrompts';
import Badge from '../components/common/Badge';
import Button from '../components/common/Button';
import { DOCUMENT_CATEGORIES } from '../utils/constants';
import { chatApi } from '../services/api';
import { useToast } from '../context/ToastContext';

const samplePrompts = [
  'When is my 5th semester examination according to the uploaded timetable?',
  'What is the minimum attendance percentage required for end-semester exams?',
  'Summarize the latest academic calendar holidays and internal test dates.',
  'Are there any circulars regarding project review submission deadlines?',
];

function formatTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function CollegeAssistantPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();
  const bottomRef = useRef(null);

  const [chatId, setChatId] = useState(searchParams.get('chatId') || null);
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [sending, setSending] = useState(false);
  const [errorBanner, setErrorBanner] = useState('');

  // Load existing conversation when ?chatId=... is present
  useEffect(() => {
    const paramChatId = searchParams.get('chatId');
    if (!paramChatId) {
      setChatId(null);
      setMessages([]);
      return;
    }

    if (paramChatId === chatId && messages.length > 0) return;

    let active = true;
    const loadConversation = async () => {
      setLoadingHistory(true);
      setErrorBanner('');
      try {
        const data = await chatApi.getById(paramChatId);
        if (!active) return;
        setChatId(data.chat.id);
        setMessages(data.chat.messages || []);
      } catch (err) {
        if (!active) return;
        setErrorBanner(err.userMessage || 'Unable to load conversation.');
        setChatId(null);
        setMessages([]);
      } finally {
        if (active) setLoadingHistory(false);
      }
    };

    loadConversation();
    return () => {
      active = false;
    };
  }, [searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleNewChat = () => {
    setChatId(null);
    setMessages([]);
    setQuestion('');
    setErrorBanner('');
    setSearchParams({});
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || sending) return;

    setErrorBanner('');
    setSending(true);

    // Optimistic user bubble (kept in state if API errors so user can retry)
    const tempId = `temp-${Date.now()}`;
    const optimisticUser = {
      id: tempId,
      role: 'USER',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setQuestion('');

    try {
      const data = await chatApi.ask({
        question: trimmed,
        chatId: chatId || undefined,
        category: selectedCategory === 'All' ? undefined : selectedCategory,
        moduleType: 'COLLEGE',
      });

      setChatId(data.chat.id);
      if (searchParams.get('chatId') !== data.chat.id) {
        setSearchParams({ chatId: data.chat.id }, { replace: true });
      }

      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempId),
        data.userMessage,
        data.assistantMessage,
      ]);
    } catch (err) {
      const message = err.userMessage || 'Failed to generate answer. Please try again.';
      setErrorBanner(message);
      toast.error(message);
      // Restore question and drop optimistic bubble on failure
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setQuestion(trimmed);
    } finally {
      setSending(false);
    }
  };

  return (
    <DashboardLayout
      title="AI College Knowledge Assistant"
      subtitle="Grounded Q&A across uploaded timetables, circulars, handbooks, and syllabi"
      fullBleed
    >
      <div className="flex flex-1 flex-col">
        {/* Filter Sub-bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-white px-4 py-3 dark:border-navy-800 dark:bg-navy-900/60 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <Filter className="h-3.5 w-3.5" />
              Category filter:
            </span>
            {['All', ...DOCUMENT_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                  selectedCategory === cat
                    ? 'border-violet-600 bg-violet-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-violet-300 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-300'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <Button variant="secondary" size="sm" onClick={handleNewChat} disabled={sending}>
            <Plus className="h-3.5 w-3.5" />
            New Chat
          </Button>
        </div>

        {/* Main Chat Area */}
        <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-between px-4 py-6 sm:px-6">
          {errorBanner && (
            <div
              className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200"
              role="alert"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorBanner}</span>
            </div>
          )}

          {loadingHistory ? (
            <div className="my-auto flex flex-col items-center justify-center py-16">
              <Loader2 className="h-7 w-7 animate-spin text-violet-600" />
              <p className="mt-2.5 text-xs text-slate-500">Loading conversation history...</p>
            </div>
          ) : messages.length === 0 ? (
            <div className="my-auto space-y-6 py-6 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-navy-700 text-white shadow-glow">
                <MessageSquareText className="h-7 w-7" />
              </div>
              <div>
                <Badge tone="violet" className="mb-2">Module 01 &middot; Live RAG Mode</Badge>
                <h2 className="font-display text-2xl font-bold text-navy-950 dark:text-white sm:text-3xl">
                  Ask your college documents
                </h2>
                <p className="mx-auto mt-2 max-w-xl text-sm text-slate-500 dark:text-slate-400">
                  Answers are strictly grounded in retrieved pgvector chunks with filename and page citations. If information is missing from uploaded PDFs, the assistant states it cannot be found.
                </p>
              </div>

              <div className="mx-auto max-w-2xl pt-2 text-left">
                <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Example queries you can try
                </p>
                <SuggestedPrompts prompts={samplePrompts} onSelect={(p) => setQuestion(p)} />
              </div>
            </div>
          ) : (
            <div className="flex-1 space-y-5 pb-4">
              {messages.map((msg) => (
                <ChatMessage
                  key={msg.id}
                  role={String(msg.role).toLowerCase() === 'user' ? 'user' : 'assistant'}
                  content={msg.content}
                  sources={Array.isArray(msg.sources) ? msg.sources : []}
                  timestamp={formatTime(msg.createdAt)}
                />
              ))}
              {sending && (
                <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-xs text-slate-500 shadow-sm dark:border-navy-800 dark:bg-navy-900 dark:text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin text-violet-600" />
                  <span>Searching authorized college documents and generating grounded answer...</span>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          )}

          <div className="mt-4 pt-2">
            <ChatComposer
              value={question}
              onChange={setQuestion}
              onSubmit={handleSubmit}
              isLoading={sending}
              disabled={loadingHistory}
              onAttachClick={() => navigate('/documents')}
              placeholder={`Ask a question scoped to "${selectedCategory}" documents...`}
            />
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

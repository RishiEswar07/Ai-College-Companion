import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  MessageSquareText,
  BookOpenCheck,
  Briefcase,
  Scale,
  Upload,
  History,
  Activity,
  Database,
  RefreshCw,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import StatCard from '../components/dashboard/StatCard';
import ModuleShortcutCard from '../components/dashboard/ModuleShortcutCard';
import Card from '../components/common/Card';
import Badge from '../components/common/Badge';
import Button from '../components/common/Button';
import EmptyState from '../components/common/EmptyState';
import { checkBackendHealth, documentsApi, chatApi } from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function DashboardPage() {
  const { user } = useAuth();
  const [health, setHealth] = useState({ status: 'checking', data: null });
  const [docCount, setDocCount] = useState(null);
  const [recentDocs, setRecentDocs] = useState([]);
  const [questionCount, setQuestionCount] = useState(null);
  const [recentChats, setRecentChats] = useState([]);

  const fetchHealth = async () => {
    setHealth({ status: 'checking', data: null });
    try {
      const data = await checkBackendHealth();
      setHealth({ status: 'online', data });
    } catch {
      setHealth({ status: 'offline', data: null });
    }
  };

  useEffect(() => {
    fetchHealth();
    documentsApi
      .list()
      .then((res) => {
        setDocCount(res.count ?? res.documents?.length ?? 0);
        setRecentDocs((res.documents || []).slice(0, 4));
      })
      .catch(() => {
        setDocCount(null);
      });
    chatApi
      .getHistory()
      .then((res) => {
        const list = res.chats || [];
        setRecentChats(list.slice(0, 4));
        const totalQuestions = list.reduce(
          (sum, c) => sum + Math.floor((c.messageCount || 0) / 2),
          0
        );
        setQuestionCount(totalQuestions);
      })
      .catch(() => {
        setQuestionCount(null);
      });
  }, []);

  return (
    <DashboardLayout
      title="Student Dashboard"
      subtitle="Overview of your documents, conversations, and AI study tools"
    >
      {/* Welcome Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-navy-950 via-navy-900 to-violet-950 p-6 text-white shadow-soft sm:p-8">
        <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-violet-500/25 blur-3xl" />
        <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="violet" className="border-violet-400/30 bg-violet-500/20 text-violet-100">
                Welcome
              </Badge>
              <Badge
                tone={health.status === 'online' ? 'emerald' : 'amber'}
                className={
                  health.status === 'online'
                    ? 'border-emerald-400/30 bg-emerald-500/20 text-emerald-100'
                    : 'border-amber-400/30 bg-amber-500/20 text-amber-100'
                }
              >
                <Activity className="h-3 w-3" />
                API {health.status === 'checking' ? 'Checking...' : health.status === 'online' ? 'Online' : 'Offline'}
              </Badge>
            </div>
            <h2 className="mt-3 font-display text-2xl font-bold tracking-tight sm:text-3xl">
              Hello, {user?.name || 'Student'}
            </h2>
            <p className="mt-1.5 max-w-xl text-sm text-slate-300">
              You are signed in securely via JWT. Document management and RAG analytics will populate automatically as Phases 4–6 connect to Supabase PostgreSQL + pgvector.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2.5">
            <Link to="/documents">
              <Button>
                <Upload className="h-4 w-4" />
                Upload PDF
              </Button>
            </Link>
            <Button
              variant="secondary"
              onClick={fetchHealth}
              className="border-white/20 bg-white/10 text-white hover:bg-white/20 dark:border-white/20 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
            >
              <RefreshCw className={`h-4 w-4 ${health.status === 'checking' ? 'animate-spin' : ''}`} />
              Check API
            </Button>
          </div>
        </div>
      </div>

      {/* Live Stats Grid (Zero hardcoded mock numbers) */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Uploaded Documents"
          value={docCount === null ? '—' : docCount}
          subtitle="Live from Supabase"
          icon={FileText}
          accent="violet"
        />
        <StatCard
          label="Questions Asked"
          value={questionCount === null ? '—' : questionCount}
          subtitle="Across RAG chats"
          icon={MessageSquareText}
          accent="navy"
        />
        <StatCard
          label="API Server Status"
          value={health.status === 'checking' ? '...' : health.status === 'online' ? 'Online' : 'Offline'}
          subtitle={health.status === 'online' ? `Phase ${health.data?.phase || 3} active` : 'Run backend on port 5000'}
          icon={Activity}
          accent={health.status === 'online' ? 'emerald' : 'amber'}
        />
        <StatCard
          label="Vector Database"
          value={health.data?.config?.pgvectorEnabled ? 'pgvector OK' : health.data?.config?.databaseConnected ? 'Connected' : 'Pending'}
          subtitle="Supabase PostgreSQL"
          icon={Database}
          accent={health.data?.config?.pgvectorEnabled ? 'emerald' : 'amber'}
        />
      </div>

      {/* Module Shortcuts */}
      <div className="mt-8">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-lg font-bold text-navy-900 dark:text-white">
            AI Modules
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">4 specialized assistants</span>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <ModuleShortcutCard
            title="College Assistant"
            description="Ask about timetables, circulars, handbooks, and college policies with exact page citations."
            path="/assistant"
            badge="RAG"
            icon={MessageSquareText}
            accentClass="bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-400"
          />
          <ModuleShortcutCard
            title="Academic Assistant"
            description="Generate study plans, extract syllabus topics, and create practice questions."
            path="/academic"
            badge="Study"
            icon={BookOpenCheck}
            accentClass="bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-400"
          />
          <ModuleShortcutCard
            title="Placement Assistant"
            description="Verify CGPA, arrear, and skill eligibility against uploaded company criteria PDFs."
            path="/placement"
            badge="Career"
            icon={Briefcase}
            accentClass="bg-navy-100 text-navy-700 dark:bg-navy-800 dark:text-slate-200"
          />
          <ModuleShortcutCard
            title="Regulation Analyzer"
            description="Compare old and new regulation PDFs to inspect added, removed, or changed rules."
            path="/regulations"
            badge="Compare"
            icon={Scale}
            accentClass="bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-400"
          />
        </div>
      </div>

      {/* Recent Activity Sections */}
      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-navy-900 dark:text-white">
              Recent Documents
            </h3>
            <Link to="/documents" className="text-xs font-semibold text-violet-600 hover:underline dark:text-violet-400">
              Manage all
            </Link>
          </div>
          {recentDocs.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No documents uploaded yet"
              description="Upload PDFs in Document Management to see them here and prepare them for Phase 5 RAG search."
              action={
                <Link to="/documents">
                  <Button variant="secondary" size="sm">Open Document Manager</Button>
                </Link>
              }
            />
          ) : (
            <div className="space-y-2.5">
              {recentDocs.map((doc) => (
                <Link
                  key={doc.id}
                  to="/documents"
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 transition hover:border-violet-300 dark:border-navy-800 dark:bg-navy-950/60"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-navy-900 dark:text-white">
                      {doc.originalFileName}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {doc.pageCount ?? 0} page(s) &middot; {doc.chunkCount} chunk(s)
                    </p>
                  </div>
                  <Badge tone={doc.processingStatus === 'COMPLETED' ? 'emerald' : doc.processingStatus === 'FAILED' ? 'rose' : 'amber'}>
                    {doc.processingStatus}
                  </Badge>
                </Link>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-navy-900 dark:text-white">
              Recent Conversations
            </h3>
            <Link to="/history" className="text-xs font-semibold text-violet-600 hover:underline dark:text-violet-400">
              View history
            </Link>
          </div>
          {recentChats.length === 0 ? (
            <EmptyState
              icon={History}
              title="No conversations yet"
              description="Your grounded Q&A sessions across all AI modules will be persisted here."
              action={
                <Link to="/assistant">
                  <Button variant="secondary" size="sm">Open College Assistant</Button>
                </Link>
              }
            />
          ) : (
            <div className="space-y-2.5">
              {recentChats.map((chat) => (
                <Link
                  key={chat.id}
                  to={`/assistant?chatId=${chat.id}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 transition hover:border-violet-300 dark:border-navy-800 dark:bg-navy-950/60"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-navy-900 dark:text-white">
                      {chat.title}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {chat.messageCount} message(s)
                    </p>
                  </div>
                  <Badge tone="violet">{chat.moduleType}</Badge>
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>
    </DashboardLayout>
  );
}

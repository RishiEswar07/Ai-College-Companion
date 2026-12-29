import { useEffect, useState } from 'react';
import { ShieldCheck, FileText, Users, Database, Activity, Upload, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import DashboardLayout from '../layouts/DashboardLayout';
import StatCard from '../components/dashboard/StatCard';
import Card from '../components/common/Card';
import Badge from '../components/common/Badge';
import Button from '../components/common/Button';
import EmptyState from '../components/common/EmptyState';
import { checkBackendHealth, documentsApi, authApi } from '../services/api';

export default function AdminDashboardPage() {
  const [health, setHealth] = useState({ status: 'checking', data: null });
  const [docs, setDocs] = useState([]);
  const [stats, setStats] = useState(null);

  const refreshStatus = async () => {
    setHealth({ status: 'checking', data: null });
    try {
      const data = await checkBackendHealth();
      setHealth({ status: 'online', data });
    } catch {
      setHealth({ status: 'offline', data: null });
    }
    try {
      const [docRes, statsRes] = await Promise.all([
        documentsApi.list(),
        authApi.getAdminStats(),
      ]);
      setDocs(docRes.documents || []);
      setStats(statsRes.stats || null);
    } catch {
      setDocs([]);
      setStats(null);
    }
  };

  useEffect(() => {
    refreshStatus();
  }, []);

  return (
    <DashboardLayout
      title="Admin Dashboard"
      subtitle="Manage college-wide documents, ingestion status, and system configuration"
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-violet-200/80 bg-violet-50/70 p-4 dark:border-violet-800/60 dark:bg-violet-950/30">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-violet-600 dark:text-violet-400" />
          <div>
            <p className="text-sm font-semibold text-navy-900 dark:text-white">
              Role-Based Access Control Active
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Verified <span className="font-mono font-semibold">ADMIN</span> session. Access is enforced both client-side and on all protected admin API endpoints.
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={refreshStatus}>
            <RefreshCw className={`h-3.5 w-3.5 ${health.status === 'checking' ? 'animate-spin' : ''}`} />
            Refresh Health
          </Button>
          <Link to="/documents">
            <Button size="sm">
              <Upload className="h-3.5 w-3.5" />
              Publish Document
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="College-Wide PDFs"
          value={stats?.collegeWideDocuments ?? docs.filter((d) => d.isCollegeWide).length}
          subtitle={`${stats?.totalDocuments ?? docs.length} total · ${stats?.failedDocuments ?? 0} failed`}
          icon={FileText}
          accent="violet"
        />
        <StatCard
          label="Registered Users"
          value={stats?.totalUsers ?? '—'}
          subtitle={stats ? `${stats.totalStudents} student(s) · ${stats.totalAdmins} admin(s)` : 'Loading...'}
          icon={Users}
          accent="navy"
        />
        <StatCard
          label="API Service"
          value={health.status === 'checking' ? '...' : health.status === 'online' ? 'Online' : 'Offline'}
          subtitle={stats ? `${stats.totalChats} chat(s) · ${stats.totalStudyPlans} plan(s)` : 'GET /api/health'}
          icon={Activity}
          accent={health.status === 'online' ? 'emerald' : 'amber'}
        />
        <StatCard
          label="Gemini Integration"
          value={health.data?.config?.geminiConfigured ? 'Ready' : 'Pending'}
          subtitle={health.data?.config?.pgvectorEnabled ? 'pgvector connected' : 'Supabase DB'}
          icon={Database}
          accent={health.data?.config?.geminiConfigured ? 'emerald' : 'amber'}
        />
      </div>

      <Card className="mt-6 p-6">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-navy-900 dark:text-white">
            Document Processing Pipeline Monitor
          </h3>
          <Badge tone="emerald">{docs.length} recorded</Badge>
        </div>
        {docs.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No ingestion jobs recorded"
            description="Uploaded PDF processing statuses (Pending, Processing, Completed, Failed) and error details will appear here."
          />
        ) : (
          <div className="space-y-2.5">
            {docs.slice(0, 8).map((doc) => (
              <div
                key={doc.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-2.5 dark:border-navy-800 dark:bg-navy-950/60"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-navy-900 dark:text-white">
                    {doc.originalFileName}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {doc.pageCount ?? 0} page(s) &middot; {doc.chunkCount} chunk(s)
                    {doc.processingError ? ` · ${doc.processingError}` : ''}
                  </p>
                </div>
                <Badge
                  tone={
                    doc.processingStatus === 'COMPLETED'
                      ? 'emerald'
                      : doc.processingStatus === 'FAILED'
                        ? 'rose'
                        : 'amber'
                  }
                >
                  {doc.processingStatus}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </DashboardLayout>
  );
}

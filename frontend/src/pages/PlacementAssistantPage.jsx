import { useCallback, useEffect, useState } from 'react';
import {
  Briefcase,
  FileSearch,
  CheckSquare,
  ArrowRight,
  Trash2,
  Loader2,
  AlertCircle,
  CheckCircle2,
  XCircle,
  HelpCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import DashboardLayout from '../layouts/DashboardLayout';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import Badge from '../components/common/Badge';
import EmptyState from '../components/common/EmptyState';
import SourceCitation from '../components/common/SourceCitation';
import StatCard from '../components/dashboard/StatCard';
import { documentsApi, placementApi } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const statusMeta = {
  ELIGIBLE: { tone: 'emerald', label: 'Eligible', icon: CheckCircle2 },
  NOT_ELIGIBLE: { tone: 'rose', label: 'Not Eligible', icon: XCircle },
  NEEDS_MORE_INFO: { tone: 'amber', label: 'Needs More Info', icon: HelpCircle },
};

export default function PlacementAssistantPage() {
  const { studentProfile } = useAuth();
  const { toast } = useToast();

  const [mode, setMode] = useState('eligibility');
  const [docs, setDocs] = useState([]);
  const [selectedDocId, setSelectedDocId] = useState('');
  const [companyHint, setCompanyHint] = useState('');
  const [resumeText, setResumeText] = useState('');
  const [jobDesc, setJobDesc] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [dashboard, setDashboard] = useState(null);
  const [checks, setChecks] = useState([]);
  const [activeCheck, setActiveCheck] = useState(null);
  const [resumeAnalysis, setResumeAnalysis] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const [docRes, recRes] = await Promise.all([
        documentsApi.list({ status: 'COMPLETED' }),
        placementApi.getRecommendations(),
      ]);
      const allDocs = docRes.documents || [];
      setDocs(allDocs);
      const preferred = allDocs.find((d) => d.category === 'PLACEMENT') || allDocs[0];
      if (preferred) setSelectedDocId((prev) => prev || preferred.id);

      setDashboard(recRes.dashboard);
      setChecks(recRes.checks || []);
      if (recRes.checks?.length > 0) {
        setActiveCheck((prev) => prev || recRes.checks[0]);
      }
    } catch (err) {
      toast.error(err.userMessage || 'Unable to load placement data.');
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCheck = async (e) => {
    e.preventDefault();
    if (!selectedDocId) return toast.error('Select a company placement criteria PDF first.');
    setErrorMsg('');
    setLoading(true);
    try {
      const data = await placementApi.checkEligibility({
        documentId: selectedDocId,
        companyName: companyHint.trim() || undefined,
      });
      setActiveCheck(data.check);
      await loadData();
      toast.success(`Eligibility checked for ${data.check.companyName}.`);
    } catch (err) {
      setErrorMsg(err.userMessage || 'Eligibility check failed.');
      toast.error(err.userMessage || 'Eligibility check failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResumeAnalysis = async (e) => {
    e.preventDefault();
    if (!resumeText.trim()) return toast.error('Please enter your resume summary or skills.');
    if (!jobDesc.trim() && !selectedDocId) {
      return toast.error('Provide a job description or select a placement PDF.');
    }
    setErrorMsg('');
    setLoading(true);
    try {
      const data = await placementApi.analyzeResume({
        resumeText: resumeText.trim(),
        jobDescription: jobDesc.trim() || undefined,
        documentId: selectedDocId || undefined,
      });
      setResumeAnalysis(data);
      toast.success('Resume vs JD analysis complete.');
    } catch (err) {
      setErrorMsg(err.userMessage || 'Resume analysis failed.');
      toast.error(err.userMessage || 'Resume analysis failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteCheck = async (id) => {
    if (!window.confirm('Delete this saved eligibility check?')) return;
    try {
      await placementApi.deleteCheck(id);
      setChecks((prev) => prev.filter((c) => c.id !== id));
      if (activeCheck?.id === id) setActiveCheck(null);
      await loadData();
      toast.success('Placement check deleted.');
    } catch (err) {
      toast.error(err.userMessage || 'Failed to delete record.');
    }
  };

  return (
    <DashboardLayout
      title="AI Placement Assistant"
      subtitle="Check company eligibility against uploaded PDFs, spot skill gaps, and track opportunities"
    >
      {/* Live Placement Dashboard Summary */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Companies Analyzed"
          value={dashboard?.totalAnalyzed ?? '—'}
          icon={Briefcase}
          accent="navy"
        />
        <StatCard
          label="Eligible"
          value={dashboard?.eligibleCount ?? '—'}
          icon={CheckCircle2}
          accent="emerald"
        />
        <StatCard
          label="Not Eligible"
          value={dashboard?.notEligibleCount ?? '—'}
          icon={XCircle}
          accent="amber"
        />
        <StatCard
          label="Needs More Info"
          value={dashboard?.needsInfoCount ?? '—'}
          icon={HelpCircle}
          accent="violet"
        />
      </div>

      {/* Mode Switch */}
      <div className="mb-6 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setMode('eligibility');
            setErrorMsg('');
          }}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition ${
            mode === 'eligibility'
              ? 'border-violet-600 bg-violet-600 text-white shadow-sm'
              : 'border-slate-200 bg-white text-slate-600 hover:border-violet-300 dark:border-navy-800 dark:bg-navy-900 dark:text-slate-300'
          }`}
        >
          <CheckSquare className="h-4 w-4" />
          Eligibility Checker
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('resume');
            setErrorMsg('');
          }}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition ${
            mode === 'resume'
              ? 'border-violet-600 bg-violet-600 text-white shadow-sm'
              : 'border-slate-200 bg-white text-slate-600 hover:border-violet-300 dark:border-navy-800 dark:bg-navy-900 dark:text-slate-300'
          }`}
        >
          <FileSearch className="h-4 w-4" />
          Resume vs Job Description
        </button>
      </div>

      {errorMsg && (
        <div className="mb-5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="p-6 lg:col-span-5">
          <Badge tone="violet" className="mb-3">Module 03</Badge>
          <h2 className="font-display text-lg font-bold text-navy-900 dark:text-white">
            {mode === 'eligibility' ? 'Company Eligibility Check' : 'Compare Resume & JD'}
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Criteria are extracted strictly from uploaded company PDFs and evaluated deterministically against your profile.
          </p>

          <form
            onSubmit={mode === 'eligibility' ? handleCheck : handleResumeAnalysis}
            className="mt-5 space-y-4"
          >
            <div>
              <label htmlFor="place-doc" className="label-text">
                Company Placement Criteria PDF {mode === 'resume' ? '(Optional)' : '*'}
              </label>
              <select
                id="place-doc"
                value={selectedDocId}
                onChange={(e) => setSelectedDocId(e.target.value)}
                className="input-field"
              >
                {mode === 'resume' && <option value="">Use pasted Job Description only</option>}
                {docs.length === 0 ? (
                  <option value="">No processed PDFs available</option>
                ) : (
                  docs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.originalFileName} ({d.category})
                    </option>
                  ))
                )}
              </select>
            </div>

            {mode === 'eligibility' ? (
              <>
                <div>
                  <label htmlFor="place-company" className="label-text">
                    Company Name Hint (Optional)
                  </label>
                  <input
                    id="place-company"
                    type="text"
                    value={companyHint}
                    onChange={(e) => setCompanyHint(e.target.value)}
                    placeholder="e.g., TCS, Infosys, Zoho"
                    className="input-field"
                  />
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-navy-700 dark:bg-navy-950/60">
                  <p className="font-semibold text-navy-900 dark:text-white">Your Profile Snapshot</p>
                  <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                    <span>CGPA: <strong>{studentProfile?.cgpa ?? 'Not set'}</strong></span>
                    <span>Batch: <strong>{studentProfile?.graduationYear ?? 'Not set'}</strong></span>
                    <span>Dept: <strong>{studentProfile?.department || 'Not set'}</strong></span>
                    <span>Arrears: <strong>{studentProfile?.currentArrears ?? 0} curr / {studentProfile?.previousArrears ?? 0} prev</strong></span>
                  </div>
                  <Link
                    to="/profile"
                    className="mt-2.5 inline-flex items-center gap-1 font-semibold text-violet-600 hover:underline dark:text-violet-400"
                  >
                    Update student profile
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </>
            ) : (
              <>
                <div>
                  <label htmlFor="place-resume" className="label-text">Resume Summary / Skills *</label>
                  <textarea
                    id="place-resume"
                    rows={4}
                    value={resumeText}
                    onChange={(e) => setResumeText(e.target.value)}
                    placeholder="Paste your skills, languages, projects, and experience..."
                    className="input-field resize-none"
                  />
                </div>
                <div>
                  <label htmlFor="place-jd" className="label-text">Job Description</label>
                  <textarea
                    id="place-jd"
                    rows={4}
                    value={jobDesc}
                    onChange={(e) => setJobDesc(e.target.value)}
                    placeholder="Paste role requirements (or select a company PDF above)..."
                    className="input-field resize-none"
                  />
                </div>
              </>
            )}

            <Button
              type="submit"
              className="w-full"
              size="lg"
              isLoading={loading}
              disabled={mode === 'eligibility' && !selectedDocId}
            >
              {mode === 'eligibility' ? 'Check Eligibility' : 'Analyze Skill Gaps'}
            </Button>
          </form>

          {/* Past Checks */}
          {mode === 'eligibility' && checks.length > 0 && (
            <div className="mt-6 border-t border-slate-200/80 pt-5 dark:border-navy-800">
              <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Saved Checks ({checks.length})
              </p>
              <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {checks.map((chk) => {
                  const meta = statusMeta[chk.status] || statusMeta.NEEDS_MORE_INFO;
                  return (
                    <div
                      key={chk.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-xs ${
                        activeCheck?.id === chk.id
                          ? 'border-violet-500 bg-violet-50/70 dark:bg-violet-950/40'
                          : 'border-slate-200 hover:border-violet-300 dark:border-navy-800'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveCheck(chk)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate font-semibold text-navy-900 dark:text-white">
                          {chk.companyName}
                        </p>
                        <Badge tone={meta.tone} className="mt-1">{meta.label}</Badge>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCheck(chk.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        aria-label="Delete check"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </Card>

        {/* Report Output */}
        <Card className="flex flex-col p-6 lg:col-span-7">
          {loading ? (
            <div className="my-auto flex flex-col items-center justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
              <p className="mt-3 text-sm text-slate-500">Evaluating criteria from document...</p>
            </div>
          ) : mode === 'eligibility' && activeCheck ? (
            <div className="space-y-5">
              {(() => {
                const meta = statusMeta[activeCheck.status] || statusMeta.NEEDS_MORE_INFO;
                const Icon = meta.icon;
                return (
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-xl font-bold text-navy-900 dark:text-white">
                        {activeCheck.companyName}
                      </h3>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        {activeCheck.summary}
                      </p>
                    </div>
                    <Badge tone={meta.tone} className="px-3 py-1 text-xs">
                      <Icon className="h-3.5 w-3.5" />
                      {meta.label}
                    </Badge>
                  </div>
                );
              })()}

              <div className="flex flex-wrap gap-1.5">
                {(activeCheck.sources || []).map((s, i) => (
                  <SourceCitation key={i} fileName={s.fileName} pageNumber={s.pageNumber} />
                ))}
              </div>

              {activeCheck.reasons?.length > 0 && (
                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Evaluation Reasons
                  </h4>
                  <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200">
                    {activeCheck.reasons.map((r, i) => (
                      <li key={i} className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2 dark:border-navy-800 dark:bg-navy-950/60">
                        {r}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {activeCheck.missingCriteria?.length > 0 && (
                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-amber-600 dark:text-amber-400">
                    Missing Information
                  </h4>
                  <ul className="list-inside list-disc space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {activeCheck.missingCriteria.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </div>
              )}

              {activeCheck.skillGaps?.length > 0 && (
                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-rose-600 dark:text-rose-400">
                    Skill Gaps
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {activeCheck.skillGaps.map((s, i) => (
                      <Badge key={i} tone="rose">{s}</Badge>
                    ))}
                  </div>
                </div>
              )}

              {activeCheck.recommendedTopics?.length > 0 && (
                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-violet-600 dark:text-violet-400">
                    Recommended Preparation
                  </h4>
                  <ul className="list-inside list-disc space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {activeCheck.recommendedTopics.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : mode === 'resume' && resumeAnalysis ? (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-navy-900 dark:text-white">
                  Resume Match Analysis
                </h3>
                <Badge tone="violet" className="px-3 py-1 text-xs">
                  {resumeAnalysis.analysis.matchScore}% Match
                </Badge>
              </div>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {resumeAnalysis.analysis.summary}
              </p>
              {resumeAnalysis.sources?.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {resumeAnalysis.sources.map((s, i) => (
                    <SourceCitation key={i} fileName={s.fileName} pageNumber={s.pageNumber} />
                  ))}
                </div>
              )}
              <div>
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-emerald-600">
                  Matched Skills
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {resumeAnalysis.analysis.matchedSkills.map((s, i) => (
                    <Badge key={i} tone="emerald">{s}</Badge>
                  ))}
                </div>
              </div>
              <div>
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-rose-600">
                  Missing / Gap Skills
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {resumeAnalysis.analysis.skillGaps.map((s, i) => (
                    <Badge key={i} tone="rose">{s}</Badge>
                  ))}
                </div>
              </div>
              <div>
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-violet-600">
                  Recommended Prep Topics
                </h4>
                <ul className="list-inside list-disc space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  {resumeAnalysis.analysis.recommendedTopics.map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <EmptyState
              icon={Briefcase}
              title="No placement report selected"
              description="Upload a company placement criteria PDF and run an eligibility check to see verdicts, skill gaps, and page citations."
              className="flex-1"
            />
          )}
        </Card>
      </div>
    </DashboardLayout>
  );
}

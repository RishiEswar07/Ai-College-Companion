import { useCallback, useEffect, useState } from 'react';
import {
  BookOpenCheck,
  CalendarClock,
  ListChecks,
  HelpCircle,
  MessageSquareText,
  Info,
  Trash2,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import DashboardLayout from '../layouts/DashboardLayout';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import Badge from '../components/common/Badge';
import EmptyState from '../components/common/EmptyState';
import SourceCitation from '../components/common/SourceCitation';
import ChatMessage from '../components/chat/ChatMessage';
import ChatComposer from '../components/chat/ChatComposer';
import { academicApi, chatApi, documentsApi } from '../services/api';
import { useToast } from '../context/ToastContext';

const tools = [
  { id: 'syllabus', label: 'Syllabus Analysis', icon: ListChecks },
  { id: 'study-plan', label: 'Study Plan', icon: CalendarClock },
  { id: 'questions', label: 'Practice Questions', icon: HelpCircle },
  { id: 'chat', label: 'Academic Chat', icon: MessageSquareText },
];

export default function AcademicAssistantPage() {
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState('syllabus');
  const [docs, setDocs] = useState([]);
  const [selectedDocId, setSelectedDocId] = useState('');
  const [subject, setSubject] = useState('');
  const [daysRemaining, setDaysRemaining] = useState('15');
  const [hoursPerDay, setHoursPerDay] = useState('4');
  const [examDate, setExamDate] = useState('');
  const [difficulty, setDifficulty] = useState('Balanced');
  const [marksFilter, setMarksFilter] = useState('ALL');
  const [includeAnswers, setIncludeAnswers] = useState(true);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [syllabusResult, setSyllabusResult] = useState(null);
  const [savedPlans, setSavedPlans] = useState([]);
  const [activePlan, setActivePlan] = useState(null);
  const [questionsResult, setQuestionsResult] = useState(null);

  const [chatId, setChatId] = useState(null);
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState([]);

  const loadInitialData = useCallback(async () => {
    try {
      const [docRes, planRes] = await Promise.all([
        documentsApi.list({ status: 'COMPLETED' }),
        academicApi.getStudyPlans(),
      ]);
      const allDocs = docRes.documents || [];
      setDocs(allDocs);
      const preferred =
        allDocs.find((d) => d.category === 'SYLLABUS' || d.category === 'ACADEMIC_MATERIALS') ||
        allDocs[0];
      if (preferred) setSelectedDocId((prev) => prev || preferred.id);
      setSavedPlans(planRes.studyPlans || []);
    } catch (err) {
      toast.error(err.userMessage || 'Unable to load academic documents.');
    }
  }, [toast]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  // Resume persisted academic chat when navigated from /history?chatId=...
  useEffect(() => {
    const paramChatId = searchParams.get('chatId');
    if (!paramChatId) return;
    setActiveTab('chat');
    chatApi
      .getById(paramChatId)
      .then((data) => {
        setChatId(data.chat.id);
        setChatMessages(data.chat.messages || []);
      })
      .catch((err) => {
        toast.error(err.userMessage || 'Unable to load academic conversation.');
      });
  }, [searchParams, toast]);

  const handleAnalyzeSyllabus = async (e) => {
    e.preventDefault();
    if (!selectedDocId) return toast.error('Upload and select a completed syllabus PDF first.');
    setErrorMsg('');
    setLoading(true);
    try {
      const data = await academicApi.analyzeSyllabus({
        documentId: selectedDocId,
        subject: subject.trim() || undefined,
      });
      setSyllabusResult(data);
      toast.success('Syllabus extracted from document.');
    } catch (err) {
      setErrorMsg(err.userMessage || 'Syllabus analysis failed.');
      toast.error(err.userMessage || 'Syllabus analysis failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateStudyPlan = async (e) => {
    e.preventDefault();
    if (!selectedDocId) return toast.error('Select a completed syllabus PDF first.');
    if (!subject.trim()) return toast.error('Please enter the subject name.');
    setErrorMsg('');
    setLoading(true);
    try {
      const data = await academicApi.generateStudyPlan({
        documentId: selectedDocId,
        subject: subject.trim(),
        daysRemaining: Number(daysRemaining),
        hoursPerDay: Number(hoursPerDay),
        examDate: examDate || undefined,
        difficulty,
      });
      setActivePlan(data.studyPlan);
      setSavedPlans((prev) => [data.studyPlan, ...prev]);
      toast.success('Study plan generated and saved to Supabase!');
    } catch (err) {
      setErrorMsg(err.userMessage || 'Study plan generation failed.');
      toast.error(err.userMessage || 'Study plan generation failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeletePlan = async (id) => {
    if (!window.confirm('Delete this saved study plan?')) return;
    try {
      await academicApi.deleteStudyPlan(id);
      setSavedPlans((prev) => prev.filter((p) => p.id !== id));
      if (activePlan?.id === id) setActivePlan(null);
      toast.success('Study plan deleted.');
    } catch (err) {
      toast.error(err.userMessage || 'Failed to delete study plan.');
    }
  };

  const handleGenerateQuestions = async (e) => {
    e.preventDefault();
    if (!selectedDocId) return toast.error('Select a completed syllabus PDF first.');
    setErrorMsg('');
    setLoading(true);
    try {
      const data = await academicApi.generatePracticeQuestions({
        documentId: selectedDocId,
        subject: subject.trim() || undefined,
        marksFilter,
        includeAnswers,
      });
      setQuestionsResult(data);
      toast.success('Practice questions generated.');
    } catch (err) {
      setErrorMsg(err.userMessage || 'Question generation failed.');
      toast.error(err.userMessage || 'Question generation failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleAcademicChat = async (e) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || loading) return;
    setErrorMsg('');
    setLoading(true);
    const tempId = `temp-${Date.now()}`;
    setChatMessages((prev) => [...prev, { id: tempId, role: 'USER', content: trimmed }]);
    setChatInput('');
    try {
      const data = await academicApi.ask({
        question: trimmed,
        documentId: selectedDocId || undefined,
        chatId: chatId || undefined,
      });
      setChatId(data.chat.id);
      setChatMessages((prev) => [
        ...prev.filter((m) => m.id !== tempId),
        data.userMessage,
        data.assistantMessage,
      ]);
    } catch (err) {
      setMessagesSafeRestore(tempId, trimmed);
      setErrorMsg(err.userMessage || 'Academic chat failed.');
      toast.error(err.userMessage || 'Academic chat failed.');
    } finally {
      setLoading(false);
    }
  };

  const setMessagesSafeRestore = (tempId, trimmed) => {
    setChatMessages((prev) => prev.filter((m) => m.id !== tempId));
    setChatInput(trimmed);
  };

  return (
    <DashboardLayout
      title="AI Academic Assistant"
      subtitle="Syllabus analysis, saved study plans, practice questions, and grounded academic chat"
    >
      {/* Tabs */}
      <div className="mb-6 flex flex-wrap gap-2">
        {tools.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setActiveTab(id);
              setErrorMsg('');
            }}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition ${
              activeTab === id
                ? 'border-violet-600 bg-violet-600 text-white shadow-sm'
                : 'border-slate-200 bg-white text-slate-600 hover:border-violet-300 hover:text-navy-900 dark:border-navy-800 dark:bg-navy-900 dark:text-slate-300'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="mb-5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {activeTab === 'chat' ? (
        <Card className="p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-navy-900 dark:text-white">
                Syllabus RAG Chat
              </h2>
              <p className="text-xs text-slate-500">
                Answers are grounded in your authorized syllabus/academic documents with page citations.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={selectedDocId}
                onChange={(e) => setSelectedDocId(e.target.value)}
                className="input-field max-w-[260px] py-2 text-xs"
              >
                <option value="">All authorized Syllabus PDFs</option>
                {docs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.originalFileName} ({d.category})
                  </option>
                ))}
              </select>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setChatId(null);
                  setChatMessages([]);
                }}
              >
                New Chat
              </Button>
            </div>
          </div>

          <div className="min-h-[260px] max-h-[420px] space-y-4 overflow-y-auto rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 dark:border-navy-800 dark:bg-navy-950/50">
            {chatMessages.length === 0 ? (
              <EmptyState
                icon={MessageSquareText}
                title="Ask a question about your syllabus"
                description="Select a document above or leave on all syllabus PDFs to ask grounded academic questions."
              />
            ) : (
              chatMessages.map((msg) => (
                <ChatMessage
                  key={msg.id}
                  role={String(msg.role).toLowerCase() === 'user' ? 'user' : 'assistant'}
                  content={msg.content}
                  sources={Array.isArray(msg.sources) ? msg.sources : []}
                />
              ))
            )}
            {loading && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-violet-600" />
                Searching syllabus documents...
              </div>
            )}
          </div>

          <div className="mt-4">
            <ChatComposer
              value={chatInput}
              onChange={setChatInput}
              onSubmit={handleAcademicChat}
              isLoading={loading}
              placeholder="Ask about a unit, topic, or exam concept in your uploaded syllabus..."
            />
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Config Panel */}
          <Card className="p-6 lg:col-span-5">
            <Badge tone="violet" className="mb-3">Module 02</Badge>
            <h2 className="font-display text-lg font-bold text-navy-900 dark:text-white">
              {activeTab === 'syllabus'
                ? 'Extract Syllabus Structure'
                : activeTab === 'study-plan'
                  ? 'Generate & Save Study Plan'
                  : 'Generate Practice Questions'}
            </h2>

            <form
              onSubmit={
                activeTab === 'syllabus'
                  ? handleAnalyzeSyllabus
                  : activeTab === 'study-plan'
                    ? handleGenerateStudyPlan
                    : handleGenerateQuestions
              }
              className="mt-5 space-y-4"
            >
              <div>
                <label htmlFor="acad-doc" className="label-text">Authorized Syllabus / Academic PDF</label>
                <select
                  id="acad-doc"
                  value={selectedDocId}
                  onChange={(e) => setSelectedDocId(e.target.value)}
                  className="input-field"
                >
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
                {docs.length === 0 && (
                  <Link to="/documents" className="mt-1 inline-block text-[11px] font-semibold text-violet-600 hover:underline">
                    Upload a syllabus PDF first &rarr;
                  </Link>
                )}
              </div>

              <div>
                <label htmlFor="acad-subject" className="label-text">
                  Subject / Course Name {activeTab === 'study-plan' ? '*' : '(Optional)'}
                </label>
                <input
                  id="acad-subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g., Operating Systems (CS3401)"
                  className="input-field"
                />
              </div>

              {activeTab === 'study-plan' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="acad-days" className="label-text">Days Available</label>
                      <input
                        id="acad-days"
                        type="number"
                        min="1"
                        max="180"
                        value={daysRemaining}
                        onChange={(e) => setDaysRemaining(e.target.value)}
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label htmlFor="acad-hours" className="label-text">Hours / Day</label>
                      <input
                        id="acad-hours"
                        type="number"
                        min="1"
                        max="16"
                        value={hoursPerDay}
                        onChange={(e) => setHoursPerDay(e.target.value)}
                        className="input-field"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="acad-exam" className="label-text">Exam Date (Optional)</label>
                      <input
                        id="acad-exam"
                        type="date"
                        value={examDate}
                        onChange={(e) => setExamDate(e.target.value)}
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label htmlFor="acad-diff" className="label-text">Focus Mode</label>
                      <select
                        id="acad-diff"
                        value={difficulty}
                        onChange={(e) => setDifficulty(e.target.value)}
                        className="input-field"
                      >
                        <option>Balanced</option>
                        <option>High-Weightage Revision</option>
                        <option>Deep Conceptual Mastery</option>
                      </select>
                    </div>
                  </div>
                </>
              )}

              {activeTab === 'questions' && (
                <div className="space-y-3">
                  <div>
                    <label htmlFor="acad-marks" className="label-text">Question Marks</label>
                    <select
                      id="acad-marks"
                      value={marksFilter}
                      onChange={(e) => setMarksFilter(e.target.value)}
                      className="input-field"
                    >
                      <option value="ALL">Mix (2-mark, 5-mark &amp; 10-mark)</option>
                      <option value="2">2-Mark Short Questions</option>
                      <option value="5">5-Mark Medium Questions</option>
                      <option value="10">10-Mark Long Questions</option>
                    </select>
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={includeAnswers}
                      onChange={(e) => setIncludeAnswers(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-violet-600"
                    />
                    Include answers &amp; explanations
                  </label>
                  <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600 dark:border-navy-700 dark:bg-navy-950/60 dark:text-slate-400">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-600 dark:text-violet-400" />
                    <span>Generated questions are practice aids only, not official examination questions.</span>
                  </div>
                </div>
              )}

              <Button type="submit" className="w-full" size="lg" isLoading={loading} disabled={!selectedDocId}>
                {activeTab === 'syllabus'
                  ? 'Analyze Syllabus'
                  : activeTab === 'study-plan'
                    ? 'Build & Save Study Plan'
                    : 'Generate Practice Questions'}
              </Button>
            </form>

            {activeTab === 'study-plan' && savedPlans.length > 0 && (
              <div className="mt-6 border-t border-slate-200/80 pt-5 dark:border-navy-800">
                <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Saved Study Plans ({savedPlans.length})
                </p>
                <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                  {savedPlans.map((plan) => (
                    <div
                      key={plan.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-xs transition ${
                        activePlan?.id === plan.id
                          ? 'border-violet-500 bg-violet-50/70 dark:bg-violet-950/40'
                          : 'border-slate-200 hover:border-violet-300 dark:border-navy-800'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActivePlan(plan)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate font-semibold text-navy-900 dark:text-white">{plan.subject}</p>
                        <p className="text-[11px] text-slate-500">
                          {plan.daysRemaining}d &middot; {plan.hoursPerDay}h/day
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePlan(plan.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                        aria-label="Delete study plan"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>

          {/* Output Panel */}
          <Card className="flex flex-col p-6 lg:col-span-7">
            {loading ? (
              <div className="my-auto flex flex-col items-center justify-center py-16">
                <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
                <p className="mt-3 text-sm text-slate-500">Analyzing uploaded syllabus with Gemini...</p>
              </div>
            ) : activeTab === 'syllabus' && syllabusResult ? (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-bold text-navy-900 dark:text-white">
                      {syllabusResult.analysis.subjectName}
                    </h3>
                    {syllabusResult.analysis.courseCode && (
                      <Badge tone="navy" className="mt-1">{syllabusResult.analysis.courseCode}</Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {syllabusResult.sources.map((s, i) => (
                      <SourceCitation key={i} fileName={s.fileName} pageNumber={s.pageNumber} />
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  {syllabusResult.analysis.units.map((u, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-navy-800 dark:bg-navy-950/60"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-semibold text-sm text-navy-900 dark:text-white">
                          {u.unitNumber}: {u.title}
                        </h4>
                        {Array.isArray(u.pages) && u.pages.length > 0 && (
                          <Badge tone="violet">p.{u.pages.join(', ')}</Badge>
                        )}
                      </div>
                      {u.topics?.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {u.topics.map((t, ti) => (
                            <Badge key={ti} tone="slate">{t}</Badge>
                          ))}
                        </div>
                      )}
                      {u.importantTopics?.length > 0 && (
                        <p className="mt-2.5 text-xs text-violet-700 dark:text-violet-300">
                          <strong>Key Topics:</strong> {u.importantTopics.join(' · ')}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : activeTab === 'study-plan' && activePlan ? (
              <div className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-bold text-navy-900 dark:text-white">
                      {activePlan.subject}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {activePlan.daysRemaining} days &middot; {activePlan.hoursPerDay} hrs/day &middot;{' '}
                      {activePlan.difficulty}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(activePlan.sources || []).map((s, i) => (
                      <SourceCitation key={i} fileName={s.fileName} pageNumber={s.pageNumber} />
                    ))}
                  </div>
                </div>
                {activePlan.planData?.overview && (
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {activePlan.planData.overview}
                  </p>
                )}
                <div className="max-h-[480px] space-y-2.5 overflow-y-auto pr-1">
                  {(activePlan.planData?.schedule || []).map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-navy-800 dark:bg-navy-950/60"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-xs text-navy-900 dark:text-white">
                          {item.day} — {item.focus}
                        </span>
                        <Badge
                          tone={
                            item.type === 'Revision'
                              ? 'amber'
                              : item.type === 'Practice'
                                ? 'emerald'
                                : 'violet'
                          }
                        >
                          {item.type} · {item.hours}h
                        </Badge>
                      </div>
                      <ul className="mt-2 list-inside list-disc space-y-1 text-xs text-slate-600 dark:text-slate-300">
                        {(item.tasks || []).map((t, ti) => (
                          <li key={ti}>{t}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            ) : activeTab === 'questions' && questionsResult ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-amber-200/80 bg-amber-50/80 p-3 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                  {questionsResult.disclaimer}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {questionsResult.sources.map((s, i) => (
                    <SourceCitation key={i} fileName={s.fileName} pageNumber={s.pageNumber} />
                  ))}
                </div>
                <div className="max-h-[480px] space-y-4 overflow-y-auto pr-1">
                  {questionsResult.units.map((u, ui) => (
                    <div key={ui} className="space-y-2.5">
                      <h4 className="font-display text-sm font-bold text-navy-900 dark:text-white">
                        {u.unit}
                      </h4>
                      {(u.questions || []).map((q, qi) => (
                        <div
                          key={qi}
                          className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-navy-800 dark:bg-navy-950/60"
                        >
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <Badge tone="violet">{q.marks} Marks</Badge>
                            <span className="text-[11px] font-mono text-slate-400">
                              {q.topic}{q.pageNumber ? ` · p.${q.pageNumber}` : ''}
                            </span>
                          </div>
                          <p className="text-xs font-medium text-navy-900 dark:text-white">{q.question}</p>
                          {q.answer && (
                            <p className="mt-2 border-t border-slate-200/70 pt-2 text-xs leading-relaxed text-slate-600 dark:border-navy-800 dark:text-slate-300">
                              <strong>Answer:</strong> {q.answer}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <EmptyState
                icon={BookOpenCheck}
                title="Ready to analyze your syllabus"
                description="Select an authorized syllabus PDF and run analysis, build a saved study plan, or generate grounded practice questions."
                className="flex-1"
              />
            )}
          </Card>
        </div>
      )}
    </DashboardLayout>
  );
}

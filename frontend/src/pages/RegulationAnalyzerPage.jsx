import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Scale,
  GitCompareArrows,
  ArrowLeftRight,
  FileText,
  MessageSquareText,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import Badge from '../components/common/Badge';
import EmptyState from '../components/common/EmptyState';
import SourceCitation from '../components/common/SourceCitation';
import ChatMessage from '../components/chat/ChatMessage';
import ChatComposer from '../components/chat/ChatComposer';
import { chatApi, documentsApi, regulationsApi } from '../services/api';
import { useToast } from '../context/ToastContext';

const modes = [
  { id: 'compare', label: 'Compare Regulations', icon: GitCompareArrows },
  { id: 'analyze', label: 'Analyze Single Regulation', icon: FileText },
  { id: 'ask', label: 'Regulation Q&A', icon: MessageSquareText },
];

export default function RegulationAnalyzerPage() {
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState('compare');
  const [docs, setDocs] = useState([]);
  const [baseDocId, setBaseDocId] = useState('');
  const [newDocId, setNewDocId] = useState('');
  const [focusTopic, setFocusTopic] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [comparison, setComparison] = useState(null);
  const [singleAnalysis, setSingleAnalysis] = useState(null);

  const [chatId, setChatId] = useState(null);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([]);

  const loadDocs = useCallback(async () => {
    try {
      const data = await documentsApi.list({ status: 'COMPLETED' });
      const all = data.documents || [];
      setDocs(all);
      const regDocs = all.filter((d) => d.category === 'REGULATIONS');
      const pool = regDocs.length >= 2 ? regDocs : all;
      if (pool[0]) setBaseDocId((prev) => prev || pool[0].id);
      if (pool[1]) setNewDocId((prev) => prev || pool[1].id);
    } catch (err) {
      toast.error(err.userMessage || 'Unable to load regulation documents.');
    }
  }, [toast]);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  // Resume persisted regulation chat when navigated from /history?chatId=...
  useEffect(() => {
    const paramChatId = searchParams.get('chatId');
    if (!paramChatId) return;
    setMode('ask');
    chatApi
      .getById(paramChatId)
      .then((data) => {
        setChatId(data.chat.id);
        setMessages(data.chat.messages || []);
      })
      .catch((err) => {
        toast.error(err.userMessage || 'Unable to load regulation conversation.');
      });
  }, [searchParams, toast]);

  const handleCompare = async (e) => {
    e.preventDefault();
    if (!baseDocId || !newDocId) return toast.error('Select two regulation PDFs to compare.');
    if (baseDocId === newDocId) return toast.error('Select two different regulation PDFs.');
    setErrorMsg('');
    setLoading(true);
    try {
      const data = await regulationsApi.compare({
        baseDocumentId: baseDocId,
        newDocumentId: newDocId,
        focusTopic: focusTopic.trim() || undefined,
      });
      setComparison(data);
      toast.success('Regulation comparison complete.');
    } catch (err) {
      setErrorMsg(err.userMessage || 'Regulation comparison failed.');
      toast.error(err.userMessage || 'Regulation comparison failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleAnalyze = async (e) => {
    e.preventDefault();
    if (!baseDocId) return toast.error('Select a regulation PDF to analyze.');
    setErrorMsg('');
    setLoading(true);
    try {
      const data = await regulationsApi.explain({
        mode: 'analyze',
        documentId: baseDocId,
      });
      setSingleAnalysis(data);
      toast.success('Regulation rules extracted.');
    } catch (err) {
      setErrorMsg(err.userMessage || 'Regulation analysis failed.');
      toast.error(err.userMessage || 'Regulation analysis failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleAsk = async (e) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || loading) return;
    setErrorMsg('');
    setLoading(true);
    const tempId = `temp-${Date.now()}`;
    setMessages((prev) => [...prev, { id: tempId, role: 'USER', content: trimmed }]);
    setQuestion('');
    try {
      const data = await regulationsApi.explain({
        mode: 'ask',
        question: trimmed,
        documentId: baseDocId || undefined,
        chatId: chatId || undefined,
      });
      setChatId(data.chat.id);
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempId),
        data.userMessage,
        data.assistantMessage,
      ]);
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setQuestion(trimmed);
      setErrorMsg(err.userMessage || 'Failed to answer regulation question.');
      toast.error(err.userMessage || 'Failed to answer regulation question.');
    } finally {
      setLoading(false);
    }
  };

  const comp = comparison?.comparison;

  return (
    <DashboardLayout
      title="AI College Regulation Analyzer"
      subtitle="Compare regulation versions, inspect official rules, and ask grounded questions"
    >
      {/* Mode Switch */}
      <div className="mb-6 flex flex-wrap gap-2">
        {modes.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setMode(id);
              setErrorMsg('');
            }}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition ${
              mode === id
                ? 'border-violet-600 bg-violet-600 text-white shadow-sm'
                : 'border-slate-200 bg-white text-slate-600 hover:border-violet-300 dark:border-navy-800 dark:bg-navy-900 dark:text-slate-300'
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

      {mode === 'compare' && (
        <>
          <Card className="p-6">
            <Badge tone="violet" className="mb-2">Module 04</Badge>
            <h2 className="font-display text-lg font-bold text-navy-900 dark:text-white">
              Select Regulations to Compare
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Only changes directly supported by both uploaded regulation PDFs are reported.
            </p>

            <form onSubmit={handleCompare} className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-12">
              <div className="md:col-span-5">
                <label htmlFor="reg-old" className="label-text">Base Regulation (Old)</label>
                <select
                  id="reg-old"
                  value={baseDocId}
                  onChange={(e) => setBaseDocId(e.target.value)}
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
              </div>

              <div className="hidden items-end justify-center pb-2.5 md:col-span-2 md:flex">
                <div className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-500 dark:border-navy-700 dark:bg-navy-800">
                  <ArrowLeftRight className="h-4 w-4" />
                </div>
              </div>

              <div className="md:col-span-5">
                <label htmlFor="reg-new" className="label-text">Updated Regulation (New)</label>
                <select
                  id="reg-new"
                  value={newDocId}
                  onChange={(e) => setNewDocId(e.target.value)}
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
              </div>

              <div className="md:col-span-9">
                <label htmlFor="reg-focus" className="label-text">Specific Rule or Topic (Optional)</label>
                <input
                  id="reg-focus"
                  type="text"
                  value={focusTopic}
                  onChange={(e) => setFocusTopic(e.target.value)}
                  placeholder="e.g., Attendance requirements, minimum passing marks, arrears..."
                  className="input-field"
                />
              </div>

              <div className="flex items-end md:col-span-3">
                <Button
                  type="submit"
                  className="w-full"
                  size="lg"
                  isLoading={loading}
                  disabled={!baseDocId || !newDocId}
                >
                  Compare
                </Button>
              </div>
            </form>
          </Card>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-4">
            <Card className="p-4 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Modified</span>
              <Badge tone="amber">{comp ? comp.modifiedRules.length : '—'}</Badge>
            </Card>
            <Card className="p-4 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Added</span>
              <Badge tone="emerald">{comp ? comp.addedRules.length : '—'}</Badge>
            </Card>
            <Card className="p-4 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Removed</span>
              <Badge tone="rose">{comp ? comp.removedRules.length : '—'}</Badge>
            </Card>
            <Card className="p-4 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Unchanged</span>
              <Badge tone="slate">{comp ? comp.unchangedRules.length : '—'}</Badge>
            </Card>
          </div>

          <Card className="mt-6 p-6">
            {loading ? (
              <div className="flex flex-col items-center justify-center py-14">
                <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
                <p className="mt-3 text-sm text-slate-500">Comparing regulation PDFs...</p>
              </div>
            ) : comp ? (
              <div className="space-y-6">
                <div>
                  <h3 className="font-display text-base font-bold text-navy-900 dark:text-white">
                    Comparison Summary
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {comp.summary}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {comparison.sources.map((s, i) => (
                      <SourceCitation key={i} fileName={s.fileName} pageNumber={s.pageNumber} />
                    ))}
                  </div>
                </div>

                {comp.modifiedRules.length > 0 && (
                  <div className="overflow-x-auto">
                    <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-amber-600">
                      Modified Rules
                    </h4>
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 dark:border-navy-800 dark:bg-navy-950/60">
                        <tr>
                          <th className="p-3">Topic</th>
                          <th className="p-3">{comp.baseDocument.fileName}</th>
                          <th className="p-3">{comp.newDocument.fileName}</th>
                          <th className="p-3">AI Explanation</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/70 dark:divide-navy-800">
                        {comp.modifiedRules.map((r, i) => (
                          <tr key={i}>
                            <td className="p-3 font-semibold text-navy-900 dark:text-white">{r.topic}</td>
                            <td className="p-3 text-slate-600 dark:text-slate-300">
                              {r.oldRule} {r.oldPage ? <Badge tone="slate">p.{r.oldPage}</Badge> : null}
                            </td>
                            <td className="p-3 text-slate-600 dark:text-slate-300">
                              {r.newRule} {r.newPage ? <Badge tone="violet">p.{r.newPage}</Badge> : null}
                            </td>
                            <td className="p-3 italic text-slate-500">{r.explanation}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {comp.addedRules.length > 0 && (
                  <div>
                    <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-emerald-600">
                      Added Rules
                    </h4>
                    <div className="space-y-2">
                      {comp.addedRules.map((r, i) => (
                        <div key={i} className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3 text-xs dark:border-emerald-900/50 dark:bg-emerald-950/30">
                          <div className="flex justify-between gap-2 font-semibold text-navy-900 dark:text-white">
                            <span>{r.topic}</span>
                            {r.newPage && <Badge tone="emerald">p.{r.newPage}</Badge>}
                          </div>
                          <p className="mt-1 text-slate-700 dark:text-slate-200">{r.newRule}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {comp.removedRules.length > 0 && (
                  <div>
                    <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-rose-600">
                      Removed Rules
                    </h4>
                    <div className="space-y-2">
                      {comp.removedRules.map((r, i) => (
                        <div key={i} className="rounded-xl border border-rose-200/80 bg-rose-50/50 p-3 text-xs dark:border-rose-900/50 dark:bg-rose-950/30">
                          <div className="flex justify-between gap-2 font-semibold text-navy-900 dark:text-white">
                            <span>{r.topic}</span>
                            {r.oldPage && <Badge tone="rose">p.{r.oldPage}</Badge>}
                          </div>
                          <p className="mt-1 text-slate-700 dark:text-slate-200">{r.oldRule}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {comp.unchangedRules.length > 0 && (
                  <div>
                    <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                      Unchanged Rules
                    </h4>
                    <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                      {comp.unchangedRules.map((r, i) => (
                        <li key={i} className="rounded-lg border border-slate-200/70 bg-slate-50/60 px-3 py-2 dark:border-navy-800 dark:bg-navy-950/50">
                          <strong>{r.topic}:</strong> {r.rule}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <EmptyState
                icon={Scale}
                title="No regulation comparison generated yet"
                description="Select two regulation PDFs above to inspect modified, added, removed, and unchanged rules with exact page references."
              />
            )}
          </Card>
        </>
      )}

      {mode === 'analyze' && (
        <Card className="p-6">
          <form onSubmit={handleAnalyze} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label htmlFor="single-reg" className="label-text">Regulation PDF</label>
              <select
                id="single-reg"
                value={baseDocId}
                onChange={(e) => setBaseDocId(e.target.value)}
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
            </div>
            <Button type="submit" size="lg" isLoading={loading} disabled={!baseDocId}>
              Analyze Rules
            </Button>
          </form>

          <div className="mt-6">
            {loading ? (
              <div className="flex flex-col items-center justify-center py-14">
                <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
                <p className="mt-3 text-sm text-slate-500">Extracting official rules...</p>
              </div>
            ) : singleAnalysis ? (
              <div className="space-y-4">
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {singleAnalysis.analysis.overallSummary}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {singleAnalysis.sources.map((s, i) => (
                    <SourceCitation key={i} fileName={s.fileName} pageNumber={s.pageNumber} />
                  ))}
                </div>
                <div className="space-y-3">
                  {singleAnalysis.analysis.rules.map((r, i) => (
                    <div key={i} className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-navy-800 dark:bg-navy-950/60">
                      <div className="flex items-center justify-between gap-2">
                        <Badge tone="navy">{r.category}</Badge>
                        {r.pageNumber && <Badge tone="violet">p.{r.pageNumber}</Badge>}
                      </div>
                      <p className="mt-2.5 text-xs text-navy-900 dark:text-white">
                        <strong>Official Text:</strong> {r.officialText}
                      </p>
                      <p className="mt-1.5 border-t border-slate-200/70 pt-1.5 text-xs italic text-slate-600 dark:border-navy-800 dark:text-slate-300">
                        <strong>AI Explanation:</strong> {r.aiExplanation}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <EmptyState
                icon={FileText}
                title="No regulation analyzed yet"
                description="Select an uploaded regulation PDF to extract rules clearly separating official wording from AI explanations."
              />
            )}
          </div>
        </Card>
      )}

      {mode === 'ask' && (
        <Card className="p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <select
              value={baseDocId}
              onChange={(e) => setBaseDocId(e.target.value)}
              className="input-field max-w-[280px] py-2 text-xs"
            >
              <option value="">All authorized Regulation PDFs</option>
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
                setMessages([]);
              }}
            >
              New Chat
            </Button>
          </div>
          <div className="min-h-[260px] max-h-[420px] space-y-4 overflow-y-auto rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 dark:border-navy-800 dark:bg-navy-950/50">
            {messages.length === 0 ? (
              <EmptyState
                icon={MessageSquareText}
                title="Ask a regulation question"
                description="Examples: minimum attendance requirement, allowed arrears, or examination eligibility rules."
              />
            ) : (
              messages.map((msg) => (
                <ChatMessage
                  key={msg.id}
                  role={String(msg.role).toLowerCase() === 'user' ? 'user' : 'assistant'}
                  content={msg.content}
                  sources={Array.isArray(msg.sources) ? msg.sources : []}
                />
              ))
            )}
          </div>
          <div className="mt-4">
            <ChatComposer
              value={question}
              onChange={setQuestion}
              onSubmit={handleAsk}
              isLoading={loading}
              placeholder="Ask a question about attendance, arrears, credits, or exam rules..."
            />
          </div>
        </Card>
      )}
    </DashboardLayout>
  );
}

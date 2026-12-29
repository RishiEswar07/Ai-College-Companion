import { Link } from 'react-router-dom';
import {
  ArrowRight,
  MessageSquareText,
  BookOpenCheck,
  Briefcase,
  Scale,
  FileUp,
  Cpu,
  Database,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  FileText,
} from 'lucide-react';
import Navbar from '../components/layout/Navbar';
import Button from '../components/common/Button';
import Badge from '../components/common/Badge';
import Logo from '../components/common/Logo';

const modules = [
  {
    icon: MessageSquareText,
    title: 'AI College Knowledge Assistant',
    tag: 'Module 01',
    description:
      'Ask questions across syllabi, timetables, circulars, academic calendars, and handbooks. Every response cites the exact PDF and page number.',
    highlights: ['Semantic pgvector search', 'Strict grounded answers', 'Zero hallucinated dates'],
    path: '/assistant',
    color: 'from-violet-600 to-indigo-600',
  },
  {
    icon: BookOpenCheck,
    title: 'AI Academic Assistant',
    tag: 'Module 02',
    description:
      'Analyze subject-wise syllabi, extract high-priority topics, build personalized countdown study plans, and generate practice questions.',
    highlights: ['Day-by-day study schedules', 'Topic extraction from PDFs', 'Practice Q&A drills'],
    path: '/academic',
    color: 'from-navy-800 to-violet-700',
  },
  {
    icon: Briefcase,
    title: 'AI Placement Assistant',
    tag: 'Module 03',
    description:
      'Upload company placement criteria PDFs and compare them directly against your CGPA, arrear count, skills, and resume.',
    highlights: ['CGPA & arrear checks', 'Resume vs JD skill gaps', 'Prep topic guidance'],
    path: '/placement',
    color: 'from-indigo-600 to-blue-700',
  },
  {
    icon: Scale,
    title: 'AI Regulation Analyzer',
    tag: 'Module 04',
    description:
      'Upload multiple college regulations side by side to detect changed rules, added clauses, attendance norms, and exam eligibility.',
    highlights: ['Old vs new PDF comparison', 'Highlighted policy changes', 'Source page references'],
    path: '/regulations',
    color: 'from-violet-700 to-purple-700',
  },
];

const pipelineSteps = [
  {
    step: '01',
    icon: FileUp,
    title: 'Upload & Validate PDF',
    desc: 'MIME type, file signature, and size validation before secure storage.',
  },
  {
    step: '02',
    icon: FileText,
    title: 'Extract & Chunk',
    desc: 'Page-aware text extraction split into ~800-token overlapping chunks.',
  },
  {
    step: '03',
    icon: Database,
    title: 'Embed in pgvector',
    desc: 'Gemini embeddings indexed in PostgreSQL for fast cosine similarity search.',
  },
  {
    step: '04',
    icon: Cpu,
    title: 'Grounded Generation',
    desc: 'Gemini answers strictly from retrieved context with source citations.',
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-slate-50 text-navy-900 dark:bg-navy-950 dark:text-slate-100">
      <Navbar />

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200/70 bg-white dark:border-navy-800 dark:bg-navy-950">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(124,58,237,0.14),transparent_60%)] dark:bg-[radial-gradient(ellipse_at_top,rgba(124,58,237,0.22),transparent_60%)]" />
        <div className="relative mx-auto max-w-7xl px-4 pb-20 pt-16 sm:px-6 sm:pb-24 sm:pt-20 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <Badge tone="violet" className="mb-5 px-3 py-1">
              <Sparkles className="h-3 w-3" />
              RAG-Powered Student Support Platform
            </Badge>
            <h1 className="font-display text-4xl font-extrabold leading-[1.1] tracking-tight text-navy-950 dark:text-white sm:text-5xl lg:text-6xl">
              Your College Knowledge,{' '}
              <span className="bg-gradient-to-r from-violet-600 via-indigo-600 to-navy-700 bg-clip-text text-transparent dark:from-violet-400 dark:via-indigo-300 dark:to-white">
                Intelligently Cited
              </span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-300 sm:text-lg">
              AI College Companion helps students navigate exam timetables, master syllabi, check placement eligibility, and compare regulations — grounded strictly in uploaded college PDFs via PostgreSQL pgvector and Google Gemini.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link to="/register" className="w-full sm:w-auto">
                <Button size="lg" className="w-full sm:w-auto">
                  Start Using Companion
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/dashboard" className="w-full sm:w-auto">
                <Button variant="secondary" size="lg" className="w-full sm:w-auto">
                  Explore Dashboard UI
                </Button>
              </Link>
            </div>
          </div>

          {/* Interactive Architecture Preview Card */}
          <div className="mx-auto mt-14 max-w-5xl rounded-2xl border border-slate-200/90 bg-slate-50/70 p-2 shadow-soft dark:border-navy-800 dark:bg-navy-900/70">
            <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white dark:border-navy-800 dark:bg-navy-950">
              <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-3 dark:border-navy-800">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-navy-700" />
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-navy-700" />
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-navy-700" />
                </div>
                <span className="font-mono text-[11px] text-slate-400">
                  ai-college-companion / rag-workspace
                </span>
                <Badge tone="emerald">pgvector + Gemini</Badge>
              </div>
              <div className="grid grid-cols-1 divide-y divide-slate-200/80 dark:divide-navy-800 md:grid-cols-3 md:divide-x md:divide-y-0">
                <div className="p-5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400">
                    Step 1 &middot; Retrieve
                  </p>
                  <p className="mt-2 text-sm font-semibold text-navy-900 dark:text-white">
                    Exact Document Context
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    Cosine similarity search filters chunks by user authorization and category before generation.
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400">
                    Step 2 &middot; Verify
                  </p>
                  <p className="mt-2 text-sm font-semibold text-navy-900 dark:text-white">
                    Zero Fabrication Guardrail
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    If uploaded PDFs do not cover a question, the assistant transparently reports it is unavailable.
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400">
                    Step 3 &middot; Cite
                  </p>
                  <p className="mt-2 text-sm font-semibold text-navy-900 dark:text-white">
                    Document &amp; Page Links
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    Responses attach deduplicated source filenames and page numbers for instant verification.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Four Core Modules */}
      <section id="modules" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <Badge tone="navy">4 Intelligent Modules</Badge>
          <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-navy-950 dark:text-white">
            Purpose-built workflows for every semester
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 sm:text-base">
            From daily campus circulars to final-year placements, each module connects directly to your document library.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
          {modules.map((mod) => {
            const Icon = mod.icon;
            return (
              <div
                key={mod.title}
                className="group card-surface flex flex-col justify-between p-6 hover:-translate-y-0.5 hover:border-violet-300/80 hover:shadow-soft dark:hover:border-violet-700/70"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div
                      className={`flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br ${mod.color} text-white shadow-sm`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-400">
                      {mod.tag}
                    </span>
                  </div>
                  <h3 className="mt-5 font-display text-xl font-bold text-navy-950 dark:text-white">
                    {mod.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {mod.description}
                  </p>
                  <ul className="mt-4 space-y-2">
                    {mod.highlights.map((item) => (
                      <li
                        key={item}
                        className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-violet-600 dark:text-violet-400" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  to={mod.path}
                  className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-violet-600 transition group-hover:gap-2.5 dark:text-violet-400"
                >
                  Open module layout
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      {/* RAG Pipeline */}
      <section
        id="rag-pipeline"
        className="border-y border-slate-200/80 bg-white py-20 dark:border-navy-800 dark:bg-navy-900/50"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <Badge tone="violet">Architecture</Badge>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-navy-950 dark:text-white">
              End-to-End Retrieval-Augmented Generation
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 sm:text-base">
              Designed for accuracy, traceability, and strict document isolation.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {pipelineSteps.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-5 dark:border-navy-800 dark:bg-navy-950/70"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-400">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="font-mono text-lg font-bold text-slate-300 dark:text-navy-700">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="mt-4 font-display text-base font-bold text-navy-950 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Security Banner */}
      <section id="security" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl bg-navy-950 p-8 text-white shadow-xl sm:p-12">
          <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-violet-600/30 blur-3xl" />
          <div className="relative z-10 flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-violet-200">
                <ShieldCheck className="h-4 w-4" />
                Built with Security First
              </div>
              <h2 className="mt-4 font-display text-2xl font-bold sm:text-3xl">
                Private student documents stay strictly isolated.
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                JWT authentication, bcryptjs password hashing, role-based access control (Student &amp; Admin), PDF signature validation, Helmet security headers, and scoped pgvector retrieval prevent cross-user data leaks.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-3">
              <Link to="/register">
                <Button size="lg">Create Account</Button>
              </Link>
              <Link to="/login">
                <Button
                  variant="secondary"
                  size="lg"
                  className="border-white/20 bg-white/10 text-white hover:bg-white/20 dark:border-white/20 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
                >
                  Sign In
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200/80 bg-white py-8 dark:border-navy-800 dark:bg-navy-950">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6 lg:px-8">
          <Logo />
          <p className="text-xs text-slate-500 dark:text-slate-400">
            AI College Companion &middot; React, Express, PostgreSQL, pgvector &amp; Google Gemini
          </p>
        </div>
      </footer>
    </div>
  );
}

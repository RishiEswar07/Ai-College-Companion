import { Link } from 'react-router-dom';
import { ShieldCheck, FileSearch, Sparkles } from 'lucide-react';
import Logo from '../components/common/Logo';
import ThemeToggle from '../components/common/ThemeToggle';

export default function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="grid min-h-screen grid-cols-1 bg-slate-50 dark:bg-navy-950 lg:grid-cols-12">
      {/* Left Brand Panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-navy-950 p-10 text-white lg:col-span-5 lg:flex">
        <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-violet-600/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-indigo-500/20 blur-3xl" />

        <Link to="/" className="relative z-10 w-fit">
          <Logo light />
        </Link>

        <div className="relative z-10 max-w-md space-y-6">
          <h2 className="font-display text-3xl font-extrabold leading-tight tracking-tight">
            Your entire campus handbook, grounded by AI.
          </h2>
          <p className="text-sm leading-relaxed text-slate-300">
            Upload syllabi, timetables, circulars, placement criteria, and regulations. Every answer cites the exact PDF and page number — zero hallucinated rules.
          </p>

          <div className="space-y-3.5 pt-2">
            {[
              { icon: FileSearch, text: 'Semantic vector search powered by PostgreSQL pgvector' },
              { icon: Sparkles, text: 'Grounded answers & study plans with Google Gemini' },
              { icon: ShieldCheck, text: 'Role-based access protecting private student documents' },
            ].map(({ icon: Icon, text }) => (
              <div key={text} className="flex items-center gap-3 text-xs text-slate-200">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-violet-300">
                  <Icon className="h-4 w-4" />
                </div>
                <span>{text}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="relative z-10 text-xs text-slate-400">
          AI College Companion &middot; RAG Student Support Platform
        </p>
      </div>

      {/* Right Form Panel */}
      <div className="flex flex-col lg:col-span-7">
        <div className="flex h-16 items-center justify-between px-6 sm:px-10">
          <Link to="/" className="lg:hidden">
            <Logo />
          </Link>
          <div className="ml-auto flex items-center gap-3">
            <Link
              to="/"
              className="text-xs font-medium text-slate-500 transition hover:text-navy-900 dark:text-slate-400 dark:hover:text-white"
            >
              Back to home
            </Link>
            <ThemeToggle />
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center px-6 py-8 sm:px-10">
          <div className="w-full max-w-md animate-fade-up">
            <h1 className="font-display text-2xl font-bold tracking-tight text-navy-900 dark:text-white">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
            )}
            <div className="mt-6">{children}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

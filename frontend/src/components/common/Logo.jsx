import { GraduationCap, Sparkles } from 'lucide-react';

export default function Logo({ compact = false, light = false }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-violet-500 to-navy-700 text-white shadow-glow">
        <GraduationCap className="h-5 w-5" />
        <Sparkles className="absolute -right-1 -top-1 h-3.5 w-3.5 text-violet-300" />
      </div>
      {!compact && (
        <div className="leading-none">
          <span
            className={`font-display text-sm font-bold tracking-tight ${
              light ? 'text-white' : 'text-navy-900 dark:text-white'
            }`}
          >
            College<span className="text-violet-600 dark:text-violet-400">AI</span>
          </span>
          <p
            className={`mt-0.5 text-[10px] font-medium uppercase tracking-wider ${
              light ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Companion
          </p>
        </div>
      )}
    </div>
  );
}

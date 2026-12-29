import { ArrowUpRight } from 'lucide-react';

export default function SuggestedPrompts({ prompts = [], onSelect }) {
  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      {prompts.map((prompt) => (
        <button
          key={prompt}
          type="button"
          onClick={() => onSelect?.(prompt)}
          className="group flex items-start justify-between gap-2 rounded-xl border border-slate-200/90 bg-white px-4 py-3 text-left text-xs leading-relaxed text-slate-700 transition hover:border-violet-300 hover:bg-violet-50/40 hover:text-navy-900 dark:border-navy-800 dark:bg-navy-900 dark:text-slate-300 dark:hover:border-violet-700 dark:hover:bg-violet-950/30 dark:hover:text-white"
        >
          <span>{prompt}</span>
          <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-violet-600 dark:group-hover:text-violet-400" />
        </button>
      ))}
    </div>
  );
}

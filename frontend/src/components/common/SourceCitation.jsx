import { FileText } from 'lucide-react';

export default function SourceCitation({ fileName, pageNumber, similarity }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-navy-800 dark:border-navy-700 dark:bg-navy-800/80 dark:text-slate-200">
      <FileText className="h-3.5 w-3.5 shrink-0 text-violet-600 dark:text-violet-400" />
      <span className="max-w-[180px] truncate">{fileName}</span>
      {pageNumber != null && (
        <span className="rounded bg-violet-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-violet-700 dark:bg-violet-950 dark:text-violet-300">
          p.{pageNumber}
        </span>
      )}
      {similarity != null && (
        <span className="font-mono text-[10px] text-slate-400">{Math.round(similarity * 100)}%</span>
      )}
    </span>
  );
}

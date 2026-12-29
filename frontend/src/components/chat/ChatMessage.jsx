import { Sparkles, User } from 'lucide-react';
import SourceCitation from '../common/SourceCitation';

export default function ChatMessage({ role, content, sources = [], timestamp, statusNotice }) {
  const isUser = role === 'user';

  return (
    <div className={`flex gap-3 sm:gap-4 ${isUser ? 'flex-row-reverse' : 'flex-row'} animate-fade-up`}>
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
          isUser
            ? 'bg-navy-900 text-white dark:bg-slate-100 dark:text-navy-950'
            : 'bg-gradient-to-br from-violet-600 to-navy-700 text-white shadow-sm'
        }`}
      >
        {isUser ? <User className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
      </div>

      <div className={`flex max-w-[85%] flex-col sm:max-w-[78%] ${isUser ? 'items-end' : 'items-start'}`}>
        <div
          className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
            isUser
              ? 'rounded-tr-sm bg-navy-900 text-white dark:bg-violet-600'
              : 'rounded-tl-sm border border-slate-200/80 bg-white text-navy-900 shadow-sm dark:border-navy-800 dark:bg-navy-900 dark:text-slate-100'
          }`}
        >
          <p className="whitespace-pre-wrap">{content}</p>
          {statusNotice && (
            <p className="mt-2 rounded-lg border border-amber-200/70 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300">
              {statusNotice}
            </p>
          )}
        </div>

        {sources.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {sources.map((src, idx) => (
              <SourceCitation
                key={`${src.fileName}-${src.pageNumber}-${idx}`}
                fileName={src.fileName}
                pageNumber={src.pageNumber}
                similarity={src.similarity}
              />
            ))}
          </div>
        )}

        {timestamp && (
          <span className="mt-1 px-1 text-[10px] text-slate-400 dark:text-slate-500">
            {timestamp}
          </span>
        )}
      </div>
    </div>
  );
}

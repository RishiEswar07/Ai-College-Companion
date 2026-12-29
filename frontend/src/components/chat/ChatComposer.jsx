import { useRef } from 'react';
import { SendHorizontal, Paperclip } from 'lucide-react';
import Button from '../common/Button';

export default function ChatComposer({
  value,
  onChange,
  onSubmit,
  placeholder = 'Ask anything grounded in your uploaded college documents...',
  disabled = false,
  isLoading = false,
  onAttachClick,
  footerHint = 'Answers are strictly grounded in uploaded PDFs via RAG. Unverified info will not be fabricated.',
}) {
  const textareaRef = useRef(null);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (value.trim() && !disabled && !isLoading) {
        onSubmit?.(e);
      }
    }
  };

  return (
    <form onSubmit={onSubmit} className="w-full">
      <div className="relative rounded-2xl border border-slate-200 bg-white shadow-soft transition-all focus-within:border-violet-500 focus-within:ring-4 focus-within:ring-violet-500/10 dark:border-navy-700 dark:bg-navy-900 dark:focus-within:border-violet-500">
        <textarea
          ref={textareaRef}
          rows={2}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          placeholder={placeholder}
          className="w-full resize-none bg-transparent px-4 pb-12 pt-3.5 text-sm text-navy-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
        />
        <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {onAttachClick && (
              <button
                type="button"
                onClick={onAttachClick}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-navy-900 dark:text-slate-400 dark:hover:bg-navy-800 dark:hover:text-white"
              >
                <Paperclip className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Upload PDF</span>
              </button>
            )}
          </div>
          <Button
            type="submit"
            size="sm"
            disabled={!value.trim() || disabled}
            isLoading={isLoading}
          >
            <span>Send</span>
            <SendHorizontal className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
      {footerHint && (
        <p className="mt-2 text-center text-[11px] text-slate-400 dark:text-slate-500">
          {footerHint}
        </p>
      )}
    </form>
  );
}

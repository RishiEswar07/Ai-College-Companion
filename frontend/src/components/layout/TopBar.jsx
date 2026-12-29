import { Link } from 'react-router-dom';
import { Menu, Upload, UserCircle } from 'lucide-react';
import ThemeToggle from '../common/ThemeToggle';
import Button from '../common/Button';
import { useAuth } from '../../context/AuthContext';

export default function TopBar({ title, subtitle, onMenuClick }) {
  const { user } = useAuth();

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200/80 px-4 glass-surface dark:border-navy-800 sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onMenuClick}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-navy-900 transition hover:bg-slate-100 dark:border-navy-700 dark:text-slate-100 dark:hover:bg-navy-800 lg:hidden"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <h1 className="truncate font-display text-base font-bold text-navy-900 dark:text-white sm:text-lg">
            {title}
          </h1>
          {subtitle && (
            <p className="hidden truncate text-xs text-slate-500 dark:text-slate-400 sm:block">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
        <Link to="/documents" className="hidden sm:block">
          <Button variant="secondary" size="sm">
            <Upload className="h-3.5 w-3.5" />
            Quick Upload
          </Button>
        </Link>
        <ThemeToggle />
        <Link
          to="/profile"
          className="flex h-9 items-center gap-2 rounded-xl border border-slate-200/90 bg-white px-2.5 text-sm font-medium text-navy-900 transition hover:border-violet-300 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-100 dark:hover:border-violet-600"
        >
          <UserCircle className="h-5 w-5 text-violet-600 dark:text-violet-400" />
          <span className="hidden max-w-[130px] truncate text-xs sm:inline">
            {user?.name || 'Account'}
          </span>
        </Link>
      </div>
    </header>
  );
}

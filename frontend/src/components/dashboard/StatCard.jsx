import Card from '../common/Card';
import Skeleton from '../common/Skeleton';

export default function StatCard({ label, value, subtitle, icon: Icon, loading = false, accent = 'violet' }) {
  const accentStyles = {
    violet: 'bg-violet-50 text-violet-600 dark:bg-violet-950/70 dark:text-violet-400',
    navy: 'bg-navy-50 text-navy-700 dark:bg-navy-800 dark:text-slate-200',
    emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-400',
    amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950/70 dark:text-amber-400',
  };

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {label}
          </p>
          {loading ? (
            <Skeleton className="mt-3 h-7 w-16" />
          ) : (
            <p className="mt-2 font-display text-2xl font-bold tracking-tight text-navy-900 dark:text-white">
              {value}
            </p>
          )}
          {subtitle && (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
          )}
        </div>
        {Icon && (
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${accentStyles[accent]}`}>
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
    </Card>
  );
}

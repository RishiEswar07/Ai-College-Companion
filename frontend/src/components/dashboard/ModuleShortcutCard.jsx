import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import Badge from '../common/Badge';

export default function ModuleShortcutCard({ title, description, path, badge, icon: Icon, accentClass }) {
  return (
    <Link
      to={path}
      className="group card-surface flex flex-col justify-between p-5 hover:-translate-y-0.5 hover:border-violet-300/80 hover:shadow-soft dark:hover:border-violet-700/70"
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${accentClass}`}>
            <Icon className="h-5 w-5" />
          </div>
          {badge && <Badge tone="violet">{badge}</Badge>}
        </div>
        <h3 className="mt-4 font-display text-base font-bold text-navy-900 dark:text-white">
          {title}
        </h3>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {description}
        </p>
      </div>
      <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-violet-600 transition group-hover:gap-2.5 dark:text-violet-400">
        Open module
        <ArrowRight className="h-3.5 w-3.5" />
      </div>
    </Link>
  );
}

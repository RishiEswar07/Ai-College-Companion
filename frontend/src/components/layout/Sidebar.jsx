import { NavLink, Link, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  MessageSquareText,
  BookOpenCheck,
  Briefcase,
  Scale,
  FolderOpen,
  History,
  UserCircle,
  ShieldCheck,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  LogOut,
} from 'lucide-react';
import Logo from '../common/Logo';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const baseNavGroups = [
  {
    label: 'Overview',
    items: [{ label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'AI Modules',
    items: [
      { label: 'College Assistant', to: '/assistant', icon: MessageSquareText },
      { label: 'Academic Assistant', to: '/academic', icon: BookOpenCheck },
      { label: 'Placement Assistant', to: '/placement', icon: Briefcase },
      { label: 'Regulation Analyzer', to: '/regulations', icon: Scale },
    ],
  },
  {
    label: 'Workspace',
    items: [
      { label: 'Documents', to: '/documents', icon: FolderOpen },
      { label: 'Chat History', to: '/history', icon: History },
      { label: 'Student Profile', to: '/profile', icon: UserCircle },
    ],
  },
];

export default function Sidebar({ collapsed, setCollapsed, mobileOpen, setMobileOpen }) {
  const { user, isAdmin, logout } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const navGroups = isAdmin
    ? [
        ...baseNavGroups,
        {
          label: 'Administration',
          items: [{ label: 'Admin Dashboard', to: '/admin', icon: ShieldCheck }],
        },
      ]
    : baseNavGroups;

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    toast.info('You have been signed out.', 'Signed out');
    navigate('/login', { replace: true });
  };

  const linkClass = ({ isActive }) =>
    `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150 ${
      isActive
        ? 'bg-violet-600 text-white shadow-sm shadow-violet-600/25'
        : 'text-slate-600 hover:bg-slate-100 hover:text-navy-900 dark:text-slate-300 dark:hover:bg-navy-800/80 dark:hover:text-white'
    } ${collapsed ? 'justify-center px-2.5' : ''}`;

  const content = (isMobile = false) => (
    <div className="flex h-full flex-col bg-white dark:bg-navy-900">
      {/* Header */}
      <div
        className={`flex h-16 shrink-0 items-center border-b border-slate-200/80 dark:border-navy-800 ${
          collapsed && !isMobile ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        <Link to="/" onClick={() => setMobileOpen(false)}>
          <Logo compact={collapsed && !isMobile} />
        </Link>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-navy-800"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          !collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-navy-900 dark:hover:bg-navy-800 dark:hover:text-white"
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {navGroups.map((group) => (
          <div key={group.label}>
            {(!collapsed || isMobile) && (
              <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {group.label}
              </p>
            )}
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    title={collapsed && !isMobile ? item.label : undefined}
                    className={linkClass}
                  >
                    <Icon className="h-[18px] w-[18px] shrink-0" />
                    {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="shrink-0 border-t border-slate-200/80 p-3 dark:border-navy-800">
        {collapsed && !isMobile ? (
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center justify-center rounded-xl p-2.5 text-rose-500 transition hover:bg-rose-50 dark:hover:bg-rose-950/50"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="flex w-full items-center justify-center rounded-xl p-2.5 text-slate-400 transition hover:bg-slate-100 hover:text-navy-900 dark:hover:bg-navy-800 dark:hover:text-white"
              aria-label="Expand sidebar"
              title="Expand sidebar"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 dark:border-navy-800 dark:bg-navy-950/60">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-semibold text-navy-900 dark:text-white">
                {user?.name || 'User'}
              </span>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  isAdmin
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                    : 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300'
                }`}
              >
                {user?.role || 'STUDENT'}
              </span>
            </div>
            <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
              {user?.email || ''}
            </p>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-600 transition hover:border-rose-200 hover:bg-rose-50 dark:border-navy-700 dark:bg-navy-900 dark:text-rose-400 dark:hover:border-rose-900 dark:hover:bg-rose-950/50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-slate-200/80 transition-all duration-200 dark:border-navy-800 lg:block ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{content(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-navy-950/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] border-r border-slate-200 shadow-2xl dark:border-navy-800">
            {content(true)}
          </aside>
        </div>
      )}
    </>
  );
}

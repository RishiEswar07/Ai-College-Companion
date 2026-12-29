import { useState } from 'react';
import Sidebar from '../components/layout/Sidebar';
import TopBar from '../components/layout/TopBar';
import { useLocalStorage } from '../hooks/useLocalStorage';

export default function DashboardLayout({ title, subtitle, children, fullBleed = false }) {
  const [collapsed, setCollapsed] = useLocalStorage('acc_sidebar_collapsed', false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-navy-950">
      <Sidebar
        collapsed={collapsed}
        setCollapsed={setCollapsed}
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          title={title}
          subtitle={subtitle}
          onMenuClick={() => setMobileOpen(true)}
        />
        <main className={fullBleed ? 'flex flex-1 flex-col' : 'flex-1 px-4 py-6 sm:px-6 lg:px-8'}>
          <div className={fullBleed ? 'flex flex-1 flex-col' : 'mx-auto w-full max-w-7xl'}>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

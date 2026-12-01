import React from 'react';
import { BookOpen, Briefcase, GraduationCap, Home, Settings } from 'lucide-react';
import { getT } from '../data/translations';
import { NavTab } from './HeaderNav';

interface MobileBottomNavProps {
  activeTab: NavTab;
  onNavigate: (tab: NavTab) => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ activeTab, onNavigate }) => {
  const t = getT('en');

  const items: { id: NavTab; label: string; Icon: React.FC<{ className?: string }> }[] = [
    { id: 'home', label: t.nav.home, Icon: Home },
    { id: 'courses', label: t.nav.courses, Icon: BookOpen },
    { id: 'jobs', label: t.nav.jobs, Icon: Briefcase },
    { id: 'my-learning', label: t.nav.myLearning, Icon: GraduationCap },
    { id: 'settings', label: t.nav.settings, Icon: Settings },
  ];

  return (
    <nav
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
      aria-label="Mobile navigation"
    >
      <div className="grid grid-cols-5 h-15">
        {items.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              className={`flex flex-col items-center justify-center min-h-[44px] px-1 transition-colors cursor-pointer ${
                active
                  ? 'text-blue-900 dark:text-teal-300 font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] leading-tight mt-0.5 truncate max-w-full">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

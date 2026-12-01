import React, { useState } from 'react';
import { Download, Moon, Search, Sun, X } from 'lucide-react';
import { useHub } from '../context/HubContext';
import { getT } from '../data/translations';
import { BrandLogo } from './BrandLogo';
import { usePWAInstall } from '../hooks/usePWAInstall';

export type NavTab = 'home' | 'courses' | 'jobs' | 'my-learning' | 'settings';

interface HeaderNavProps {
  activeTab: NavTab;
  onNavigate: (tab: NavTab) => void;
  onSearchSubmit: (query: string) => void;
}

export const HeaderNav: React.FC<HeaderNavProps> = ({
  activeTab,
  onNavigate,
  onSearchSubmit,
}) => {
  const { state, toggleTheme } = useHub();
  const t = getT('en');
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    onSearchSubmit(query.trim());
    setSearchOpen(false);
  };

  const navItems: { id: NavTab; label: string }[] = [
    { id: 'home', label: t.nav.home },
    { id: 'courses', label: t.nav.courses },
    { id: 'jobs', label: t.nav.jobs },
    { id: 'my-learning', label: t.nav.myLearning },
    { id: 'settings', label: t.nav.settings },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-2 sm:gap-4 md:gap-8">
        {/* Zone 1: Brand wordmark */}
        <div className={searchOpen ? 'hidden sm:block min-w-0' : 'min-w-0'}>
          <BrandLogo onClick={() => onNavigate('home')} />
        </div>

        {/* Zone 2: Desktop Navigation Links */}
        <nav className="hidden md:flex items-center gap-5" aria-label="Main navigation">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-blue-800 text-blue-900 dark:border-teal-400 dark:text-teal-300'
                    : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Search and Theme Toggle */}
        <div className={`flex items-center gap-1 sm:gap-2 shrink-0 ${searchOpen ? 'flex-1 sm:flex-initial justify-end' : ''}`}>
          {searchOpen ? (
            <form onSubmit={handleSubmit} className="flex items-center gap-1 flex-1 sm:flex-initial">
              <input
                type="search"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.header.searchPlaceholder}
                className="w-full sm:w-52 px-3 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label={t.header.openSearch}
              title={t.header.openSearch}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={state.theme === 'dark' ? t.header.themeLight : t.header.themeDark}
            title={state.theme === 'dark' ? t.header.themeLight : t.header.themeDark}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {state.theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>

          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={install}
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {t.header.installApp}
            </button>
          )}
        </div>
      </div>
    </header>
  );
};

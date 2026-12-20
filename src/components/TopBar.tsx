import { Menu, X } from 'lucide-react';
import { memo, useEffect, useState } from 'react';
import type { AppPage } from '../types/recipe';

interface TopBarProps {
  currentPage: AppPage;
  onNavigate: (page: AppPage) => void;
}

const NAV_LINKS: Array<{ page: AppPage; label: string }> = [
  { page: 'home', label: 'Home' },
  { page: 'record', label: 'Record' },
  { page: 'library', label: 'Library' },
  { page: 'settings', label: 'Settings' },
];

export const TopBar = memo(function TopBar({ currentPage, onNavigate }: TopBarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const handleSelect = (page: AppPage) => {
    setMobileOpen(false);
    onNavigate(page);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#FAF8F4]/95 backdrop-blur-xs border-b border-[#E6DFD5]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            handleSelect('home');
          }}
          className="font-display text-xl font-semibold tracking-tight text-[#231C18] whitespace-nowrap shrink-0"
        >
          ANDAAZ SE
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
          {NAV_LINKS.map((item) => {
            const active =
              currentPage === item.page ||
              (item.page === 'record' && (currentPage === 'transcript' || currentPage === 'result')) ||
              (item.page === 'library' && currentPage === 'detail');

            return (
              <a
                key={item.page}
                href={`#${item.page}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleSelect(item.page);
                }}
                aria-current={active ? 'page' : undefined}
                className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  active
                    ? 'text-[#231C18] border-[#B55233]'
                    : 'text-[#5C4D43] border-transparent hover:text-[#231C18] hover:border-[#D4C7B8]'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Single primary CTA + mobile drawer toggle */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleSelect('record')}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-sm font-medium bg-[#B55233] text-white rounded-lg hover:bg-[#9C4429] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Record a Recipe
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-primary-nav"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-[#E6DFD5] bg-white text-[#231C18] hover:bg-[#F3EFE8] cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          id="mobile-primary-nav"
          aria-label="Mobile navigation"
          className="md:hidden border-t border-[#E6DFD5] bg-white px-4 py-3 flex flex-col gap-1"
        >
          {NAV_LINKS.map((item) => {
            const active =
              currentPage === item.page ||
              (item.page === 'record' && (currentPage === 'transcript' || currentPage === 'result')) ||
              (item.page === 'library' && currentPage === 'detail');
            return (
              <button
                key={item.page}
                type="button"
                onClick={() => handleSelect(item.page)}
                aria-current={active ? 'page' : undefined}
                className={`w-full text-left px-3 py-3 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#F5EFE6] text-[#9C4429]'
                    : 'text-[#231C18] hover:bg-[#FAF8F4]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
});

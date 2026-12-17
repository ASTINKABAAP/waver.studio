import { useState } from 'react';
import { LogIn, LogOut, Menu, User, X } from 'lucide-react';
import type { AppView, CustomerProfile } from '../types.ts';

interface NavbarProps {
  currentView: AppView;
  onNavigate: (view: AppView, sectionId?: string) => void;
  customer: CustomerProfile | null;
  onLogout: () => Promise<void>;
}

export function Navbar({ currentView, onNavigate, customer, onLogout }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (view: AppView, sectionId?: string) => {
    setMobileOpen(false);
    onNavigate(view, sectionId);
  };

  const firstName = customer?.fullName?.trim().split(/\s+/)[0] || 'Account';

  return (
    <header className="sticky top-0 z-40 border-b border-[#252525]/10 bg-[#F4EFE6]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Zone 1: Brand mark + wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="inline-flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-[#252525] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FF684A] rounded"
        >
          <img
            src="/assets/weaver-logo-brand.png"
            alt="WEAVER logo"
            className="h-9 w-9 shrink-0 object-contain"
            referrerPolicy="no-referrer"
          />
          <span>WEAVER</span>
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="Main navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-[#252525]/75"
        >
          <button
            type="button"
            onClick={() => handleNav('home')}
            className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#252525] ${
              currentView === 'home' ? 'text-[#252525] underline decoration-[#FF684A] decoration-2 underline-offset-8' : ''
            }`}
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => handleNav('home', 'services')}
            className="whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#252525]"
          >
            Services
          </button>
          <button
            type="button"
            onClick={() => handleNav('home', 'how-it-works')}
            className="whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#252525]"
          >
            How It Works
          </button>
          <button
            type="button"
            onClick={() => handleNav('track')}
            className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#252525] ${
              currentView === 'track' ? 'text-[#252525] underline decoration-[#FF684A] decoration-2 underline-offset-8' : ''
            }`}
          >
            Track Order
          </button>
          {customer && (
            <button
              type="button"
              onClick={() => handleNav('account')}
              className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#252525] ${
                currentView === 'account' ? 'text-[#252525] underline decoration-[#FF684A] decoration-2 underline-offset-8' : ''
              }`}
            >
              My Orders
            </button>
          )}
        </nav>

        {/* Zone 3: Auth & Primary action */}
        <div className="flex items-center gap-2.5 shrink-0">
          {customer ? (
            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleNav('account')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#252525]/15 bg-white px-3.5 py-2 text-xs font-semibold text-[#252525] hover:bg-[#F4EFE6] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <User className="h-3.5 w-3.5 text-[#FF684A]" />
                <span>{firstName}</span>
              </button>
              <button
                type="button"
                aria-label="Sign out"
                onClick={() => void onLogout()}
                className="inline-flex items-center gap-1 rounded-xl border border-[#252525]/15 bg-white px-3 py-2 text-xs font-semibold text-[#252525]/75 hover:text-[#252525] hover:bg-[#F4EFE6] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('auth')}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[#252525]/20 bg-white px-4 py-2.5 text-sm font-semibold text-[#252525] hover:bg-[#F4EFE6] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="h-4 w-4 text-[#FF684A]" />
              <span>Login / Register</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleNav('order')}
            className="hidden sm:inline-flex items-center justify-center rounded-xl bg-[#FF684A] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-transform duration-150 hover:bg-[#e8573b] active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Start Your Order
          </button>

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex md:hidden h-10 w-10 items-center justify-center rounded-xl border border-[#252525]/15 bg-white text-[#252525] cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="border-t border-[#252525]/10 bg-[#F4EFE6] px-4 py-4 md:hidden">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => handleNav('home')}
              className="w-full rounded-lg px-3 py-2.5 text-left text-base font-medium text-[#252525] hover:bg-white cursor-pointer"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => handleNav('home', 'services')}
              className="w-full rounded-lg px-3 py-2.5 text-left text-base font-medium text-[#252525] hover:bg-white cursor-pointer"
            >
              Services
            </button>
            <button
              type="button"
              onClick={() => handleNav('home', 'how-it-works')}
              className="w-full rounded-lg px-3 py-2.5 text-left text-base font-medium text-[#252525] hover:bg-white cursor-pointer"
            >
              How It Works
            </button>
            <button
              type="button"
              onClick={() => handleNav('track')}
              className="w-full rounded-lg px-3 py-2.5 text-left text-base font-medium text-[#252525] hover:bg-white cursor-pointer"
            >
              Track Order
            </button>
            {customer ? (
              <>
                <button
                  type="button"
                  onClick={() => handleNav('account')}
                  className="w-full rounded-lg px-3 py-2.5 text-left text-base font-medium text-[#252525] hover:bg-white cursor-pointer"
                >
                  My Account &amp; Saved Orders ({firstName})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    void onLogout();
                  }}
                  className="w-full rounded-lg px-3 py-2.5 text-left text-base font-medium text-[#FF684A] hover:bg-white cursor-pointer"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => handleNav('auth')}
                className="w-full rounded-lg px-3 py-2.5 text-left text-base font-medium text-[#252525] hover:bg-white cursor-pointer"
              >
                Login / Register
              </button>
            )}
            <button
              type="button"
              onClick={() => handleNav('order')}
              className="mt-2 w-full rounded-xl bg-[#FF684A] px-4 py-3 text-center text-sm font-semibold text-white cursor-pointer"
            >
              Start Your Order
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}

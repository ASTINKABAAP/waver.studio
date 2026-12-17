import { ArrowUpRight } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard.tsx';

export default function AdminApp() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F4EFE6] text-[#252525]">
      <header className="sticky top-0 z-40 border-b border-[#252525]/10 bg-[#252525] text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <img
              src="/assets/weaver-logo-light.png"
              alt="WEAVER logo"
              className="h-8 w-8 shrink-0 object-contain"
              referrerPolicy="no-referrer"
            />
            <span className="font-display text-xl font-bold tracking-tight">WEAVER</span>
            <span className="text-xs font-medium text-[#FFD166]">Studio Admin Console</span>
          </div>

          <a
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
          >
            View Customer Storefront
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>
      </header>

      <div className="flex-1">
        <AdminDashboard onCatalogChanged={() => {}} />
      </div>

      <footer className="border-t border-[#252525]/10 bg-[#F4EFE6] px-4 py-5 text-center text-xs text-[#252525]/60">
        WEAVER Private Studio Console · weaverstudio4@gmail.com
      </footer>
    </div>
  );
}

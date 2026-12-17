import { MessageCircle } from 'lucide-react';
import type { AppView } from '../types.ts';
import { buildStudioEmailDraftUrl, STUDIO_EMAIL } from '../utils/contact.ts';

interface FooterProps {
  onNavigate: (view: AppView, sectionId?: string) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer id="contact" className="border-t border-[#252525]/10 bg-[#F4EFE6] text-[#252525]">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          <div className="md:col-span-5 space-y-3">
            <div className="flex items-center gap-3">
              <img
                src="/assets/weaver-logo-brand.png"
                alt="WEAVER logo"
                className="h-10 w-10 shrink-0 object-contain"
                referrerPolicy="no-referrer"
              />
              <div className="font-display text-2xl font-bold tracking-tight">WEAVER</div>
            </div>
            <p className="text-sm font-medium text-[#252525]/80">Ideas Made Tangible.</p>
            <p className="text-sm text-[#252525]/70">
              Custom 3D Printing | Product Design
            </p>
            <p className="text-sm text-[#252525]/70">Pune, Maharashtra, India.</p>
            <div className="pt-2 space-y-1 text-sm">
              <div>
                WhatsApp:{' '}
                <a
                  href="https://wa.me/919665082126"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#FF684A] hover:underline"
                >
                  +91 9665082126
                </a>
              </div>
              <div>
                Email:{' '}
                <a
                  href={buildStudioEmailDraftUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#252525] hover:text-[#FF684A] hover:underline"
                >
                  {STUDIO_EMAIL}
                </a>
              </div>
            </div>
          </div>

          <div className="md:col-span-7 grid grid-cols-2 gap-8 sm:grid-cols-3 text-sm">
            <div className="space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-[#252525]/60">
                Services
              </div>
              <ul className="space-y-2">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('home')}
                    className="hover:text-[#FF684A] cursor-pointer"
                  >
                    Home
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('order')}
                    className="hover:text-[#FF684A] cursor-pointer"
                  >
                    Custom Printing
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('order', 'photo')}
                    className="hover:text-[#FF684A] cursor-pointer"
                  >
                    Photo to 3D
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-[#252525]/60">
                Studio
              </div>
              <ul className="space-y-2">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('home', 'how-it-works')}
                    className="hover:text-[#FF684A] cursor-pointer"
                  >
                    How It Works
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('track')}
                    className="hover:text-[#FF684A] cursor-pointer"
                  >
                    Track Order
                  </button>
                </li>
                <li>
                  <a
                    href={buildStudioEmailDraftUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[#FF684A]"
                  >
                    Contact
                  </a>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-[#252525]/60">
                Legal
              </div>
              <ul className="space-y-2">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('privacy')}
                    className="hover:text-[#FF684A] cursor-pointer"
                  >
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('terms')}
                    className="hover:text-[#FF684A] cursor-pointer"
                  >
                    Terms and Conditions
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-12 border-t border-[#252525]/10 pt-6 text-xs text-[#252525]/60">
          © {new Date().getFullYear()} WEAVER · Pune, Maharashtra, India
        </div>
      </div>
    </footer>
  );
}

export function WhatsAppFloat() {
  return (
    <a
      href="https://wa.me/919665082126?text=Hi%20WEAVER%2C%20I%20would%20like%20to%20enquire%20about%20a%203D%20printing%20order."
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with WEAVER on WhatsApp"
      className="fixed bottom-4 right-4 z-50 inline-flex h-12 items-center gap-2 rounded-full bg-[#252525] px-4 text-xs font-semibold text-white shadow-lg transition-transform duration-150 hover:scale-105 hover:bg-[#FF684A]"
    >
      <MessageCircle className="h-4 w-4 text-[#8CC9B5]" />
      <span className="hidden sm:inline">WhatsApp WEAVER</span>
    </a>
  );
}

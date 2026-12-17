import type { AppView } from '../types.ts';
import { buildStudioEmailDraftUrl, STUDIO_EMAIL } from '../utils/contact.ts';

interface LegalPageProps {
  mode: 'privacy' | 'terms';
  onBack: (view: AppView) => void;
}

export function LegalPage({ mode, onBack }: LegalPageProps) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={() => onBack('home')}
        className="text-xs font-semibold text-[#FF684A] hover:underline cursor-pointer"
      >
        ← Back to WEAVER Home
      </button>

      <div className="mt-6 rounded-3xl border border-[#252525]/10 bg-white p-8 space-y-5 text-sm leading-relaxed text-[#252525]/80">
        <h1 className="font-display text-3xl font-bold text-[#252525]">
          {mode === 'privacy' ? 'Privacy Policy' : 'Terms and Conditions'}
        </h1>

        {mode === 'privacy' ? (
          <>
            <p>
              WEAVER (Pune, Maharashtra, India) collects customer contact information and uploaded
              3D files or reference photos solely to quote, manufacture, and deliver your custom
              3D printing or product design order.
            </p>
            <p>
              Uploaded customer files (STL, 3MF, OBJ, STEP, STP, PLY, and reference images) are
              stored in private, non-public order folders and are accessible only to authorized
              WEAVER studio administrators. Files are never shared or published publicly.
            </p>
            <p>
              For file deletion or privacy enquiries, email{' '}
              <a
                href={buildStudioEmailDraftUrl({
                  subject: 'Privacy & File Enquiry — WEAVER',
                  body: 'Hi WEAVER Studio,\n\nI have a privacy or file enquiry:\n',
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#FF684A] hover:underline"
              >
                {STUDIO_EMAIL}
              </a>{' '}
              or WhatsApp +91 9665082126.
            </p>
          </>
        ) : (
          <>
            <p>
              All custom 3D printing orders start at a minimum base order price of ₹100. Automatic
              price estimates are calculated from user-entered filament weight and material rate
              (₹6/gram for PLA and PLA+) and may be adjusted by WEAVER after slicer review for
              support material, print duration, finishing, or wastage.
            </p>
            <p>
              Photo-to-3D modelling orders require separate 3D design charges quoted individually
              after reviewing your reference images and dimensions.
            </p>
            <p>
              Online payments are processed securely through Razorpay (UPI, debit/credit cards, net
              banking). Orders begin production once quotation approval and payment confirmation are
              completed.
            </p>
          </>
        )}
      </div>
    </main>
  );
}

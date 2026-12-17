import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  FileBox,
  Mail,
  MessageCircle,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import type { TrackedOrderResponse } from '../types.ts';
import {
  formatINR,
  mapOrderStatusToTimelineIndex,
  TRACKING_TIMELINE_STEPS,
} from '../utils/pricing.ts';
import {
  buildStudioEmailDraftUrl,
  STUDIO_EMAIL,
  STUDIO_WHATSAPP_NUMBER,
} from '../utils/contact.ts';

interface TrackOrderPageProps {
  initialOrderCode?: string;
  initialVerification?: string;
  justPlaced?: boolean;
  initialData?: TrackedOrderResponse | null;
  initialWhatsappText?: string;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

export function TrackOrderPage({
  initialOrderCode = '',
  initialVerification = '',
  justPlaced = false,
  initialData = null,
  initialWhatsappText,
}: TrackOrderPageProps) {
  const [orderCode, setOrderCode] = useState(initialOrderCode);
  const [verification, setVerification] = useState(initialVerification);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<TrackedOrderResponse | null>(initialData);
  const [paymentMode, setPaymentMode] = useState<'full' | 'advance'>('full');
  const [paying, setPaying] = useState(false);
  const [payFeedback, setPayFeedback] = useState<string | null>(null);
  const [copiedOrderNo, setCopiedOrderNo] = useState(false);
  const [showLookupForm, setShowLookupForm] = useState(!justPlaced);

  const fetchTrackedOrder = useCallback(
    async (code: string, verify: string, silent = false) => {
      if (!silent) {
        setLoading(true);
        setError(null);
        setPayFeedback(null);
      }
      try {
        const res = await fetch('/api/orders/track', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderCode: code.trim(), verification: verify.trim() }),
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || 'Could not locate order.');
        }
        setData(json);
      } catch (err) {
        if (!silent) {
          setData(null);
          setError(err instanceof Error ? err.message : 'Unable to check order status.');
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    setShowLookupForm(!justPlaced);
  }, [justPlaced]);

  useEffect(() => {
    if (initialData) {
      setData(initialData);
    }
  }, [initialData]);

  useEffect(() => {
    if (initialOrderCode && initialVerification) {
      setOrderCode(initialOrderCode);
      setVerification(initialVerification);
      const hasMatchingInitial =
        initialData?.order.orderCode?.toUpperCase() === initialOrderCode.trim().toUpperCase();
      void fetchTrackedOrder(initialOrderCode, initialVerification, hasMatchingInitial);
    }
  }, [initialOrderCode, initialVerification, initialData, fetchTrackedOrder]);

  useEffect(() => {
    const activeCode = data?.order.orderCode;
    const activeStatus = data?.order.status;
    if (!activeCode || !verification.trim()) return;
    if (activeStatus === 'Completed' || activeStatus === 'Cancelled') return;

    const timer = window.setInterval(() => {
      void fetchTrackedOrder(activeCode, verification, true);
    }, 20000);
    const onFocus = () => void fetchTrackedOrder(activeCode, verification, true);
    window.addEventListener('focus', onFocus);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [data?.order.orderCode, data?.order.status, verification, fetchTrackedOrder]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!orderCode.trim() || !verification.trim()) {
      setError('Enter both your Order ID and verification Email or Phone.');
      return;
    }
    void fetchTrackedOrder(orderCode, verification);
  };

  const handleRazorpayCheckout = async () => {
    if (!data) return;
    setPaying(true);
    setPayFeedback(null);
    setError(null);

    try {
      const res = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderCode: data.order.orderCode,
          verification,
          paymentMode,
        }),
      });
      const rzpOrder = await res.json();
      if (!res.ok) {
        throw new Error(rzpOrder.error || 'Unable to start Razorpay checkout.');
      }

      if (!window.Razorpay) {
        throw new Error('Razorpay checkout script failed to load. Please refresh and try again.');
      }

      const rzp = new window.Razorpay({
        key: rzpOrder.keyId,
        amount: rzpOrder.amountPaise,
        currency: rzpOrder.currency,
        name: 'WEAVER',
        description: `Custom 3D Print Order ${data.order.orderCode}`,
        order_id: rzpOrder.razorpayOrderId,
        prefill: {
          name: rzpOrder.customerName,
          email: rzpOrder.customerEmail,
          contact: rzpOrder.customerPhone,
        },
        theme: { color: '#FF684A' },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          const verifyRes = await fetch('/api/payments/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              orderCode: data.order.orderCode,
              verification,
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            }),
          });
          const verifyJson = await verifyRes.json();
          if (verifyRes.ok) {
            setPayFeedback(
              `Payment verified (${verifyJson.paymentStatus}). Total paid: ${formatINR(
                verifyJson.paidAmount,
              )}.`,
            );
            await fetchTrackedOrder(data.order.orderCode, verification);
          } else {
            setError(verifyJson.error || 'Payment signature verification failed.');
          }
        },
      });
      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initiate payment.');
    } finally {
      setPaying(false);
    }
  };

  const ord = data?.order;
  const activeStepIdx = ord ? mapOrderStatusToTimelineIndex(ord.status) : 0;
  const totalPayable = ord ? (ord.finalPrice ?? ord.estimatedTotal) : null;
  const remainingDue =
    totalPayable !== null && ord ? Math.max(0, totalPayable - (ord.paidAmount || 0)) : null;

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      {justPlaced ? (
        <section className="mb-8 rounded-3xl border border-[#252525]/10 bg-white p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#8CC9B5]/35 text-[#252525]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-[#FF684A]">
                  Thank You For Your Order
                </p>
                <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#252525] sm:text-3xl">
                  {ord
                    ? `Thanks, ${ord.customerName}! We’ve received your order.`
                    : 'Thanks! We’ve received your WEAVER order.'}
                </h1>
                <p className="mt-2 max-w-2xl text-sm text-[#252525]/75">
                  {ord?.requiresManualQuote
                    ? 'Our Pune studio team is reviewing your files and will prepare your final quotation shortly. Track every stage below in real time.'
                    : 'Your custom 3D print request is logged with our Pune studio. You can follow every stage of your order progress below.'}
                </p>
              </div>
            </div>

            <div className="shrink-0 rounded-2xl border border-[#FF684A]/25 bg-[#F4EFE6] px-5 py-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#252525]/60">
                Your Order No.
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-3">
                <span className="whitespace-nowrap font-mono text-xl font-bold text-[#FF684A]">
                  {ord?.orderCode || initialOrderCode}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const codeToCopy = ord?.orderCode || initialOrderCode;
                    if (!codeToCopy) return;
                    void navigator.clipboard?.writeText(codeToCopy);
                    setCopiedOrderNo(true);
                    window.setTimeout(() => setCopiedOrderNo(false), 2000);
                  }}
                  aria-label="Copy Order Number"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#252525]/15 bg-white px-2.5 py-1 text-xs font-semibold text-[#252525] hover:bg-[#252525] hover:text-white cursor-pointer"
                >
                  {copiedOrderNo ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#252525]/10 pt-5">
            <div className="flex flex-wrap items-center gap-3">
              <a
                href={`https://wa.me/${STUDIO_WHATSAPP_NUMBER}?text=${encodeURIComponent(
                  initialWhatsappText ||
                    (ord
                      ? [
                          'WEAVER — NEW ORDER!',
                          `Order No: ${ord.orderCode}`,
                          `Customer: ${ord.customerName}`,
                          `Service: ${ord.serviceType === 'photo_to_3d' ? 'Photo to 3D Model' : 'Print My 3D File'}`,
                          `Material: ${ord.materialName} · ${ord.colourName} (${ord.quantity} pcs)`,
                          `Delivery: ${ord.deliveryMethod === 'pickup' ? 'Pune Studio Pickup' : `${ord.shippingCity}, ${ord.shippingPincode}`}`,
                          `Estimated Total: ${totalPayable !== null ? formatINR(totalPayable) : 'Quotation Pending'}`,
                          `Track Link: ${window.location.href}`,
                        ].join('\n')
                      : `Hi WEAVER! I just placed order ${initialOrderCode}.`),
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-90"
              >
                <MessageCircle className="h-4 w-4" />
                Send Order on WhatsApp
              </a>
              <a
                href={buildStudioEmailDraftUrl({
                  subject: `Order ${ord?.orderCode || initialOrderCode} — WEAVER`,
                  body: `Hi WEAVER Studio,\n\nI just placed order ${ord?.orderCode || initialOrderCode}.\n`,
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#252525]/20 px-4 py-2.5 text-xs font-semibold text-[#252525] hover:bg-[#F4EFE6]"
              >
                <Mail className="h-4 w-4" />
                Email WEAVER
              </a>
            </div>

            <button
              type="button"
              onClick={() => setShowLookupForm((prev) => !prev)}
              className="text-xs font-semibold text-[#252525]/65 underline hover:text-[#252525] cursor-pointer"
            >
              {showLookupForm ? 'Hide Order Lookup' : 'Track a Different Order'}
            </button>
          </div>
        </section>
      ) : (
        <div className="mb-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#FF684A]">
            Customer Order Tracking
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#252525] sm:text-4xl">
            Track your WEAVER order
          </h1>
          <p className="mt-2 text-sm text-[#252525]/75">
            Verify with your unique Order ID and the email address or phone number used at checkout.
          </p>
        </div>
      )}

      {showLookupForm && (
        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 gap-4 rounded-3xl border border-[#252525]/10 bg-white p-6 shadow-sm sm:grid-cols-12"
        >
          <div className="sm:col-span-5">
            <label htmlFor="track-code" className="block text-xs font-semibold text-[#252525]">
              Order ID
            </label>
            <input
              id="track-code"
              type="text"
              value={orderCode}
              onChange={(e) => setOrderCode(e.target.value)}
              placeholder="e.g. WVR-2612-AB12"
              className="mt-1.5 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-4 py-2.5 font-mono text-sm uppercase focus:border-[#FF684A] focus:bg-white focus:outline-none"
            />
          </div>
          <div className="sm:col-span-5">
            <label htmlFor="track-verify" className="block text-xs font-semibold text-[#252525]">
              Email Address or Phone Number
            </label>
            <input
              id="track-verify"
              type="text"
              value={verification}
              onChange={(e) => setVerification(e.target.value)}
              placeholder="you@example.com or 9876543210"
              className="mt-1.5 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-4 py-2.5 text-sm focus:border-[#FF684A] focus:bg-white focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#FF684A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#e8573b] disabled:opacity-50 cursor-pointer"
            >
              <Search className="h-4 w-4" />
              {loading ? 'Checking...' : 'Track'}
            </button>
          </div>
        </form>
      )}

      {loading && !ord && (
        <div className="mt-6 flex items-center justify-center gap-3 rounded-3xl border border-[#252525]/10 bg-white p-10 text-sm text-[#252525]/70">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#FF684A] border-t-transparent" />
          Loading your live order progress...
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-3 rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {payFeedback && (
        <div className="mt-6 flex items-start gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          <span>{payFeedback}</span>
        </div>
      )}

      {ord && data && (
        <div className={justPlaced ? 'space-y-6' : 'mt-8 space-y-6'}>
          {/* Status Header + Progress Timeline */}
          <section className="rounded-3xl border border-[#252525]/10 bg-white p-6 sm:p-8 shadow-sm">
            <div className="flex flex-col gap-3 border-b border-[#252525]/10 pb-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2 text-xs text-[#252525]/65">
                  <span className="font-mono font-semibold text-[#FF684A]">{ord.orderCode}</span>
                  <span aria-hidden="true">·</span>
                  <span>{ord.customerName}</span>
                </div>
                <h2 className="mt-1 font-display text-2xl font-bold text-[#252525]">
                  Order Progress: {ord.status}
                </h2>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-left sm:text-right">
                  <div className="text-xs text-[#252525]/60">Payment Status</div>
                  <div className="mt-0.5 font-semibold text-[#252525]">{ord.paymentStatus}</div>
                </div>
                <button
                  type="button"
                  onClick={() => void fetchTrackedOrder(ord.orderCode, verification, false)}
                  aria-label="Refresh Order Progress"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#252525]/15 px-3 py-2 text-xs font-semibold text-[#252525] hover:bg-[#F4EFE6] cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh
                </button>
              </div>
            </div>

            {ord.status === 'Cancelled' ? (
              <div className="mt-6 rounded-2xl bg-red-50 p-4 text-sm text-red-800">
                This order has been cancelled. Contact WEAVER on WhatsApp (+91 9665082126) if
                you need assistance.
              </div>
            ) : (
              <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
                {TRACKING_TIMELINE_STEPS.map((label, idx) => {
                  const completed = idx <= activeStepIdx;
                  const current = idx === activeStepIdx;
                  return (
                    <div
                      key={label}
                      className={`flex flex-col items-start rounded-2xl border p-3 transition-colors ${
                        current
                          ? 'border-[#FF684A] bg-[#FF684A]/10'
                          : completed
                            ? 'border-[#8CC9B5] bg-[#8CC9B5]/20'
                            : 'border-[#252525]/10 bg-[#F4EFE6]/35 opacity-60'
                      }`}
                    >
                      <div
                        className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                          current
                            ? 'bg-[#FF684A] text-white'
                            : completed
                              ? 'bg-[#252525] text-white'
                              : 'bg-white text-[#252525]/60 border border-[#252525]/15'
                        }`}
                      >
                        {completed ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                      </div>
                      <span className="mt-2.5 text-xs font-semibold text-[#252525] leading-snug">
                        {label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Details & Payment */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 rounded-3xl border border-[#252525]/10 bg-white p-6 shadow-sm space-y-5">
              <h3 className="font-display text-lg font-bold text-[#252525]">
                Order Specifications
              </h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-xs text-[#252525]/60">Service</span>
                  <p className="font-medium text-[#252525]">
                    {ord.serviceType === 'photo_to_3d' ? 'Photo to 3D Model' : 'Print My 3D File'}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-[#252525]/60">Material &amp; Colour</span>
                  <p className="flex items-center gap-2 font-medium text-[#252525]">
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-black/20"
                      style={{ background: ord.colourHex }}
                    />
                    {ord.materialName} · {ord.colourName}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-[#252525]/60">Quantity &amp; Finish</span>
                  <p className="font-medium text-[#252525]">
                    {ord.quantity} pcs · {ord.preferredFinish}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-[#252525]/60">Delivery Method</span>
                  <p className="font-medium text-[#252525]">
                    {ord.deliveryMethod === 'pickup'
                      ? 'Pune Studio Pickup'
                      : `Shipping (${ord.shippingCity}, ${ord.shippingPincode})`}
                  </p>
                </div>
              </div>

              <div className="border-t border-[#252525]/10 pt-4">
                <span className="text-xs font-semibold text-[#252525]/65">Attached Files</span>
                <ul className="mt-2 space-y-1.5">
                  {data.files.map((f) => (
                    <li key={f.id} className="flex items-center gap-2 text-xs text-[#252525]">
                      <FileBox className="h-4 w-4 text-[#FF684A]" />
                      <span>{f.originalName}</span>
                      <span className="font-mono text-[#252525]/55">
                        ({(f.sizeBytes / 1024).toFixed(1)} KB)
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {data.history.length > 0 && (
                <div className="border-t border-[#252525]/10 pt-4">
                  <span className="text-xs font-semibold text-[#252525]/65">Activity Log</span>
                  <ul className="mt-2 space-y-2">
                    {data.history.map((h, idx) => (
                      <li key={idx} className="text-xs text-[#252525]/80">
                        <span className="font-semibold text-[#252525]">{h.status}</span>
                        {h.note ? ` — ${h.note}` : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 rounded-3xl border border-[#252525]/10 bg-[#252525] p-6 text-white shadow-sm space-y-4">
              <h3 className="font-display text-lg font-bold">Quotation &amp; Payment</h3>

              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-white/70">Base Price</span>
                  <span className="font-mono tabular-nums">{formatINR(ord.basePrice)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/70">Printing Charge</span>
                  <span className="font-mono tabular-nums">
                    {ord.printingPrice !== null ? formatINR(ord.printingPrice) : 'Under Review'}
                  </span>
                </div>
                {ord.designCharge > 0 && (
                  <div className="flex justify-between">
                    <span className="text-white/70">Photo-to-3D Design Charge</span>
                    <span className="font-mono tabular-nums">{formatINR(ord.designCharge)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-white/70">Shipping</span>
                  <span className="font-mono tabular-nums">{formatINR(ord.shippingCharge)}</span>
                </div>
                <div className="flex justify-between border-t border-white/15 pt-3 text-base font-bold">
                  <span>{ord.finalPrice !== null ? 'Final Quotation' : 'Estimated Total'}</span>
                  <span className="font-mono tabular-nums text-[#FFD166]">
                    {totalPayable !== null ? formatINR(totalPayable) : 'Quotation Pending'}
                  </span>
                </div>
                {ord.paidAmount > 0 && (
                  <div className="flex justify-between text-xs text-[#8CC9B5]">
                    <span>Paid So Far</span>
                    <span className="font-mono tabular-nums">{formatINR(ord.paidAmount)}</span>
                  </div>
                )}
              </div>

              {remainingDue !== null &&
                remainingDue > 0 &&
                ord.paymentStatus !== 'Payment Successful' && (
                  <div className="space-y-3 border-t border-white/15 pt-4">
                    {data.advancePaymentEnabled && ord.paidAmount === 0 && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setPaymentMode('full')}
                          className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer ${
                            paymentMode === 'full'
                              ? 'bg-[#FF684A] text-white'
                              : 'bg-white/10 text-white/80'
                          }`}
                        >
                          Full ({formatINR(remainingDue)})
                        </button>
                        <button
                          type="button"
                          onClick={() => setPaymentMode('advance')}
                          className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer ${
                            paymentMode === 'advance'
                              ? 'bg-[#FF684A] text-white'
                              : 'bg-white/10 text-white/80'
                          }`}
                        >
                          {data.advancePaymentPercent}% Advance
                        </button>
                      </div>
                    )}

                    {data.razorpayConfigured ? (
                      <button
                        type="button"
                        disabled={paying}
                        onClick={handleRazorpayCheckout}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#FF684A] px-5 py-3 text-sm font-semibold text-white hover:bg-[#e8573b] disabled:opacity-50 cursor-pointer"
                      >
                        <CreditCard className="h-4 w-4" />
                        {paying ? 'Opening Razorpay...' : 'Pay Securely via Razorpay (UPI / Cards)'}
                      </button>
                    ) : (
                      <div className="rounded-xl bg-white/10 p-3 text-xs text-white/80">
                        Contact WEAVER on WhatsApp (+91 9665082126) or{' '}
                        <a
                          href={buildStudioEmailDraftUrl({
                            subject: `Payment & Order ${ord.orderCode} — WEAVER`,
                            body: `Hi WEAVER Studio,\n\nI would like to complete payment for order ${ord.orderCode}.\n`,
                          })}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-[#FFD166] underline"
                        >
                          {STUDIO_EMAIL}
                        </a>{' '}
                        for instant UPI payment confirmation.
                      </div>
                    )}
                  </div>
                )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

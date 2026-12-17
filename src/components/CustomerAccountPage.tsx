import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileBox,
  LogOut,
  Package,
  Save,
  User,
} from 'lucide-react';
import type {
  CustomerAuthResponse,
  CustomerOrderSummary,
  CustomerProfile,
} from '../types.ts';
import { formatINR } from '../utils/pricing.ts';
import { CustomerAuthGate } from './CustomerAuthGate.tsx';

interface CustomerAccountPageProps {
  customer: CustomerProfile | null;
  customerToken: string | null;
  onAuthenticated: (auth: CustomerAuthResponse) => void;
  onProfileUpdated: (profile: CustomerProfile) => void;
  onLogout: () => Promise<void>;
  onStartOrder: () => void;
  onOpenOrderProgress: (orderCode: string, trackingToken: string) => void;
}

export function CustomerAccountPage({
  customer,
  customerToken,
  onAuthenticated,
  onProfileUpdated,
  onLogout,
  onStartOrder,
  onOpenOrderProgress,
}: CustomerAccountPageProps) {
  const [ordersList, setOrdersList] = useState<CustomerOrderSummary[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);

  // Editable profile fields
  const [fullName, setFullName] = useState(customer?.fullName || '');
  const [phone, setPhone] = useState(customer?.phone || '');
  const [city, setCity] = useState(customer?.city || 'Pune');
  const [pincode, setPincode] = useState(customer?.pincode || '');
  const [preferredDeliveryMethod, setPreferredDeliveryMethod] = useState<'pickup' | 'shipping'>(
    customer?.preferredDeliveryMethod || 'pickup',
  );
  const [shippingAddress, setShippingAddress] = useState(customer?.shippingAddress || '');
  const [shippingCity, setShippingCity] = useState(customer?.shippingCity || 'Pune');
  const [shippingState, setShippingState] = useState(customer?.shippingState || 'Maharashtra');
  const [shippingPincode, setShippingPincode] = useState(customer?.shippingPincode || '');
  const [shippingLandmark, setShippingLandmark] = useState(customer?.shippingLandmark || '');

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    if (!customer) return;
    setFullName(customer.fullName || '');
    setPhone(customer.phone || '');
    setCity(customer.city || 'Pune');
    setPincode(customer.pincode || '');
    setPreferredDeliveryMethod(customer.preferredDeliveryMethod || 'pickup');
    setShippingAddress(customer.shippingAddress || '');
    setShippingCity(customer.shippingCity || customer.city || 'Pune');
    setShippingState(customer.shippingState || 'Maharashtra');
    setShippingPincode(customer.shippingPincode || customer.pincode || '');
    setShippingLandmark(customer.shippingLandmark || '');
  }, [customer]);

  const loadOrders = useCallback(async () => {
    if (!customer) return;
    setLoadingOrders(true);
    setOrdersError(null);
    try {
      const headers: Record<string, string> = {};
      if (customerToken) {
        headers['Authorization'] = `Bearer ${customerToken}`;
      }
      const res = await fetch('/api/customer/orders', {
        headers,
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Could not load your saved orders.');
      }
      setOrdersList(json.orders || []);
    } catch (err) {
      setOrdersError(err instanceof Error ? err.message : 'Unable to load saved orders.');
    } finally {
      setLoadingOrders(false);
    }
  }, [customer, customerToken]);

  useEffect(() => {
    if (customer) {
      void loadOrders();
    } else {
      setOrdersList([]);
    }
  }, [customer, loadOrders]);

  if (!customer) {
    return (
      <CustomerAuthGate
        mode="standalone"
        onAuthenticated={onAuthenticated}
      />
    );
  }

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileSavedMsg(null);
    setProfileError(null);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (customerToken) {
        headers['Authorization'] = `Bearer ${customerToken}`;
      }
      const res = await fetch('/api/customer/profile', {
        method: 'PUT',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          city: city.trim() || 'Pune',
          pincode: pincode.trim(),
          preferredDeliveryMethod,
          shippingAddress: shippingAddress.trim(),
          shippingCity: shippingCity.trim() || city.trim() || 'Pune',
          shippingState: shippingState.trim() || 'Maharashtra',
          shippingPincode: shippingPincode.trim(),
          shippingLandmark: shippingLandmark.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Could not update saved details.');
      }
      onProfileUpdated(json.customer as CustomerProfile);
      setProfileSavedMsg('Your details are saved and will auto-fill on your next order.');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to save details.');
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Header banner */}
      <div className="mb-8 flex flex-col gap-4 rounded-3xl border border-[#252525]/10 bg-white p-6 sm:flex-row sm:items-center sm:justify-between shadow-sm">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#FF684A]">
            My WEAVER Account
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#252525] sm:text-3xl">
            Welcome back, {customer.fullName}
          </h1>
          <p className="mt-1 text-sm text-[#252525]/70">
            Signed in as <span className="font-mono font-medium text-[#252525]">{customer.email}</span> · All your orders and details are saved automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onStartOrder}
            className="inline-flex items-center gap-2 rounded-xl bg-[#FF684A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#e8573b] cursor-pointer"
          >
            <span>Start New Order</span>
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => void onLogout()}
            className="inline-flex items-center gap-2 rounded-xl border border-[#252525]/20 bg-white px-4 py-2.5 text-sm font-semibold text-[#252525] hover:bg-[#F4EFE6] cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        {/* Saved Orders History */}
        <section className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold text-[#252525]">
              <Package className="h-5 w-5 text-[#FF684A]" />
              <span>Your Saved Orders ({ordersList.length})</span>
            </h2>
          </div>

          {loadingOrders ? (
            <div className="rounded-3xl border border-[#252525]/10 bg-white p-8 text-center text-sm text-[#252525]/70">
              Loading your saved orders...
            </div>
          ) : ordersError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{ordersError}</span>
            </div>
          ) : ordersList.length === 0 ? (
            <div className="rounded-3xl border border-[#252525]/10 bg-white p-8 text-center shadow-sm">
              <p className="font-display text-lg font-bold text-[#252525]">No orders placed yet</p>
              <p className="mt-1.5 text-sm text-[#252525]/70">
                Your saved contact and delivery details are ready. Place your first custom 3D print or Photo-to-3D order whenever you’re ready.
              </p>
              <button
                type="button"
                onClick={onStartOrder}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#FF684A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#e8573b] cursor-pointer"
              >
                Start Your First Order
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {ordersList.map((o) => {
                const displayTotal = o.finalPrice ?? o.estimatedTotal;
                return (
                  <article
                    key={o.orderCode}
                    className="rounded-3xl border border-[#252525]/10 bg-white p-5 sm:p-6 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="font-mono text-base font-bold text-[#FF684A]">
                          {o.orderCode}
                        </div>
                        <div className="mt-0.5 text-sm font-semibold text-[#252525]">
                          {o.serviceType === 'photo_to_3d' ? 'Photo to 3D Model' : 'Print My 3D File'} ·{' '}
                          {o.materialName} ({o.colourName}) × {o.quantity}
                        </div>
                        <div className="mt-1 text-xs text-[#252525]/60">
                          Placed {new Date(o.createdAt).toLocaleString('en-IN')} ·{' '}
                          {o.deliveryMethod === 'pickup' ? 'Pune Studio Pickup' : 'Shipping'}
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-xs font-semibold uppercase tracking-wider text-[#252525]/60">
                          {o.status}
                        </div>
                        <div className="mt-1 font-mono text-base font-bold tabular-nums text-[#252525]">
                          {displayTotal !== null ? formatINR(displayTotal) : 'Quotation Pending'}
                        </div>
                        <div className="text-xs text-[#252525]/65">{o.paymentStatus}</div>
                      </div>
                    </div>

                    {o.files.length > 0 && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[#252525]/70">
                        <FileBox className="h-3.5 w-3.5 shrink-0 text-[#252525]/60" />
                        <span>{o.files.map((f) => f.originalName).join(', ')}</span>
                      </div>
                    )}

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#252525]/10 pt-4">
                      <span className="font-mono text-xs text-[#252525]/60">
                        Saved under your account
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenOrderProgress(o.orderCode, o.trackingToken)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#252525] px-4 py-2 text-xs font-semibold text-white hover:bg-[#111111] cursor-pointer"
                      >
                        <span>View Live Progress &amp; Pay</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Saved Profile & Address Form */}
        <section className="lg:col-span-5 rounded-3xl border border-[#252525]/10 bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 font-display text-xl font-bold text-[#252525]">
            <User className="h-5 w-5 text-[#FF684A]" />
            <span>Saved Details &amp; Address</span>
          </h2>
          <p className="mt-1 text-xs text-[#252525]/65">
            These details automatically pre-fill every new order when you log in.
          </p>

          {profileSavedMsg && (
            <div
              role="status"
              className="mt-4 flex items-start gap-2 rounded-2xl border border-[#8CC9B5] bg-[#8CC9B5]/20 px-3.5 py-2.5 text-xs font-medium text-[#252525]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#252525]" />
              <span>{profileSavedMsg}</span>
            </div>
          )}

          {profileError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-2xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{profileError}</span>
            </div>
          )}

          <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
            <div>
              <label htmlFor="prof-name" className="block text-xs font-semibold text-[#252525]">
                Full Name <span className="text-[#FF684A]">*</span>
              </label>
              <input
                id="prof-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-3.5 py-2.5 text-sm text-[#252525] focus:border-[#FF684A] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="prof-phone" className="block text-xs font-semibold text-[#252525]">
                Phone / WhatsApp <span className="text-[#FF684A]">*</span>
              </label>
              <input
                id="prof-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-3.5 py-2.5 text-sm text-[#252525] focus:border-[#FF684A] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="prof-city" className="block text-xs font-semibold text-[#252525]">
                  City
                </label>
                <input
                  id="prof-city"
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-3.5 py-2.5 text-sm text-[#252525] focus:border-[#FF684A] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="prof-pin" className="block text-xs font-semibold text-[#252525]">
                  PIN Code
                </label>
                <input
                  id="prof-pin"
                  type="text"
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-3.5 py-2.5 font-mono text-sm text-[#252525] focus:border-[#FF684A] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-[#252525]">
                Preferred Delivery Method
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPreferredDeliveryMethod('pickup')}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
                    preferredDeliveryMethod === 'pickup'
                      ? 'border-[#FF684A] bg-[#FF684A]/10 text-[#252525]'
                      : 'border-[#252525]/15 text-[#252525]/70'
                  }`}
                >
                  Pune Pickup
                </button>
                <button
                  type="button"
                  onClick={() => setPreferredDeliveryMethod('shipping')}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
                    preferredDeliveryMethod === 'shipping'
                      ? 'border-[#FF684A] bg-[#FF684A]/10 text-[#252525]'
                      : 'border-[#252525]/15 text-[#252525]/70'
                  }`}
                >
                  Home Shipping
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="prof-ship-addr" className="block text-xs font-semibold text-[#252525]">
                Saved Shipping Address
              </label>
              <textarea
                id="prof-ship-addr"
                rows={2}
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                placeholder="Flat / House No., Building, Street, Area"
                className="mt-1 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-3.5 py-2 text-sm text-[#252525] focus:border-[#FF684A] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="prof-ship-city" className="block text-xs font-semibold text-[#252525]">
                  Shipping City
                </label>
                <input
                  id="prof-ship-city"
                  type="text"
                  value={shippingCity}
                  onChange={(e) => setShippingCity(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-3.5 py-2 text-sm text-[#252525] focus:border-[#FF684A] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="prof-ship-state" className="block text-xs font-semibold text-[#252525]">
                  Shipping State
                </label>
                <input
                  id="prof-ship-state"
                  type="text"
                  value={shippingState}
                  onChange={(e) => setShippingState(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-3.5 py-2 text-sm text-[#252525] focus:border-[#FF684A] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="prof-ship-pin" className="block text-xs font-semibold text-[#252525]">
                  Shipping PIN Code
                </label>
                <input
                  id="prof-ship-pin"
                  type="text"
                  maxLength={6}
                  value={shippingPincode}
                  onChange={(e) => setShippingPincode(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-3.5 py-2 font-mono text-sm text-[#252525] focus:border-[#FF684A] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="prof-ship-lm" className="block text-xs font-semibold text-[#252525]">
                  Landmark
                </label>
                <input
                  id="prof-ship-lm"
                  type="text"
                  value={shippingLandmark}
                  onChange={(e) => setShippingLandmark(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-3.5 py-2 text-sm text-[#252525] focus:border-[#FF684A] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#252525] px-5 py-3 text-sm font-semibold text-white hover:bg-[#111111] disabled:opacity-60 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              <span>{savingProfile ? 'Saving Details...' : 'Save Account Details'}</span>
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}

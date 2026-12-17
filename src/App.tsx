import { useCallback, useEffect, useState } from 'react';
import type {
  AppView,
  CatalogData,
  CreatedOrderResponse,
  CustomerAuthResponse,
  CustomerProfile,
  ProductItem,
  TrackedOrderResponse,
} from './types.ts';
import { Navbar } from './components/Navbar.tsx';
import { HomePage } from './components/HomePage.tsx';
import { OrderWizard } from './components/OrderWizard.tsx';
import { TrackOrderPage } from './components/TrackOrderPage.tsx';
import { CustomerAuthGate } from './components/CustomerAuthGate.tsx';
import { CustomerAccountPage } from './components/CustomerAccountPage.tsx';
import { Footer, WhatsAppFloat } from './components/Footer.tsx';
import { LegalPage } from './components/LegalPage.tsx';
import { buildTrackOrderUrl } from './utils/contact.ts';

export default function App() {
  const [view, setView] = useState<AppView>('home');
  const [catalog, setCatalog] = useState<CatalogData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [customer, setCustomer] = useState<CustomerProfile | null>(null);
  const [customerToken, setCustomerToken] = useState<string | null>(null);
  const [authChecking, setAuthChecking] = useState(true);

  const [orderPreset, setOrderPreset] = useState<{
    serviceType?: 'print_file' | 'photo_to_3d';
    product?: ProductItem;
  }>();
  const [trackPrefill, setTrackPrefill] = useState<{
    orderCode: string;
    verification: string;
    justPlaced?: boolean;
    initialData?: TrackedOrderResponse | null;
    whatsappOrderText?: string;
  }>({
    orderCode: '',
    verification: '',
    justPlaced: false,
    initialData: null,
    whatsappOrderText: undefined,
  });

  const loadCatalog = useCallback(async () => {
    try {
      setLoadError(null);
      const res = await fetch('/api/catalog');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load WEAVER catalog.');
      setCatalog(json);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to connect to WEAVER server.');
    } finally {
      setLoading(false);
    }
  }, []);

  const restoreCustomerSession = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', { credentials: 'include' });
      if (res.ok) {
        const json = await res.json();
        if (json.authenticated && json.customer) {
          setCustomer(json.customer as CustomerProfile);
        } else {
          setCustomer(null);
        }
      }
    } catch {
      // keep signed out if check fails
    } finally {
      setAuthChecking(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
    void restoreCustomerSession();

    const params = new URLSearchParams(window.location.search);
    const v = params.get('view') as AppView | null;
    const ord = params.get('order') || '';
    const tok = params.get('token') || '';
    const thanks = params.get('thanks') === '1';
    if (v && ['home', 'order', 'track', 'account', 'auth', 'privacy', 'terms'].includes(v)) {
      setView(v);
    }
    if (ord && tok) {
      setTrackPrefill({ orderCode: ord, verification: tok, justPlaced: thanks });
      setView('track');
    }
  }, [loadCatalog, restoreCustomerSession]);

  const navigate = (nextView: AppView, sectionId?: string) => {
    if (nextView === 'order' && sectionId === 'photo') {
      setOrderPreset({ serviceType: 'photo_to_3d' });
    } else if (nextView === 'order') {
      setOrderPreset(undefined);
    }

    if (nextView === 'track') {
      setTrackPrefill({ orderCode: '', verification: '', justPlaced: false });
    }
    if (window.location.search) {
      window.history.replaceState({}, '', '/');
    }

    setView(nextView);
    if (sectionId && nextView === 'home') {
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleStartOrder = (preset?: {
    serviceType?: 'print_file' | 'photo_to_3d';
    product?: ProductItem;
  }) => {
    if (window.location.search) {
      window.history.replaceState({}, '', '/');
    }
    setOrderPreset(preset);
    setView('order');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCustomerAuthenticated = (auth: CustomerAuthResponse, targetView?: AppView) => {
    setCustomer(auth.customer);
    setCustomerToken(auth.token);
    if (targetView) {
      setView(targetView);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'include',
      });
    } catch {
      // ignore network error on logout
    }
    setCustomer(null);
    setCustomerToken(null);
    if (view === 'order' || view === 'account') {
      setView('home');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOrderCreated = (created: CreatedOrderResponse) => {
    const { orderCode, trackingToken } = created.order;
    setTrackPrefill({
      orderCode,
      verification: trackingToken,
      justPlaced: true,
      initialData: created.trackedOrder ?? null,
      whatsappOrderText: created.whatsappOrderText,
    });
    window.history.replaceState(
      {},
      '',
      buildTrackOrderUrl({ orderCode, token: trackingToken, thanks: true }),
    );
    setView('track');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTrackOrder = (orderCode: string, verification: string) => {
    setTrackPrefill({
      orderCode,
      verification,
      justPlaced: false,
      initialData: null,
      whatsappOrderText: undefined,
    });
    setView('track');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4EFE6] text-[#252525]">
      <Navbar
        currentView={view}
        onNavigate={navigate}
        customer={customer}
        onLogout={handleLogout}
      />

      <div className="flex-1">
        {loading || (authChecking && (view === 'order' || view === 'account' || view === 'auth')) ? (
          <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-4">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#FF684A] border-t-transparent" />
            <p className="font-display text-sm font-semibold text-[#252525]/75">
              Loading WEAVER Studio...
            </p>
          </div>
        ) : loadError || !catalog ? (
          <div className="mx-auto max-w-lg px-4 py-20 text-center">
            <div className="rounded-3xl border border-red-200 bg-white p-8">
              <h1 className="font-display text-xl font-bold text-[#252525]">
                Studio Connection Interrupted
              </h1>
              <p className="mt-2 text-sm text-[#252525]/70">{loadError}</p>
              <button
                type="button"
                onClick={() => void loadCatalog()}
                className="mt-5 rounded-xl bg-[#FF684A] px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
              >
                Retry
              </button>
            </div>
          </div>
        ) : view === 'home' ? (
          <HomePage
            colours={catalog.colours}
            products={catalog.products}
            onStartOrder={handleStartOrder}
            onTrackOrder={() => navigate('track')}
          />
        ) : view === 'auth' ? (
          customer ? (
            <CustomerAccountPage
              customer={customer}
              customerToken={customerToken}
              onAuthenticated={(auth) => handleCustomerAuthenticated(auth, 'account')}
              onProfileUpdated={setCustomer}
              onLogout={handleLogout}
              onStartOrder={() => handleStartOrder()}
              onOpenOrderProgress={handleTrackOrder}
            />
          ) : (
            <CustomerAuthGate
              mode="standalone"
              onAuthenticated={(auth) => handleCustomerAuthenticated(auth, 'account')}
              onCancel={() => navigate('home')}
            />
          )
        ) : view === 'account' ? (
          <CustomerAccountPage
            customer={customer}
            customerToken={customerToken}
            onAuthenticated={(auth) => handleCustomerAuthenticated(auth, 'account')}
            onProfileUpdated={setCustomer}
            onLogout={handleLogout}
            onStartOrder={() => handleStartOrder()}
            onOpenOrderProgress={handleTrackOrder}
          />
        ) : view === 'order' ? (
          <OrderWizard
            catalog={catalog}
            customer={customer}
            customerToken={customerToken}
            onAuthenticated={(auth) => handleCustomerAuthenticated(auth)}
            onProfileUpdated={setCustomer}
            onCancelAuth={() => navigate('home')}
            initialPreset={orderPreset}
            onOrderCreated={handleOrderCreated}
            onTrackOrder={handleTrackOrder}
          />
        ) : view === 'track' ? (
          <TrackOrderPage
            initialOrderCode={trackPrefill.orderCode}
            initialVerification={trackPrefill.verification}
            justPlaced={trackPrefill.justPlaced}
            initialData={trackPrefill.initialData}
            initialWhatsappText={trackPrefill.whatsappOrderText}
          />
        ) : (
          <LegalPage mode={view === 'privacy' ? 'privacy' : 'terms'} onBack={navigate} />
        )}
      </div>

      <Footer onNavigate={navigate} />
      <WhatsAppFloat />
    </div>
  );
}

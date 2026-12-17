import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderArchive,
  KeyRound,
  LogOut,
  Mail,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Trash2,
} from 'lucide-react';
import {
  auth,
  authFetch,
  getInMemoryAdminSession,
  logOut,
  setInMemoryAdminSession,
  signInWithGoogle,
} from '../lib/firebase.ts';
import type {
  AdminOrder,
  AppSettings,
  FilamentColourItem,
  IntegrationConfigStatus,
  MaterialItem,
  PincodeRateItem,
  ProductItem,
} from '../types.ts';
import {
  buildCustomerEmailDraftUrl,
  buildCustomerWhatsAppUrl,
  getVisibleOrderNotifications,
} from '../utils/contact.ts';
import { formatINR, ORDER_STATUSES } from '../utils/pricing.ts';

interface AdminOverview {
  totalOrders: number;
  newOrders: number;
  pendingQuotations: number;
  inProduction: number;
  completedOrders: number;
  totalCollectedPayments: number;
}

export function AdminDashboard({ onCatalogChanged }: { onCatalogChanged: () => void }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [adminEmail, setAdminEmail] = useState<string>('');
  const [authError, setAuthError] = useState<string | null>(null);

  // Password authentication state
  const [authStatusLoaded, setAuthStatusLoaded] = useState(false);
  const [passwordConfigured, setPasswordConfigured] = useState(true);
  const [envOverrideActive, setEnvOverrideActive] = useState(false);
  const [loginEmail, setLoginEmail] = useState('weaverstudio4@gmail.com');
  const [loginPassword, setLoginPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [hasPasswordSession, setHasPasswordSession] = useState(false);

  // Change password fields (when signed in)
  const [currentPwdInput, setCurrentPwdInput] = useState('');
  const [newPwdInput, setNewPwdInput] = useState('');
  const [confirmNewPwdInput, setConfirmNewPwdInput] = useState('');
  const [pwdMessage, setPwdMessage] = useState<string | null>(null);

  const [tab, setTab] = useState<'orders' | 'materials' | 'shipping' | 'integrations'>('orders');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationConfigStatus | null>(null);
  const [testingNotifications, setTestingNotifications] = useState(false);
  const [testNotifyResults, setTestNotifyResults] = useState<Array<{
    channel: 'whatsapp' | 'email';
    status: string;
    detail: string;
  }> | null>(null);
  const [searchQ, setSearchQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedOrder, setSelectedOrder] = useState<AdminOrder | null>(null);
  const [imagePreviewUrls, setImagePreviewUrls] = useState<Record<number, string>>({});

  // Editable order fields
  const [editStatus, setEditStatus] = useState('');
  const [editFinalPrice, setEditFinalPrice] = useState('');
  const [editDesignCharge, setEditDesignCharge] = useState('');
  const [editShippingCharge, setEditShippingCharge] = useState('');
  const [editPaymentStatus, setEditPaymentStatus] = useState('');
  const [editInternalNotes, setEditInternalNotes] = useState('');
  const [actionBanner, setActionBanner] = useState<string | null>(null);
  const [bannerLink, setBannerLink] = useState<{ label: string; href: string } | null>(null);

  // Catalog state
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [colours, setColours] = useState<FilamentColourItem[]>([]);
  const [pincodeRates, setPincodeRates] = useState<PincodeRateItem[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);

  // New material / colour / pin / product inputs
  const [newMatName, setNewMatName] = useState('');
  const [newMatRate, setNewMatRate] = useState('8');
  const [newMatDesc, setNewMatDesc] = useState('');
  const [newColName, setNewColName] = useState('');
  const [newColHex, setNewColHex] = useState('#FF684A');
  const [newPinCode, setNewPinCode] = useState('');
  const [newPinRate, setNewPinRate] = useState('90');
  const [newPinServiceable, setNewPinServiceable] = useState(true);
  const [newProdName, setNewProdName] = useState('');
  const [newProdCat, setNewProdCat] = useState('Personalised Products');
  const [newProdPrice, setNewProdPrice] = useState('450');
  const [newProdWeight, setNewProdWeight] = useState('60');
  const [newProdDesc, setNewProdDesc] = useState('');

  const [cookieAuthenticated, setCookieAuthenticated] = useState(false);

  const fetchAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/auth-status', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setPasswordConfigured(Boolean(data.passwordConfigured));
        setEnvOverrideActive(Boolean(data.envOverrideActive));
        setCookieAuthenticated(Boolean(data.authenticated));
        if (data.primaryAdminEmail) {
          setLoginEmail(data.primaryAdminEmail);
        }
      }
    } catch {
      // ignore status check error
    } finally {
      setAuthStatusLoaded(true);
    }
  }, []);

  useEffect(() => {
    void fetchAuthStatus();
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, [fetchAuthStatus]);

  const selectedOrderRef = useRef<AdminOrder | null>(null);
  selectedOrderRef.current = selectedOrder;
  const handledQueryOrderRef = useRef(false);

  // Select order & load image previews securely via Bearer auth or cookie
  const openOrderDetail = useCallback(async (ord: AdminOrder, preserveBanner = false) => {
    setSelectedOrder(ord);
    setEditStatus(ord.status);
    setEditFinalPrice(ord.finalPrice !== null ? String(ord.finalPrice) : '');
    setEditDesignCharge(String(ord.designCharge || 0));
    setEditShippingCharge(String(ord.shippingCharge || 0));
    setEditPaymentStatus(ord.paymentStatus);
    setEditInternalNotes(ord.internalNotes || '');
    if (!preserveBanner) {
      setActionBanner(null);
      setBannerLink(null);
    }

    const previews: Record<number, string> = {};
    for (const f of ord.files) {
      if (f.fileKind === 'reference_image') {
        try {
          const res = await authFetch(
            `/api/admin/orders/${ord.orderCode}/files/${f.id}?inline=1`,
          );
          if (res.ok) {
            const blob = await res.blob();
            previews[f.id] = URL.createObjectURL(blob);
          }
        } catch {
          // ignore preview load failure
        }
      }
    }
    setImagePreviewUrls(previews);
  }, []);

  const loadAdminData = useCallback(
    async (options?: { silent?: boolean }) => {
      try {
        if (!options?.silent) {
          setAuthError(null);
        }
        const meRes = await authFetch('/api/admin/me');
        const meJson = await meRes.json();
        if (!meRes.ok) {
          setAuthorized(false);
          // Avoid showing scary 401 message on passive initial session check when not signed in
          if (!options?.silent || meRes.status === 403) {
            setAuthError(meJson.error || 'Admin access denied.');
          }
          return;
        }
        setAuthorized(true);
        setAuthError(null);
        setAdminEmail(meJson.admin?.email || 'weaverstudio4@gmail.com');
        setIntegrations(meJson.integrations);

        const [ordRes, catRes] = await Promise.all([
          authFetch(
            `/api/admin/orders?q=${encodeURIComponent(searchQ)}&status=${encodeURIComponent(statusFilter)}`,
          ),
          authFetch('/api/admin/catalog'),
        ]);
        if (ordRes.ok) {
          const ordJson = await ordRes.json();
          const loadedOrders: AdminOrder[] = ordJson.orders || [];
          setOverview(ordJson.overview);
          setOrders(loadedOrders);

          const urlOrderCode = new URLSearchParams(window.location.search).get('order')?.trim().toUpperCase();
          if (urlOrderCode && !handledQueryOrderRef.current) {
            const matched = loadedOrders.find((o) => o.orderCode.toUpperCase() === urlOrderCode);
            if (matched) {
              handledQueryOrderRef.current = true;
              void openOrderDetail(matched, true);
            }
          } else if (selectedOrderRef.current) {
            const refreshed = loadedOrders.find((o) => o.id === selectedOrderRef.current?.id);
            if (refreshed) {
              setSelectedOrder(refreshed);
            }
          } else if (loadedOrders.length > 0) {
            void openOrderDetail(loadedOrders[0], true);
          }
        } else {
          const ordErr = await ordRes.json().catch(() => ({}));
          setActionBanner(ordErr.error || `Failed to load orders (HTTP ${ordRes.status}).`);
        }

        if (catRes.ok) {
          const catJson = await catRes.json();
          setSettings(catJson.settings);
          setMaterials(catJson.materials);
          setColours(catJson.colours);
          setPincodeRates(catJson.pincodeRates);
          setProducts(catJson.products);
        }
      } catch (err) {
        setAuthorized(false);
        if (!options?.silent) {
          setAuthError(err instanceof Error ? err.message : 'Unable to authenticate admin.');
        }
      }
    },
    [searchQ, statusFilter, openOrderDetail],
  );

  useEffect(() => {
    if (!authReady || !authStatusLoaded) return;
    const { token } = getInMemoryAdminSession();
    if (token || cookieAuthenticated || user) {
      void loadAdminData();
    } else {
      setAuthorized(false);
    }
  }, [authReady, authStatusLoaded, cookieAuthenticated, user, hasPasswordSession, loadAdminData]);

  // Auto-refresh orders while signed in (on tab focus + every 15s)
  useEffect(() => {
    if (!authorized) return;
    const handleFocus = () => {
      void loadAdminData({ silent: true });
    };
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadAdminData({ silent: true });
      }
    }, 15000);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
    };
  }, [authorized, loadAdminData]);

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (!passwordConfigured && loginPassword !== confirmPassword) {
      setAuthError('Passwords do not match.');
      return;
    }

    if (loginPassword.length < 8) {
      setAuthError('Password must be at least 8 characters.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const endpoint = passwordConfigured ? '/api/admin/login' : '/api/admin/bootstrap-password';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const json = await res.json();
      if (!res.ok) {
        setAuthError(json.error || 'Authentication failed.');
        return;
      }
      setInMemoryAdminSession(json.token, json.email);
      setHasPasswordSession(true);
      setPasswordConfigured(true);
      setLoginPassword('');
      setConfirmPassword('');
      await loadAdminData();
    } catch {
      setAuthError('Unable to reach WEAVER admin authentication server.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleAdminSignOut = async () => {
    setHasPasswordSession(false);
    setCookieAuthenticated(false);
    setAuthorized(false);
    setAdminEmail('');
    setSelectedOrder(null);
    setOrders([]);
    await logOut();
    await fetchAuthStatus();
  };

  const downloadProtectedFile = async (url: string, filename: string) => {
    const res = await authFetch(url);
    if (!res.ok) {
      setActionBanner('Unable to download file.');
      return;
    }
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objUrl);
  };

  const handleSaveOrder = async () => {
    if (!selectedOrder) return;
    setActionBanner(null);
    const res = await authFetch(`/api/admin/orders/${selectedOrder.orderCode}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: editStatus,
        finalPrice: editFinalPrice === '' ? null : Number(editFinalPrice),
        designCharge: Number(editDesignCharge || 0),
        shippingCharge: Number(editShippingCharge || 0),
        paymentStatus: editPaymentStatus,
        internalNotes: editInternalNotes,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setActionBanner(`Order ${selectedOrder.orderCode} updated.`);
      await loadAdminData();
      setSelectedOrder((prev) => (prev ? { ...prev, ...json.order } : null));
    } else {
      setActionBanner(json.error || 'Failed to update order.');
    }
  };

  const handleGeneratePaymentLink = async () => {
    if (!selectedOrder) return;
    const res = await authFetch(
      `/api/admin/orders/${selectedOrder.orderCode}/generate-payment-link`,
      { method: 'POST' },
    );
    const json = await res.json();
    if (res.ok) {
      setActionBanner(`Payment link generated: ${json.paymentLinkUrl}`);
      await loadAdminData();
    } else {
      setActionBanner(json.error || 'Could not generate payment link.');
    }
  };

  const handleSendQuotation = async () => {
    if (!selectedOrder) return;
    setBannerLink(null);
    const res = await authFetch(
      `/api/admin/orders/${selectedOrder.orderCode}/send-quotation`,
      { method: 'POST' },
    );
    const json = await res.json();
    if (res.ok) {
      if (json.emailResult?.status === 'sent') {
        setActionBanner(`Quotation email sent directly to ${selectedOrder.customerEmail}.`);
      } else {
        setActionBanner(`Quotation saved for ${selectedOrder.orderCode}. Ready to send via Gmail.`);
        if (json.gmailDraftUrl) {
          setBannerLink({ label: 'Open Gmail Draft', href: json.gmailDraftUrl });
        }
      }
      await loadAdminData();
    } else {
      setActionBanner(json.error || 'Could not prepare quotation.');
    }
  };

  if (!authReady || !authStatusLoaded) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-16 text-center text-sm text-[#252525]/70">
        Checking admin session...
      </main>
    );
  }

  if (!authorized) {
    return (
      <main className="mx-auto max-w-md px-4 py-14">
        <div className="rounded-3xl border border-[#252525]/10 bg-white p-8 shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#252525] text-[#FFD166]">
            {passwordConfigured ? <Shield className="h-6 w-6" /> : <KeyRound className="h-6 w-6" />}
          </div>
          <h1 className="mt-4 text-center font-display text-2xl font-bold text-[#252525]">
            {passwordConfigured ? 'WEAVER Admin Sign-In' : 'Claim WEAVER Admin Access'}
          </h1>
          <p className="mt-2 text-center text-sm text-[#252525]/70">
            {passwordConfigured
              ? 'Sign in with your WEAVER admin email and password to manage orders, quotations, and live website settings.'
              : 'First-time setup: choose and confirm the admin password for weaverstudio4@gmail.com to lock your studio console.'}
          </p>

          {authError && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              {authError}
            </div>
          )}

          <form onSubmit={(e) => void handlePasswordSubmit(e)} className="mt-6 space-y-3.5">
            <div>
              <label
                htmlFor="admin-login-email"
                className="block text-xs font-semibold text-[#252525]"
              >
                Authorized Admin Email
              </label>
              <input
                id="admin-login-email"
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-3.5 py-2.5 text-sm focus:border-[#FF684A] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="admin-login-password"
                className="block text-xs font-semibold text-[#252525]"
              >
                {passwordConfigured ? 'Admin Password' : 'Create Admin Password (min 8 chars)'}
              </label>
              <input
                id="admin-login-password"
                type="password"
                required
                minLength={8}
                autoComplete={passwordConfigured ? 'current-password' : 'new-password'}
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter password"
                className="mt-1 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-3.5 py-2.5 text-sm focus:border-[#FF684A] focus:outline-none"
              />
            </div>

            {!passwordConfigured && (
              <div>
                <label
                  htmlFor="admin-confirm-password"
                  className="block text-xs font-semibold text-[#252525]"
                >
                  Confirm Admin Password
                </label>
                <input
                  id="admin-confirm-password"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="mt-1 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-3.5 py-2.5 text-sm focus:border-[#FF684A] focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full rounded-xl bg-[#FF684A] px-5 py-3 text-sm font-semibold text-white hover:bg-[#e8573b] disabled:opacity-60 cursor-pointer"
            >
              {authSubmitting
                ? 'Verifying...'
                : passwordConfigured
                  ? 'Sign In to Admin Console'
                  : 'Set Password & Open Console'}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3 text-xs text-[#252525]/45">
            <div className="h-px flex-1 bg-[#252525]/10" />
            <span>or</span>
            <div className="h-px flex-1 bg-[#252525]/10" />
          </div>

          {!user ? (
            <button
              type="button"
              onClick={() => signInWithGoogle()}
              className="w-full rounded-xl border border-[#252525]/20 bg-white px-5 py-2.5 text-sm font-semibold text-[#252525] hover:bg-[#F4EFE6] cursor-pointer"
            >
              Sign In with Google (weaverstudio4@gmail.com)
            </button>
          ) : (
            <div className="space-y-2 text-center">
              <p className="text-xs text-[#252525]/70">Google signed in as {user.email}</p>
              <button
                type="button"
                onClick={() => void handleAdminSignOut()}
                className="w-full rounded-xl border border-[#252525]/20 px-4 py-2.5 text-sm font-semibold text-[#252525] hover:bg-[#F4EFE6] cursor-pointer"
              >
                Switch Google Account
              </button>
            </div>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#252525]/10 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#FF684A]">
            Private Studio Console · {adminEmail || user?.email || 'weaverstudio4@gmail.com'}
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-[#252525]">
            WEAVER Order &amp; Website Admin
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void loadAdminData()}
            className="inline-flex items-center gap-2 rounded-xl border border-[#252525]/15 bg-white px-4 py-2 text-xs font-semibold text-[#252525] hover:bg-[#F4EFE6] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void handleAdminSignOut()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#252525] px-4 py-2 text-xs font-semibold text-white hover:bg-black cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Overview KPIs */}
      {overview && (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: 'Total Orders', val: overview.totalOrders },
            { label: 'New Orders', val: overview.newOrders },
            { label: 'Pending Quotes', val: overview.pendingQuotations },
            { label: 'In Production', val: overview.inProduction },
            { label: 'Completed', val: overview.completedOrders },
            { label: 'Collected Revenue', val: formatINR(overview.totalCollectedPayments) },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-2xl border border-[#252525]/10 bg-white p-4 shadow-xs"
            >
              <div className="text-xs text-[#252525]/60">{kpi.label}</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#252525]">
                {kpi.val}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="mt-6 flex flex-wrap gap-2">
        {[
          { id: 'orders', label: 'Orders & Files' },
          { id: 'materials', label: 'Materials & Colours' },
          { id: 'shipping', label: 'Website, Pricing & Products' },
          { id: 'integrations', label: 'APIs & Admin Security' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              tab === t.id
                ? 'bg-[#FF684A] text-white'
                : 'border border-[#252525]/15 bg-white text-[#252525] hover:bg-[#F4EFE6]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {actionBanner && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#8CC9B5] bg-[#8CC9B5]/25 px-4 py-3 text-sm text-[#252525]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span className="break-all">{actionBanner}</span>
          </div>
          {bannerLink && (
            <a
              href={bannerLink.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#252525] px-3 py-1.5 text-xs font-semibold text-white hover:bg-black"
            >
              <Mail className="h-3.5 w-3.5" />
              {bannerLink.label}
            </a>
          )}
        </div>
      )}

      {/* TAB 1: ORDERS */}
      {tab === 'orders' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-3 h-4 w-4 text-[#252525]/45" />
                <input
                  type="text"
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  placeholder="Search Order ID or Customer..."
                  className="w-full rounded-xl border border-[#252525]/15 bg-white py-2.5 pl-9 pr-3 text-sm focus:border-[#FF684A] focus:outline-none"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-[#252525]/15 bg-white px-3 py-2.5 text-sm focus:border-[#FF684A] focus:outline-none"
              >
                <option value="ALL">All Statuses</option>
                {ORDER_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            {orders.length === 0 ? (
              <div className="rounded-2xl border border-[#252525]/10 bg-white p-8 text-center text-sm text-[#252525]/65">
                No orders match the current filter.
              </div>
            ) : (
              <div className="space-y-3">
                {orders.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => void openOrderDetail(o)}
                    className={`w-full rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                      selectedOrder?.id === o.id
                        ? 'border-[#FF684A] bg-white ring-2 ring-[#FF684A]/30'
                        : 'border-[#252525]/10 bg-white hover:border-[#252525]/30'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-[#FF684A]">
                        {o.orderCode}
                      </span>
                      <span className="text-xs font-semibold text-[#252525]">{o.status}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="font-display text-base font-bold text-[#252525]">
                        {o.customerName}
                      </span>
                      <span className="text-[11px] text-[#252525]/55">
                        {new Date(o.createdAt).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                        })}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-xs text-[#252525]/70">
                      {o.customerPhone} · {o.customerEmail}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#252525]/65">
                      <span>{o.serviceType === 'photo_to_3d' ? 'Photo-to-3D' : '3D File'}</span>
                      <span>·</span>
                      <span>
                        {o.materialName} ({o.colourName})
                      </span>
                      <span>·</span>
                      <span>{o.files.length} file(s)</span>
                      <span>·</span>
                      <span className="font-mono tabular-nums font-semibold text-[#252525]">
                        {o.finalPrice !== null
                          ? formatINR(o.finalPrice)
                          : o.estimatedTotal !== null
                            ? formatINR(o.estimatedTotal)
                            : 'Quote Needed'}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Order Detail Editor */}
          <div className="lg:col-span-7">
            {!selectedOrder ? (
              <div className="rounded-3xl border border-[#252525]/10 bg-white p-10 text-center text-sm text-[#252525]/65">
                Select an order from the list to inspect uploaded files, preview images, adjust
                quotations, and update status.
              </div>
            ) : (
              <div className="rounded-3xl border border-[#252525]/10 bg-white p-6 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#252525]/10 pb-4">
                  <div>
                    <p className="font-mono text-xs font-bold text-[#FF684A]">
                      {selectedOrder.orderCode}
                    </p>
                    <h2 className="font-display text-2xl font-bold text-[#252525]">
                      {selectedOrder.customerName}
                    </h2>
                    <p className="text-xs text-[#252525]/70">
                      {selectedOrder.customerPhone} · {selectedOrder.customerEmail}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <a
                      href={`https://wa.me/${selectedOrder.customerPhone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
                        `Hi ${selectedOrder.customerName}, update from WEAVER regarding order ${selectedOrder.orderCode}:`,
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] px-3 py-2 text-xs font-semibold text-white"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      WhatsApp Customer
                    </a>
                    {selectedOrder.files.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          void downloadProtectedFile(
                            `/api/admin/orders/${selectedOrder.orderCode}/files-zip`,
                            `${selectedOrder.orderCode}-files.zip`,
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#252525] px-3 py-2 text-xs font-semibold text-white cursor-pointer"
                      >
                        <FolderArchive className="h-3.5 w-3.5" />
                        Download All (ZIP)
                      </button>
                    )}
                  </div>
                </div>

                {/* Specifications & Customer Details */}
                <div className="grid grid-cols-2 gap-3 rounded-2xl bg-[#F4EFE6]/60 p-4 text-xs sm:grid-cols-3">
                  <div>
                    <span className="text-[#252525]/60">Customer Location</span>
                    <p className="font-semibold text-[#252525]">
                      {[selectedOrder.customerCity, selectedOrder.customerPincode]
                        .filter(Boolean)
                        .join(' - ') || 'Not specified'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#252525]/60">Service</span>
                    <p className="font-semibold text-[#252525]">
                      {selectedOrder.serviceType === 'photo_to_3d'
                        ? 'Photo to 3D'
                        : 'Print My 3D File'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#252525]/60">Material &amp; Colour</span>
                    <p className="font-semibold text-[#252525]">
                      {selectedOrder.materialName} · {selectedOrder.colourName} (₹
                      {selectedOrder.ratePerGram}/g)
                    </p>
                  </div>
                  <div>
                    <span className="text-[#252525]/60">Qty / Weight / Finish</span>
                    <p className="font-semibold text-[#252525]">
                      {selectedOrder.quantity} pcs ·{' '}
                      {selectedOrder.estimatedWeightGrams
                        ? `${selectedOrder.estimatedWeightGrams}g`
                        : 'Unknown'}{' '}
                      · {selectedOrder.preferredFinish}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#252525]/60">Dimensions (W × H × D)</span>
                    <p className="font-semibold text-[#252525]">
                      {selectedOrder.widthMm || selectedOrder.heightMm || selectedOrder.depthMm
                        ? `${selectedOrder.widthMm ?? '—'} × ${selectedOrder.heightMm ?? '—'} × ${selectedOrder.depthMm ?? '—'} mm`
                        : 'Not specified'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#252525]/60">Price Breakdown</span>
                    <p className="font-mono font-semibold text-[#252525]">
                      Base {formatINR(selectedOrder.basePrice)} + Print{' '}
                      {selectedOrder.printingPrice !== null
                        ? formatINR(selectedOrder.printingPrice)
                        : 'TBD'}{' '}
                      + Ship {formatINR(selectedOrder.shippingCharge)}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#252525]/60">Submitted At</span>
                    <p className="font-semibold text-[#252525]">
                      {new Date(selectedOrder.createdAt).toLocaleString('en-IN', {
                        timeZone: 'Asia/Kolkata',
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#252525]/60">Estimated / Paid</span>
                    <p className="font-mono font-semibold text-[#252525]">
                      {selectedOrder.estimatedTotal !== null
                        ? formatINR(selectedOrder.estimatedTotal)
                        : 'Quote Required'}{' '}
                      · Paid {formatINR(selectedOrder.paidAmount || 0)}
                    </p>
                  </div>
                  <div className="col-span-2 sm:col-span-3">
                    <span className="text-[#252525]/60">Delivery &amp; Address</span>
                    <p className="font-semibold text-[#252525]">
                      {selectedOrder.deliveryMethod === 'pickup'
                        ? 'Local Pickup (Pune Studio)'
                        : [
                            selectedOrder.shippingAddress,
                            selectedOrder.shippingLandmark,
                            selectedOrder.shippingCity,
                            selectedOrder.shippingState,
                            selectedOrder.shippingPincode,
                          ]
                            .filter(Boolean)
                            .join(', ')}
                    </p>
                  </div>
                  {(selectedOrder.objectGoal || selectedOrder.description || selectedOrder.instructions) && (
                    <div className="col-span-2 sm:col-span-3">
                      <span className="text-[#252525]/60">Customer Notes</span>
                      <p className="font-medium text-[#252525]">
                        {[
                          selectedOrder.objectGoal,
                          selectedOrder.description,
                          selectedOrder.instructions,
                        ]
                          .filter(Boolean)
                          .join(' | ')}
                      </p>
                    </div>
                  )}
                </div>

                {/* Uploaded Files & Image Previews */}
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#252525]/70">
                    Uploaded Customer Files ({selectedOrder.files.length})
                  </h3>
                  <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {selectedOrder.files.map((f) => (
                      <div
                        key={f.id}
                        className="rounded-xl border border-[#252525]/12 bg-[#F4EFE6]/30 p-3"
                      >
                        {imagePreviewUrls[f.id] && (
                          <img
                            src={imagePreviewUrls[f.id]}
                            alt={f.originalName}
                            className="mb-2 h-32 w-full rounded-lg object-cover"
                          />
                        )}
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[#252525]">
                              {f.originalName}
                            </p>
                            <p className="font-mono text-[11px] text-[#252525]/60">
                              {(f.sizeBytes / 1024).toFixed(1)} KB
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void downloadProtectedFile(
                                `/api/admin/orders/${selectedOrder.orderCode}/files/${f.id}`,
                                f.originalName,
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-white border border-[#252525]/15 px-2.5 py-1.5 text-xs font-semibold text-[#252525] hover:bg-[#FF684A] hover:text-white cursor-pointer shrink-0"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Quotation & Status Controls */}
                <div className="grid grid-cols-1 gap-4 border-t border-[#252525]/10 pt-5 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#252525]">
                      Order Status
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-3 py-2 text-sm"
                    >
                      {ORDER_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#252525]">
                      Payment Status
                    </label>
                    <select
                      value={editPaymentStatus}
                      onChange={(e) => setEditPaymentStatus(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-3 py-2 text-sm"
                    >
                      <option value="Payment Pending">Payment Pending</option>
                      <option value="Advance Paid">Advance Paid</option>
                      <option value="Payment Successful">Payment Successful</option>
                      <option value="Payment Failed">Payment Failed</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#252525]">
                      Design Charges (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={editDesignCharge}
                      onChange={(e) => setEditDesignCharge(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-3 py-2 font-mono text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#252525]">
                      Shipping Charges (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={editShippingCharge}
                      onChange={(e) => setEditShippingCharge(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-3 py-2 font-mono text-sm"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#252525]">
                      Final Price (₹) — overrides automatic estimate
                    </label>
                    <input
                      type="number"
                      min={100}
                      value={editFinalPrice}
                      onChange={(e) => setEditFinalPrice(e.target.value)}
                      placeholder="Enter final quotation in INR"
                      className="mt-1 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-3 py-2 font-mono text-sm"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#252525]">
                      Internal Studio Notes
                    </label>
                    <textarea
                      rows={2}
                      value={editInternalNotes}
                      onChange={(e) => setEditInternalNotes(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => void handleSaveOrder()}
                    className="rounded-xl bg-[#FF684A] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#e8573b] cursor-pointer"
                  >
                    Save Order Changes
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleGeneratePaymentLink()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#252525] px-4 py-2.5 text-xs font-semibold text-white hover:bg-black cursor-pointer"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Generate Payment Link
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSendQuotation()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#252525]/20 px-4 py-2.5 text-xs font-semibold text-[#252525] hover:bg-[#F4EFE6] cursor-pointer"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    Send Quotation Email
                  </button>
                </div>

                {/* Status History Timeline */}
                {selectedOrder.history.length > 0 && (
                  <div className="border-t border-[#252525]/10 pt-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#252525]/65">
                      Order Timeline ({selectedOrder.history.length})
                    </p>
                    <div className="mt-2 space-y-1.5">
                      {selectedOrder.history.map((h, idx) => (
                        <div
                          key={idx}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F4EFE6]/45 px-3 py-2 text-xs"
                        >
                          <span className="font-semibold text-[#252525]">
                            {h.status} — <span className="font-normal text-[#252525]/75">{h.note}</span>
                          </span>
                          <span className="font-mono text-[11px] text-[#252525]/55">
                            {new Date(h.createdAt).toLocaleString('en-IN', {
                              timeZone: 'Asia/Kolkata',
                              dateStyle: 'short',
                              timeStyle: 'short',
                            })}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Direct Customer Notification Actions */}
                <div className="border-t border-[#252525]/10 pt-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#252525]/65">
                    Notify Customer
                  </p>
                  <p className="mt-1 text-xs text-[#252525]/65">
                    Send an instant pre-filled order update or quotation directly to{' '}
                    <span className="font-semibold text-[#252525]">
                      {selectedOrder.customerName}
                    </span>
                    .
                  </p>
                  {(() => {
                    const priceValue = selectedOrder.finalPrice ?? selectedOrder.estimatedTotal;
                    const priceText =
                      priceValue !== null ? formatINR(priceValue) : 'Quotation Pending';
                    const trackUrl = `${window.location.origin}/?view=track&order=${encodeURIComponent(selectedOrder.orderCode)}&token=${encodeURIComponent(selectedOrder.trackingToken)}`;
                    const updateText = [
                      `Hi ${selectedOrder.customerName},`,
                      '',
                      `Update from WEAVER on your order ${selectedOrder.orderCode}:`,
                      `Status: ${selectedOrder.status}`,
                      `Material: ${selectedOrder.materialName} · ${selectedOrder.colourName} (${selectedOrder.quantity} pcs)`,
                      `Order Total: ${priceText}`,
                      `Payment: ${selectedOrder.paymentStatus}`,
                      '',
                      `Track your order here: ${trackUrl}`,
                    ].join('\n');
                    const visibleNotifications = getVisibleOrderNotifications(
                      selectedOrder.notifications,
                    ).filter((n) => n.channel !== 'sms');

                    return (
                      <div className="mt-3 space-y-3">
                        <div className="flex flex-wrap gap-2.5">
                          <a
                            href={buildCustomerWhatsAppUrl(selectedOrder.customerPhone, updateText)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            Send WhatsApp Update
                          </a>
                          <a
                            href={buildCustomerEmailDraftUrl({
                              to: selectedOrder.customerEmail,
                              subject: `WEAVER Order ${selectedOrder.orderCode} — ${selectedOrder.status}`,
                              body: updateText,
                            })}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#252525] px-3.5 py-2 text-xs font-semibold text-white hover:bg-black"
                          >
                            <Mail className="h-3.5 w-3.5" />
                            Email via Gmail
                          </a>
                        </div>

                        {visibleNotifications.length > 0 && (
                          <div className="space-y-1.5 pt-1">
                            {visibleNotifications.map((n, idx) => (
                              <div
                                key={idx}
                                className="flex items-start justify-between gap-2 rounded-lg bg-[#F4EFE6]/50 px-3 py-2 text-xs"
                              >
                                <span
                                  className={`font-semibold uppercase ${
                                    n.status === 'sent' ? 'text-emerald-700' : 'text-red-700'
                                  }`}
                                >
                                  {n.channel} · {n.status}
                                </span>
                                <span className="text-right text-[#252525]/70">{n.detail}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: MATERIALS & COLOURS */}
      {tab === 'materials' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 rounded-3xl border border-[#252525]/10 bg-white p-6 space-y-5">
            <h2 className="font-display text-xl font-bold text-[#252525]">
              Materials &amp; Per-Gram Rates
            </h2>
            <div className="space-y-3">
              {materials.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#252525]/10 bg-[#F4EFE6]/45 p-4"
                >
                  <div>
                    <div className="font-display font-bold text-[#252525]">{m.name}</div>
                    <div className="text-xs text-[#252525]/65 line-clamp-2">{m.description}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        await authFetch(`/api/admin/materials/${m.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ active: !m.active }),
                        });
                        onCatalogChanged();
                        await loadAdminData();
                      }}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                        m.active
                          ? 'bg-[#8CC9B5]/35 text-[#252525]'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {m.active ? 'Visible' : 'Hidden'}
                    </button>
                    <input
                      type="number"
                      min={1}
                      defaultValue={m.ratePerGram}
                      onBlur={async (e) => {
                        const val = Number(e.target.value);
                        if (val > 0 && val !== m.ratePerGram) {
                          await authFetch(`/api/admin/materials/${m.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ ratePerGram: val }),
                          });
                          onCatalogChanged();
                          await loadAdminData();
                        }
                      }}
                      className="w-16 rounded-lg border border-[#252525]/20 bg-white px-2 py-1 text-center font-mono text-sm"
                    />
                    <span className="text-xs text-[#252525]/70">₹/g</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-[#252525]/10 pt-4 space-y-3">
              <h3 className="text-sm font-bold text-[#252525]">Add Material (e.g. PETG, TPU)</h3>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={newMatName}
                  onChange={(e) => setNewMatName(e.target.value)}
                  placeholder="PETG"
                  className="col-span-2 rounded-xl border border-[#252525]/15 px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  value={newMatRate}
                  onChange={(e) => setNewMatRate(e.target.value)}
                  placeholder="₹/g"
                  className="rounded-xl border border-[#252525]/15 px-3 py-2 font-mono text-sm"
                />
              </div>
              <input
                type="text"
                value={newMatDesc}
                onChange={(e) => setNewMatDesc(e.target.value)}
                placeholder="Short description..."
                className="w-full rounded-xl border border-[#252525]/15 px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!newMatName.trim() || !newMatDesc.trim()) return;
                  await authFetch('/api/admin/materials', {
                    method: 'POST',
                    body: JSON.stringify({
                      name: newMatName,
                      ratePerGram: Number(newMatRate || 8),
                      description: newMatDesc,
                    }),
                  });
                  setNewMatName('');
                  setNewMatDesc('');
                  onCatalogChanged();
                  await loadAdminData();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#252525] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Material
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-3xl border border-[#252525]/10 bg-white p-6 space-y-5">
            <h2 className="font-display text-xl font-bold text-[#252525]">
              Filament Colour Inventory (Click to Toggle Stock)
            </h2>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {colours.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={async () => {
                    await authFetch(`/api/admin/colours/${c.id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ available: !c.available }),
                    });
                    onCatalogChanged();
                    await loadAdminData();
                  }}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-medium cursor-pointer ${
                    c.available
                      ? 'border-[#252525]/15 bg-[#F4EFE6]/45 text-[#252525]'
                      : 'border-red-200 bg-red-50 text-red-700'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <span
                      className="h-4 w-4 rounded-full border border-black/20 shrink-0"
                      style={{ background: c.hex }}
                    />
                    <span className="truncate">{c.name}</span>
                  </span>
                  <span className="ml-2 font-mono text-[11px] shrink-0">
                    {c.available ? 'In Stock' : 'Out'}
                  </span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-[#252525]/10 pt-4">
              <input
                type="text"
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                placeholder="New colour name"
                className="rounded-xl border border-[#252525]/15 px-3 py-2 text-sm"
              />
              <input
                type="color"
                value={newColHex}
                onChange={(e) => setNewColHex(e.target.value)}
                className="h-9 w-12 rounded border border-[#252525]/15"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!newColName.trim()) return;
                  await authFetch('/api/admin/colours', {
                    method: 'POST',
                    body: JSON.stringify({ name: newColName, hex: newColHex }),
                  });
                  setNewColName('');
                  onCatalogChanged();
                  await loadAdminData();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF684A] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Colour
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PRICING, SHIPPING & PRODUCTS */}
      {tab === 'shipping' && settings && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-6 rounded-3xl border border-[#252525]/10 bg-white p-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-[#252525]">
              Global Pricing &amp; Shipping Rates
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <div>
                <label className="font-semibold text-[#252525]">Base Order Price (₹, min 100)</label>
                <input
                  type="number"
                  min={100}
                  value={settings.baseOrderPrice}
                  onChange={(e) =>
                    setSettings({ ...settings, baseOrderPrice: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-xl border border-[#252525]/15 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="font-semibold text-[#252525]">Pune Local Delivery (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={settings.puneShippingRate}
                  onChange={(e) =>
                    setSettings({ ...settings, puneShippingRate: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-xl border border-[#252525]/15 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="font-semibold text-[#252525]">Maharashtra Shipping (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={settings.maharashtraShippingRate}
                  onChange={(e) =>
                    setSettings({ ...settings, maharashtraShippingRate: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-xl border border-[#252525]/15 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="font-semibold text-[#252525]">Other States Shipping (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={settings.otherStatesShippingRate}
                  onChange={(e) =>
                    setSettings({ ...settings, otherStatesShippingRate: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-xl border border-[#252525]/15 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="font-semibold text-[#252525]">
                  Free Shipping Threshold (₹, blank to disable)
                </label>
                <input
                  type="number"
                  min={0}
                  value={settings.freeShippingThreshold ?? ''}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      freeShippingThreshold:
                        e.target.value === '' ? null : Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-[#252525]/15 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div className="flex items-end gap-2">
                <label className="flex items-center gap-2 text-xs font-semibold text-[#252525]">
                  <input
                    type="checkbox"
                    checked={settings.advancePaymentEnabled}
                    onChange={(e) =>
                      setSettings({ ...settings, advancePaymentEnabled: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#FF684A]"
                  />
                  Enable {settings.advancePaymentPercent}% Advance Payment
                </label>
              </div>
              <div>
                <label className="font-semibold text-[#252525]">Advance Payment % (10–90)</label>
                <input
                  type="number"
                  min={10}
                  max={90}
                  value={settings.advancePaymentPercent}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      advancePaymentPercent: Number(e.target.value || 50),
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-[#252525]/15 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold text-[#252525]">
                  Studio Pickup Address (Shown on Storefront &amp; Order Flow)
                </label>
                <input
                  type="text"
                  value={settings.pickupAddress}
                  onChange={(e) =>
                    setSettings({ ...settings, pickupAddress: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-[#252525]/15 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold text-[#252525]">
                  Pickup Instructions (Shown to Customers)
                </label>
                <textarea
                  rows={2}
                  value={settings.pickupInstructions}
                  onChange={(e) =>
                    setSettings({ ...settings, pickupInstructions: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-[#252525]/15 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={async () => {
                await authFetch('/api/admin/settings', {
                  method: 'PATCH',
                  body: JSON.stringify(settings),
                });
                setActionBanner('Website studio details, pricing, and shipping settings saved.');
                onCatalogChanged();
              }}
              className="rounded-xl bg-[#FF684A] px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
            >
              Save Website &amp; Rate Settings
            </button>

            {/* PIN-specific overrides */}
            <div className="border-t border-[#252525]/10 pt-4 space-y-3">
              <h3 className="text-sm font-bold text-[#252525]">PIN-Code-Specific Rules</h3>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  maxLength={6}
                  value={newPinCode}
                  onChange={(e) => setNewPinCode(e.target.value)}
                  placeholder="PIN (411038)"
                  className="w-28 rounded-xl border border-[#252525]/15 px-3 py-2 font-mono text-xs"
                />
                <input
                  type="number"
                  value={newPinRate}
                  onChange={(e) => setNewPinRate(e.target.value)}
                  placeholder="Rate ₹"
                  className="w-24 rounded-xl border border-[#252525]/15 px-3 py-2 font-mono text-xs"
                />
                <label className="flex items-center gap-1.5 text-xs">
                  <input
                    type="checkbox"
                    checked={newPinServiceable}
                    onChange={(e) => setNewPinServiceable(e.target.checked)}
                  />
                  Serviceable
                </label>
                <button
                  type="button"
                  onClick={async () => {
                    await authFetch('/api/admin/pincode-rates', {
                      method: 'POST',
                      body: JSON.stringify({
                        pincode: newPinCode,
                        rate: Number(newPinRate || 0),
                        serviceable: newPinServiceable,
                      }),
                    });
                    setNewPinCode('');
                    onCatalogChanged();
                    await loadAdminData();
                  }}
                  className="rounded-xl bg-[#252525] px-3 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Save PIN Rule
                </button>
              </div>
              <div className="space-y-1.5">
                {pincodeRates.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl bg-[#F4EFE6]/50 px-3 py-2 text-xs"
                  >
                    <span>
                      <strong className="font-mono">{p.pincode}</strong> ·{' '}
                      {p.serviceable ? `₹${p.rate}` : 'Unserviceable'}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await authFetch(`/api/admin/pincode-rates/${p.id}`, { method: 'DELETE' });
                        onCatalogChanged();
                        await loadAdminData();
                      }}
                      className="text-red-600 hover:underline cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Products CRUD */}
          <div className="lg:col-span-6 rounded-3xl border border-[#252525]/10 bg-white p-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-[#252525]">
              Storefront Products
            </h2>
            <div className="space-y-2.5">
              {products.map((prod) => (
                <div
                  key={prod.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#252525]/10 bg-[#F4EFE6]/45 p-3.5 text-xs"
                >
                  <div>
                    <div className="font-bold text-[#252525]">
                      {prod.name} · <span className="font-mono">{formatINR(prod.basePrice)}</span>
                    </div>
                    <div className="text-[#252525]/70">{prod.category}</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await authFetch(`/api/admin/products/${prod.id}`, { method: 'DELETE' });
                      onCatalogChanged();
                      await loadAdminData();
                    }}
                    className="rounded-lg p-1.5 text-red-600 hover:bg-white cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="border-t border-[#252525]/10 pt-4 space-y-2.5">
              <h3 className="text-sm font-bold text-[#252525]">Add Studio Product</h3>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newProdName}
                  onChange={(e) => setNewProdName(e.target.value)}
                  placeholder="Product Name"
                  className="rounded-xl border border-[#252525]/15 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={newProdCat}
                  onChange={(e) => setNewProdCat(e.target.value)}
                  placeholder="Category"
                  className="rounded-xl border border-[#252525]/15 px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  value={newProdPrice}
                  onChange={(e) => setNewProdPrice(e.target.value)}
                  placeholder="Price ₹"
                  className="rounded-xl border border-[#252525]/15 px-3 py-2 font-mono text-xs"
                />
                <input
                  type="number"
                  value={newProdWeight}
                  onChange={(e) => setNewProdWeight(e.target.value)}
                  placeholder="Default grams"
                  className="rounded-xl border border-[#252525]/15 px-3 py-2 font-mono text-xs"
                />
              </div>
              <input
                type="text"
                value={newProdDesc}
                onChange={(e) => setNewProdDesc(e.target.value)}
                placeholder="Product description..."
                className="w-full rounded-xl border border-[#252525]/15 px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!newProdName.trim() || !newProdDesc.trim()) return;
                  await authFetch('/api/admin/products', {
                    method: 'POST',
                    body: JSON.stringify({
                      name: newProdName,
                      category: newProdCat,
                      basePrice: Number(newProdPrice || 400),
                      defaultWeightGrams: Number(newProdWeight || 50),
                      description: newProdDesc,
                      imageUrl: '/src/assets/images/service_personalized_1797504258426.jpg',
                    }),
                  });
                  setNewProdName('');
                  setNewProdDesc('');
                  onCatalogChanged();
                  await loadAdminData();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#252525] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Product
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: INTEGRATIONS & ADMIN SECURITY */}
      {tab === 'integrations' && integrations && (
        <div className="mt-6 space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {[
              { title: 'Razorpay Payments & Webhooks', data: integrations.razorpay, target: null as string | null },
              { title: 'WhatsApp Order Alerts', data: integrations.whatsapp, target: integrations.whatsapp.target },
              { title: 'Transactional Email (SMTP / Resend)', data: integrations.email, target: integrations.email.target },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-3xl border border-[#252525]/10 bg-white p-6 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-bold text-[#252525]">{item.title}</h3>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold ${
                      item.data.configured ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {item.data.configured ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" /> Configured
                      </>
                    ) : (
                      <>
                        <AlertCircle className="h-4 w-4" /> Credentials Required
                      </>
                    )}
                  </span>
                </div>
                {item.target && (
                  <p className="text-xs font-medium text-[#252525]">
                    Alert destination: <span className="font-mono text-[#FF684A]">{item.target}</span>
                  </p>
                )}
                <p className="text-xs text-[#252525]/70">
                  Add these environment secrets in Settings → Secrets (never in frontend code):
                </p>
                <ul className="space-y-1 font-mono text-xs text-[#252525]">
                  {item.data.requiredEnv.map((key) => (
                    <li key={key}>· {key}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="rounded-3xl border border-[#252525]/10 bg-white p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-lg font-bold text-[#252525]">
                  Instant New-Order Notification Check
                </h3>
                <p className="mt-1 text-xs text-[#252525]/70">
                  Send a test new-order notification right now to verify your configured email and WhatsApp channels.
                </p>
              </div>
              <button
                type="button"
                disabled={testingNotifications}
                onClick={async () => {
                  setTestingNotifications(true);
                  setTestNotifyResults(null);
                  try {
                    const res = await authFetch('/api/admin/test-notifications', {
                      method: 'POST',
                    });
                    const json = await res.json();
                    if (res.ok && Array.isArray(json.results)) {
                      setTestNotifyResults(json.results);
                    } else {
                      setTestNotifyResults([
                        {
                          channel: 'email',
                          status: 'failed',
                          detail: json.error || 'Could not trigger test notification.',
                        },
                      ]);
                    }
                  } catch {
                    setTestNotifyResults([
                      {
                        channel: 'email',
                        status: 'failed',
                        detail: 'Network error testing notifications.',
                      },
                    ]);
                  } finally {
                    setTestingNotifications(false);
                  }
                }}
                className="rounded-xl bg-[#FF684A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#e8573b] disabled:opacity-60 cursor-pointer"
              >
                {testingNotifications ? 'Sending Test Alert...' : 'Send Test Email & WhatsApp Alert'}
              </button>
            </div>

            {testNotifyResults && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {testNotifyResults.map((r) => (
                  <div
                    key={r.channel}
                    className={`rounded-xl border px-4 py-3 text-xs ${
                      r.status === 'sent'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                        : 'border-amber-200 bg-amber-50 text-amber-950'
                    }`}
                  >
                    <div className="font-mono font-bold uppercase">
                      {r.channel} · {r.status}
                    </div>
                    <div className="mt-1">{r.detail}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-3xl border border-[#252525]/10 bg-white p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#252525]">
              Admin Password Security ({adminEmail || 'weaverstudio4@gmail.com'})
            </h3>
            {envOverrideActive ? (
              <p className="text-xs text-[#252525]/75">
                Admin password is currently managed via the server{' '}
                <code className="font-mono font-semibold">ADMIN_PASSWORD</code> secret. Update it in
                Settings → Secrets whenever you want to rotate access.
              </p>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setPwdMessage(null);
                  if (newPwdInput.length < 8) {
                    setPwdMessage('New password must be at least 8 characters.');
                    return;
                  }
                  if (newPwdInput !== confirmNewPwdInput) {
                    setPwdMessage('New passwords do not match.');
                    return;
                  }
                  const res = await authFetch('/api/admin/change-password', {
                    method: 'POST',
                    body: JSON.stringify({
                      currentPassword: currentPwdInput,
                      newPassword: newPwdInput,
                    }),
                  });
                  const json = await res.json();
                  if (res.ok) {
                    setCurrentPwdInput('');
                    setNewPwdInput('');
                    setConfirmNewPwdInput('');
                    setPwdMessage('Admin password updated successfully.');
                  } else {
                    setPwdMessage(json.error || 'Failed to update password.');
                  }
                }}
                className="grid grid-cols-1 gap-3 sm:grid-cols-3"
              >
                <input
                  type="password"
                  placeholder="Current password (if already set)"
                  value={currentPwdInput}
                  onChange={(e) => setCurrentPwdInput(e.target.value)}
                  className="rounded-xl border border-[#252525]/15 px-3 py-2 text-xs"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  placeholder="New password (min 8 chars)"
                  value={newPwdInput}
                  onChange={(e) => setNewPwdInput(e.target.value)}
                  className="rounded-xl border border-[#252525]/15 px-3 py-2 text-xs"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  placeholder="Confirm new password"
                  value={confirmNewPwdInput}
                  onChange={(e) => setConfirmNewPwdInput(e.target.value)}
                  className="rounded-xl border border-[#252525]/15 px-3 py-2 text-xs"
                />
                <div className="sm:col-span-3 flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    className="rounded-xl bg-[#252525] px-4 py-2 text-xs font-semibold text-white hover:bg-black cursor-pointer"
                  >
                    Update Admin Password
                  </button>
                  {pwdMessage && (
                    <span className="text-xs font-medium text-[#252525]">{pwdMessage}</span>
                  )}
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

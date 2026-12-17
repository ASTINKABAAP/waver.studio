import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  FileBox,
  Image as ImageIcon,
  MapPin,
  Trash2,
  Truck,
  Upload,
} from 'lucide-react';
import type {
  CatalogData,
  CreatedOrderResponse,
  CustomerAuthResponse,
  CustomerProfile,
  ProductItem,
} from '../types.ts';
import {
  calculatePrintEstimate,
  calculateShipping,
  formatINR,
  isValidIndianPincode,
} from '../utils/pricing.ts';
import { buildStudioEmailDraftUrl } from '../utils/contact.ts';
import { CustomerAuthGate } from './CustomerAuthGate.tsx';

interface OrderWizardProps {
  catalog: CatalogData;
  customer: CustomerProfile | null;
  customerToken: string | null;
  onAuthenticated: (auth: CustomerAuthResponse) => void;
  onProfileUpdated: (profile: CustomerProfile) => void;
  onCancelAuth?: () => void;
  initialPreset?: {
    serviceType?: 'print_file' | 'photo_to_3d';
    product?: ProductItem;
  };
  onOrderCreated: (created: CreatedOrderResponse) => void;
  onTrackOrder: (orderCode: string, verification: string) => void;
}

const STEPS = [
  { id: 1, label: 'Customer Details' },
  { id: 2, label: 'Service & Files' },
  { id: 3, label: 'Material' },
  { id: 4, label: 'Filament Colour' },
  { id: 5, label: 'Print & Delivery' },
  { id: 6, label: 'Summary & Submit' },
];

export function OrderWizard({
  catalog,
  customer,
  customerToken,
  onAuthenticated,
  onProfileUpdated,
  onCancelAuth,
  initialPreset,
  onOrderCreated,
  onTrackOrder,
}: OrderWizardProps) {
  const [step, setStep] = useState(1);

  // Step 1: Customer Details (auto-filled from logged-in account)
  const [customerName, setCustomerName] = useState(customer?.fullName || '');
  const [customerPhone, setCustomerPhone] = useState(customer?.phone || '');
  const [customerEmail, setCustomerEmail] = useState(customer?.email || '');
  const [customerCity, setCustomerCity] = useState(customer?.city || 'Pune');
  const [customerPincode, setCustomerPincode] = useState(customer?.pincode || '');

  // Step 2: Service & Uploads
  const [serviceType, setServiceType] = useState<'print_file' | 'photo_to_3d'>(
    initialPreset?.serviceType || 'print_file',
  );
  const [files, setFiles] = useState<File[]>([]);
  const [objectGoal, setObjectGoal] = useState(
    initialPreset?.product ? `Customised ${initialPreset.product.name}` : '',
  );
  const [description, setDescription] = useState(
    initialPreset?.product ? initialPreset.product.description : '',
  );
  const [approxDimensions, setApproxDimensions] = useState('');

  // Step 3: Material
  const [selectedMaterialId, setSelectedMaterialId] = useState<number>(
    catalog.materials[0]?.id || 1,
  );

  // Step 4: Colour
  const firstAvailableColour = useMemo(
    () => catalog.colours.find((c) => c.available)?.name || 'Coral',
    [catalog.colours],
  );
  const [selectedColour, setSelectedColour] = useState<string>(firstAvailableColour);

  // Step 5: Print Details & Delivery
  const [quantity, setQuantity] = useState<number>(1);
  const [widthMm, setWidthMm] = useState<string>('');
  const [heightMm, setHeightMm] = useState<string>('');
  const [depthMm, setDepthMm] = useState<string>('');
  const [preferredFinish, setPreferredFinish] = useState<string>('Standard Matte');
  const [instructions, setInstructions] = useState<string>('');
  const [knowsWeight, setKnowsWeight] = useState<boolean>(
    Boolean(initialPreset?.product?.defaultWeightGrams),
  );
  const [estimatedWeightGrams, setEstimatedWeightGrams] = useState<string>(
    initialPreset?.product ? String(initialPreset.product.defaultWeightGrams) : '',
  );

  const [deliveryMethod, setDeliveryMethod] = useState<'pickup' | 'shipping'>(
    customer?.preferredDeliveryMethod || 'pickup',
  );
  const [shippingAddress, setShippingAddress] = useState(customer?.shippingAddress || '');
  const [shippingCity, setShippingCity] = useState(customer?.shippingCity || customer?.city || 'Pune');
  const [shippingState, setShippingState] = useState(customer?.shippingState || 'Maharashtra');
  const [shippingPincode, setShippingPincode] = useState(
    customer?.shippingPincode || customer?.pincode || '',
  );
  const [shippingLandmark, setShippingLandmark] = useState(customer?.shippingLandmark || '');

  // Step 6: Confirmation & submission
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedOrder, setSubmittedOrder] = useState<CreatedOrderResponse | null>(null);

  useEffect(() => {
    if (!customer) return;
    setCustomerName(customer.fullName || '');
    setCustomerPhone(customer.phone || '');
    setCustomerEmail(customer.email || '');
    setCustomerCity(customer.city || 'Pune');
    setCustomerPincode(customer.pincode || '');
    setDeliveryMethod(customer.preferredDeliveryMethod || 'pickup');
    setShippingAddress(customer.shippingAddress || '');
    setShippingCity(customer.shippingCity || customer.city || 'Pune');
    setShippingState(customer.shippingState || 'Maharashtra');
    setShippingPincode(customer.shippingPincode || customer.pincode || '');
    setShippingLandmark(customer.shippingLandmark || '');
  }, [customer]);

  useEffect(() => {
    if (initialPreset?.serviceType) {
      setServiceType(initialPreset.serviceType);
    }
    if (initialPreset?.product) {
      setObjectGoal(`Customised ${initialPreset.product.name}`);
      setDescription(initialPreset.product.description);
      setKnowsWeight(true);
      setEstimatedWeightGrams(String(initialPreset.product.defaultWeightGrams));
    }
  }, [initialPreset]);

  const selectedMaterial = useMemo(
    () => catalog.materials.find((m) => m.id === selectedMaterialId) || catalog.materials[0],
    [catalog.materials, selectedMaterialId],
  );

  const selectedColourObj = useMemo(
    () => catalog.colours.find((c) => c.name === selectedColour),
    [catalog.colours, selectedColour],
  );

  const parsedWeight = knowsWeight && estimatedWeightGrams ? Number(estimatedWeightGrams) : null;

  const printEstimate = useMemo(
    () =>
      calculatePrintEstimate({
        serviceType,
        knowsWeight,
        estimatedWeightGrams: parsedWeight,
        ratePerGram: selectedMaterial?.ratePerGram ?? 6,
        baseOrderPrice: catalog.settings.baseOrderPrice,
      }),
    [serviceType, knowsWeight, parsedWeight, selectedMaterial, catalog.settings.baseOrderPrice],
  );

  const shippingEstimate = useMemo(
    () =>
      calculateShipping({
        deliveryMethod,
        city: shippingCity || customerCity,
        state: shippingState,
        pincode: shippingPincode || customerPincode,
        subtotalForThreshold: printEstimate.subtotal,
        settings: {
          baseOrderPrice: catalog.settings.baseOrderPrice,
          puneShippingRate: catalog.settings.puneShippingRate,
          maharashtraShippingRate: catalog.settings.maharashtraShippingRate,
          otherStatesShippingRate: catalog.settings.otherStatesShippingRate,
          freeShippingThreshold: catalog.settings.freeShippingThreshold,
        },
        pincodeRules: catalog.pincodeRates,
      }),
    [
      deliveryMethod,
      shippingCity,
      customerCity,
      shippingState,
      shippingPincode,
      customerPincode,
      printEstimate.subtotal,
      catalog.settings,
      catalog.pincodeRates,
    ],
  );

  const estimatedTotal =
    printEstimate.subtotal !== null
      ? printEstimate.subtotal + shippingEstimate.shippingCharge
      : null;

  const acceptedExtensions =
    serviceType === 'print_file'
      ? '.stl,.3mf,.obj,.step,.stp,.ply'
      : '.jpg,.jpeg,.png,.webp,.pdf';

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(e.target.files || []);
    if (incoming.length === 0) return;
    setErrorMsg(null);
    const maxBytes = catalog.maxFileMb * 1024 * 1024;
    const valid: File[] = [];
    for (const file of incoming) {
      if (file.size > maxBytes) {
        setErrorMsg(`File "${file.name}" exceeds the ${catalog.maxFileMb} MB limit.`);
        continue;
      }
      valid.push(file);
    }
    setFiles((prev) => [...prev, ...valid].slice(0, 10));
    e.target.value = '';
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const validateStep = (targetStep: number): string | null => {
    if (step === 1 && targetStep > 1) {
      if (!customerName.trim() || !customerPhone.trim() || !customerEmail.trim()) {
        return 'Please enter your Full Name, Contact Number, and Email Address.';
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail.trim())) {
        return 'Please enter a valid Email Address.';
      }
    }
    if (step === 2 && targetStep > 2) {
      if (files.length === 0) {
        return serviceType === 'print_file'
          ? 'Please upload at least one 3D model file (STL, 3MF, OBJ, STEP, STP, or PLY).'
          : 'Please upload at least one reference photo (JPG, PNG, WEBP) or PDF.';
      }
      if (serviceType === 'photo_to_3d' && !objectGoal.trim()) {
        return 'Please describe what you want WEAVER to create.';
      }
    }
    if (step === 4 && targetStep > 4) {
      if (!selectedColourObj || !selectedColourObj.available) {
        return 'Please select an available filament colour.';
      }
    }
    if (step === 5 && targetStep > 5) {
      if (knowsWeight && (!parsedWeight || parsedWeight <= 0)) {
        return 'Please enter a valid estimated weight in grams, or choose "I do not know the weight".';
      }
      if (deliveryMethod === 'shipping') {
        if (
          !shippingAddress.trim() ||
          !shippingCity.trim() ||
          !shippingState.trim() ||
          !shippingPincode.trim()
        ) {
          return 'Please fill in Full Address, City, State, and PIN Code for shipping.';
        }
        if (!isValidIndianPincode(shippingPincode)) {
          return 'Please enter a valid 6-digit Indian PIN code.';
        }
        if (!shippingEstimate.serviceable) {
          return shippingEstimate.message;
        }
      }
    }
    return null;
  };

  const goToStep = (next: number) => {
    const err = validateStep(next);
    if (err) {
      setErrorMsg(err);
      return;
    }
    setErrorMsg(null);
    setStep(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmitOrder = async () => {
    setErrorMsg(null);
    for (let s = 2; s <= 6; s++) {
      // Check key validations
    }
    if (!customerName.trim() || !customerPhone.trim() || !customerEmail.trim()) {
      setErrorMsg('Customer Name, Phone, and Email are required.');
      setStep(1);
      return;
    }
    if (files.length === 0) {
      setErrorMsg('Please attach at least one 3D model or reference file.');
      setStep(2);
      return;
    }
    if (!confirmed) {
      setErrorMsg('Please confirm that your information and uploaded files are correct.');
      return;
    }

    const formData = new FormData();
    formData.append('customerName', customerName.trim());
    formData.append('customerPhone', customerPhone.trim());
    formData.append('customerEmail', customerEmail.trim());
    formData.append('customerCity', customerCity.trim());
    formData.append('customerPincode', customerPincode.trim());
    formData.append('serviceType', serviceType);
    formData.append('materialId', String(selectedMaterial?.id || 1));
    formData.append('colourName', selectedColour);
    formData.append('quantity', String(quantity));
    if (widthMm) formData.append('widthMm', widthMm);
    if (heightMm) formData.append('heightMm', heightMm);
    if (depthMm) formData.append('depthMm', depthMm);
    formData.append('preferredFinish', preferredFinish);
    formData.append('knowsWeight', String(knowsWeight));
    if (knowsWeight && estimatedWeightGrams) {
      formData.append('estimatedWeightGrams', estimatedWeightGrams);
    }
    formData.append('objectGoal', objectGoal.trim());
    formData.append(
      'description',
      [description.trim(), approxDimensions ? `Approx dimensions: ${approxDimensions}` : '']
        .filter(Boolean)
        .join(' · '),
    );
    formData.append('instructions', instructions.trim());
    formData.append('deliveryMethod', deliveryMethod);
    formData.append('shippingAddress', shippingAddress.trim());
    formData.append('shippingCity', shippingCity.trim());
    formData.append('shippingState', shippingState.trim());
    formData.append('shippingPincode', shippingPincode.trim());
    formData.append('shippingLandmark', shippingLandmark.trim());
    formData.append('confirmed', String(confirmed));

    for (const f of files) {
      formData.append('files', f);
    }

    setSubmitting(true);
    setUploadProgress(5);

    try {
      const response = await new Promise<CreatedOrderResponse>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/orders');
        xhr.withCredentials = true;
        xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
        if (customerToken) {
          xhr.setRequestHeader('Authorization', `Bearer ${customerToken}`);
        }
        xhr.upload.onprogress = (evt) => {
          if (evt.lengthComputable) {
            const pct = Math.min(95, Math.round((evt.loaded / evt.total) * 100));
            setUploadProgress(pct);
          }
        };
        xhr.onload = () => {
          try {
            const parsed = JSON.parse(xhr.responseText);
            if (xhr.status >= 200 && xhr.status < 300) {
              setUploadProgress(100);
              resolve(parsed);
            } else {
              reject(new Error(parsed.error || 'Order submission failed.'));
            }
          } catch {
            reject(new Error('Invalid server response during order submission.'));
          }
        };
        xhr.onerror = () => reject(new Error('Network error while uploading files.'));
        xhr.send(formData);
      });

      if (customer) {
        onProfileUpdated({
          ...customer,
          fullName: customerName.trim(),
          phone: customerPhone.trim(),
          city: customerCity.trim() || 'Pune',
          pincode: customerPincode.trim(),
          preferredDeliveryMethod: deliveryMethod,
          ...(deliveryMethod === 'shipping'
            ? {
                shippingAddress: shippingAddress.trim(),
                shippingCity: shippingCity.trim(),
                shippingState: shippingState.trim(),
                shippingPincode: shippingPincode.trim(),
                shippingLandmark: shippingLandmark.trim(),
              }
            : {}),
        });
      }

      setSubmittedOrder(response);
      onOrderCreated(response);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit order.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!customer) {
    return (
      <CustomerAuthGate
        mode="order_gate"
        onAuthenticated={onAuthenticated}
        onCancel={onCancelAuth}
      />
    );
  }

  if (submittedOrder) {
    const ord = submittedOrder.order;
    return (
      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-[#252525]/10 bg-white p-6 sm:p-10 shadow-sm">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#8CC9B5]/35 text-[#252525]">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-[#FF684A]">
                Order Request Submitted
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold text-[#252525] sm:text-3xl">
                Thank you! Your Order ID is{' '}
                <span className="font-mono text-[#FF684A]">{ord.orderCode}</span>
              </h1>
              <p className="mt-2 text-sm text-[#252525]/75">
                {ord.requiresManualQuote
                  ? 'Our Pune studio team has received your files and will review them to send your final quotation.'
                  : 'Your order and automatic estimate are logged. You can track live status or proceed to payment once confirmed.'}
              </p>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 rounded-2xl bg-[#F4EFE6] p-5 sm:grid-cols-2">
            <div>
              <div className="text-xs text-[#252525]/60">Service &amp; Material</div>
              <div className="mt-1 font-semibold text-[#252525]">
                {ord.serviceType === 'photo_to_3d' ? 'Photo to 3D Model' : 'Print My 3D File'} ·{' '}
                {ord.materialName} ({ord.colourName})
              </div>
            </div>
            <div>
              <div className="text-xs text-[#252525]/60">Estimated Total</div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#FF684A]">
                {ord.estimatedTotal !== null ? formatINR(ord.estimatedTotal) : 'Quotation Required'}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#252525]/60">Uploaded Files Saved Securely</div>
              <div className="mt-1 text-sm font-medium text-[#252525]">
                {submittedOrder.files.map((f) => f.originalName).join(', ')}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#252525]/60">Secure Tracking Verification</div>
              <div className="mt-1 font-mono text-xs text-[#252525]">
                Use Order ID <span className="font-bold">{ord.orderCode}</span> + your email or
                phone number
              </div>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => onTrackOrder(ord.orderCode, customerEmail)}
              className="rounded-xl bg-[#FF684A] px-6 py-3 text-sm font-semibold text-white hover:bg-[#e8573b] cursor-pointer"
            >
              Track Order &amp; Payment Status
            </button>
            <a
              href={`https://wa.me/919665082126?text=${encodeURIComponent(
                `Hi WEAVER! I just submitted order ${ord.orderCode}.`,
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl border border-[#252525]/20 px-6 py-3 text-sm font-semibold text-[#252525] hover:bg-[#F4EFE6]"
            >
              Message on WhatsApp
            </a>
            <a
              href={buildStudioEmailDraftUrl({
                subject: `Order ${ord.orderCode} — WEAVER 3D Printing`,
                body: `Hi WEAVER Studio,\n\nI just submitted order ${ord.orderCode} (${ord.materialName}, ${ord.colourName}).\n`,
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl border border-[#252525]/20 px-6 py-3 text-sm font-semibold text-[#252525] hover:bg-[#F4EFE6]"
            >
              Email WEAVER
            </a>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      {/* Header & Step Progress Indicator */}
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#FF684A]">
          Custom 3D Printing Order
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#252525] sm:text-4xl">
          Configure your custom print
        </h1>

        <nav aria-label="Order steps" className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {STEPS.map((s) => {
            const active = s.id === step;
            const done = s.id < step;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  if (s.id < step) setStep(s.id);
                  else goToStep(s.id);
                }}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'border-[#FF684A] bg-[#FF684A] text-white'
                    : done
                      ? 'border-[#8CC9B5] bg-[#8CC9B5]/25 text-[#252525]'
                      : 'border-[#252525]/10 bg-white text-[#252525]/65 hover:border-[#252525]/30'
                }`}
              >
                <span className="font-mono tabular-nums">0{s.id}</span>
                <span className="truncate">{s.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        {/* Main Form Column */}
        <div className="lg:col-span-8 rounded-3xl border border-[#252525]/10 bg-white p-6 sm:p-8 shadow-sm">
          {/* STEP 1: CUSTOMER DETAILS */}
          {step === 1 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#252525]">
                  Step 1 · Customer Details
                </h2>
                <p className="mt-1 text-sm text-[#252525]/70">
                  Pre-filled from your WEAVER account ({customer.email}). Any updates are automatically saved for your future logins.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="cust-name" className="block text-sm font-medium text-[#252525]">
                    Full Name <span className="text-[#FF684A]">*</span>
                  </label>
                  <input
                    id="cust-name"
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Aarav Kulkarni"
                    className="mt-1.5 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-4 py-3 text-sm text-[#252525] focus:border-[#FF684A] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="cust-phone" className="block text-sm font-medium text-[#252525]">
                    Contact Number (WhatsApp / Phone) <span className="text-[#FF684A]">*</span>
                  </label>
                  <input
                    id="cust-phone"
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="+91 98XXXXXXXX"
                    className="mt-1.5 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-4 py-3 text-sm text-[#252525] focus:border-[#FF684A] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="cust-email" className="block text-sm font-medium text-[#252525]">
                    Email Address <span className="text-[#FF684A]">*</span>
                  </label>
                  <input
                    id="cust-email"
                    type="email"
                    required
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="mt-1.5 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-4 py-3 text-sm text-[#252525] focus:border-[#FF684A] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="cust-city" className="block text-sm font-medium text-[#252525]">
                    City
                  </label>
                  <input
                    id="cust-city"
                    type="text"
                    value={customerCity}
                    onChange={(e) => setCustomerCity(e.target.value)}
                    placeholder="Pune"
                    className="mt-1.5 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-4 py-3 text-sm text-[#252525] focus:border-[#FF684A] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="cust-pin" className="block text-sm font-medium text-[#252525]">
                    PIN Code
                  </label>
                  <input
                    id="cust-pin"
                    type="text"
                    maxLength={6}
                    value={customerPincode}
                    onChange={(e) => setCustomerPincode(e.target.value)}
                    placeholder="411038"
                    className="mt-1.5 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-4 py-3 font-mono text-sm text-[#252525] focus:border-[#FF684A] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: SELECT SERVICE & UPLOAD FILES */}
          {step === 2 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#252525]">
                  Step 2 · Select Your Service
                </h2>
                <p className="mt-1 text-sm text-[#252525]/70">
                  Choose whether you already have a 3D model file or want us to create one from
                  reference photos.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    setServiceType('print_file');
                    setFiles([]);
                    setErrorMsg(null);
                  }}
                  className={`rounded-2xl border-2 p-5 text-left transition-all cursor-pointer ${
                    serviceType === 'print_file'
                      ? 'border-[#FF684A] bg-[#FF684A]/8'
                      : 'border-[#252525]/12 bg-[#F4EFE6]/40 hover:border-[#252525]/30'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFD166] text-[#252525]">
                      <FileBox className="h-5 w-5" />
                    </span>
                    {serviceType === 'print_file' && (
                      <span className="text-xs font-bold text-[#FF684A]">Selected</span>
                    )}
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold text-[#252525]">
                    PRINT MY 3D FILE
                  </h3>
                  <p className="mt-1.5 text-sm text-[#252525]/75">
                    Already have a 3D model? Upload your file and let WEAVER bring it to life.
                  </p>
                  <p className="mt-3 font-mono text-xs text-[#252525]/60">
                    STL · 3MF · OBJ · STEP · STP · PLY
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setServiceType('photo_to_3d');
                    setFiles([]);
                    setErrorMsg(null);
                  }}
                  className={`rounded-2xl border-2 p-5 text-left transition-all cursor-pointer ${
                    serviceType === 'photo_to_3d'
                      ? 'border-[#FF684A] bg-[#FF684A]/8'
                      : 'border-[#252525]/12 bg-[#F4EFE6]/40 hover:border-[#252525]/30'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#8CC9B5] text-[#252525]">
                      <ImageIcon className="h-5 w-5" />
                    </span>
                    {serviceType === 'photo_to_3d' && (
                      <span className="text-xs font-bold text-[#FF684A]">Selected</span>
                    )}
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold text-[#252525]">
                    PHOTO TO 3D PRINT
                  </h3>
                  <p className="mt-1.5 text-sm text-[#252525]/75">
                    Have a photo or reference image? Send it to us and we can help create a 3D
                    model.
                  </p>
                  <p className="mt-3 font-mono text-xs text-[#252525]/60">
                    JPG · JPEG · PNG · WEBP · PDF
                  </p>
                </button>
              </div>

              {serviceType === 'photo_to_3d' && (
                <div className="rounded-2xl border border-[#FFD166] bg-[#FFD166]/25 p-4 text-sm text-[#252525]">
                  <p className="font-semibold">
                    Photo-to-3D modelling requires additional design work. We will review your
                    reference images and send you a separate quotation.
                  </p>
                </div>
              )}

              {/* File Upload Dropzone */}
              <div>
                <label
                  htmlFor="order-file-input"
                  className="block text-sm font-semibold text-[#252525]"
                >
                  {serviceType === 'print_file'
                    ? 'Upload 3D Model Files (Multiple files supported)'
                    : 'Upload Reference Photos / Sketches from Multiple Angles'}
                </label>

                <label
                  htmlFor="order-file-input"
                  className="mt-2 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#252525]/25 bg-[#F4EFE6]/45 px-6 py-8 text-center transition-colors hover:border-[#FF684A] hover:bg-[#F4EFE6]"
                >
                  <Upload className="h-8 w-8 text-[#FF684A]" />
                  <span className="mt-3 text-sm font-semibold text-[#252525]">
                    Click to select files (max {catalog.maxFileMb} MB each)
                  </span>
                  <span className="mt-1 text-xs text-[#252525]/60">
                    Accepted: {acceptedExtensions.replaceAll(',', ' ')}
                  </span>
                  <input
                    id="order-file-input"
                    type="file"
                    multiple
                    accept={acceptedExtensions}
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>

                {files.length > 0 && (
                  <ul className="mt-4 space-y-2">
                    {files.map((f, idx) => (
                      <li
                        key={`${f.name}-${idx}`}
                        className="flex items-center justify-between rounded-xl border border-[#252525]/10 bg-[#F4EFE6]/50 px-4 py-2.5 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[#252525]">{f.name}</p>
                          <p className="font-mono text-xs text-[#252525]/60">
                            {(f.size / 1024).toFixed(1)} KB
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove ${f.name}`}
                          onClick={() => removeFile(idx)}
                          className="ml-3 rounded-lg p-1.5 text-[#252525]/60 hover:bg-white hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {serviceType === 'photo_to_3d' && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 border-t border-[#252525]/10 pt-5">
                  <div className="sm:col-span-2">
                    <label htmlFor="obj-goal" className="block text-sm font-medium text-[#252525]">
                      What do you want us to create? <span className="text-[#FF684A]">*</span>
                    </label>
                    <input
                      id="obj-goal"
                      type="text"
                      value={objectGoal}
                      onChange={(e) => setObjectGoal(e.target.value)}
                      placeholder="e.g. Custom miniature trophy, replacement handle bracket, pet figurine"
                      className="mt-1.5 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-4 py-3 text-sm focus:border-[#FF684A] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="obj-desc" className="block text-sm font-medium text-[#252525]">
                      Description of the object
                    </label>
                    <textarea
                      id="obj-desc"
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Describe shapes, surface details, mounting holes, or engravings..."
                      className="mt-1.5 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-4 py-3 text-sm focus:border-[#FF684A] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="obj-dims" className="block text-sm font-medium text-[#252525]">
                      Approximate dimensions
                    </label>
                    <input
                      id="obj-dims"
                      type="text"
                      value={approxDimensions}
                      onChange={(e) => setApproxDimensions(e.target.value)}
                      placeholder="e.g. 120mm × 80mm × 60mm"
                      className="mt-1.5 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-4 py-3 text-sm focus:border-[#FF684A] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="obj-qty" className="block text-sm font-medium text-[#252525]">
                      Number of pieces required
                    </label>
                    <input
                      id="obj-qty"
                      type="number"
                      min={1}
                      max={500}
                      value={quantity}
                      onChange={(e) => setQuantity(Math.max(1, Number(e.target.value || 1)))}
                      className="mt-1.5 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-4 py-3 font-mono text-sm focus:border-[#FF684A] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: SELECT MATERIAL */}
          {step === 3 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#252525]">
                  Step 3 · Select Material
                </h2>
                <p className="mt-1 text-sm text-[#252525]/70">
                  Choose the filament polymer best suited for your part&apos;s appearance and
                  strength.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {catalog.materials.map((mat) => {
                  const selected = mat.id === selectedMaterial?.id;
                  return (
                    <button
                      key={mat.id}
                      type="button"
                      onClick={() => setSelectedMaterialId(mat.id)}
                      className={`rounded-2xl border-2 p-5 text-left transition-all cursor-pointer ${
                        selected
                          ? 'border-[#FF684A] bg-[#FF684A]/8'
                          : 'border-[#252525]/12 bg-[#F4EFE6]/40 hover:border-[#252525]/30'
                      }`}
                    >
                      <div className="flex items-baseline justify-between">
                        <h3 className="font-display text-xl font-bold text-[#252525]">
                          {mat.name}
                        </h3>
                        <span className="font-mono text-base font-bold text-[#FF684A] tabular-nums">
                          ₹{mat.ratePerGram} / gram
                        </span>
                      </div>
                      <p className="mt-3 text-sm leading-relaxed text-[#252525]/75">
                        {mat.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 4: SELECT FILAMENT COLOUR */}
          {step === 4 && (
            <div className="space-y-6">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-2xl font-bold text-[#252525]">
                    Step 4 · Select Filament Colour
                  </h2>
                  <p className="mt-1 text-sm text-[#252525]/70">
                    Colour availability will be confirmed before printing.
                  </p>
                </div>
                {selectedColourObj && (
                  <div className="flex items-center gap-2.5 rounded-xl border border-[#252525]/15 bg-[#F4EFE6] px-4 py-2">
                    <span
                      className="h-5 w-5 rounded-full border border-black/20"
                      style={{
                        background: selectedColourObj.isTransparent
                          ? 'linear-gradient(135deg, #ffffff 35%, #d6dde3 100%)'
                          : selectedColourObj.hex,
                      }}
                    />
                    <span className="text-sm font-semibold text-[#252525]">
                      Selected: {selectedColourObj.name}
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 md:grid-cols-6">
                {catalog.colours.map((col) => {
                  const isSelected = col.name === selectedColour;
                  return (
                    <button
                      key={col.id}
                      type="button"
                      disabled={!col.available}
                      onClick={() => setSelectedColour(col.name)}
                      className={`group flex flex-col items-center rounded-2xl border p-3 text-center transition-all ${
                        !col.available
                          ? 'cursor-not-allowed border-dashed border-[#252525]/15 bg-neutral-100 opacity-55'
                          : isSelected
                            ? 'cursor-pointer border-[#FF684A] bg-[#FF684A]/10 ring-2 ring-[#FF684A]'
                            : 'cursor-pointer border-[#252525]/12 bg-white hover:border-[#252525]/35'
                      }`}
                    >
                      <span
                        className="relative flex h-11 w-11 items-center justify-center rounded-full border border-black/20 shadow-inner"
                        style={{
                          background: col.isTransparent
                            ? 'linear-gradient(135deg, #ffffff 35%, #cfd7df 100%)'
                            : col.hex,
                        }}
                      >
                        {isSelected && (
                          <Check
                            className={`h-5 w-5 ${
                              ['White', 'Cream', 'Yellow', 'Beige', 'Transparent / Natural'].includes(
                                col.name,
                              )
                                ? 'text-[#252525]'
                                : 'text-white'
                            }`}
                          />
                        )}
                      </span>
                      <span className="mt-2 text-xs font-medium text-[#252525] leading-tight">
                        {col.name}
                      </span>
                      {!col.available && (
                        <span className="mt-0.5 text-[11px] text-red-600">Out of stock</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 5: PRINT DETAILS & PICKUP/SHIPPING */}
          {step === 5 && (
            <div className="space-y-8">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#252525]">
                  Step 5 · Print Details &amp; Delivery
                </h2>
                <p className="mt-1 text-sm text-[#252525]/70">
                  Specify dimensions, quantity, weight estimate (if known), and pickup or shipping.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label htmlFor="print-qty" className="block text-sm font-medium text-[#252525]">
                    Quantity
                  </label>
                  <input
                    id="print-qty"
                    type="number"
                    min={1}
                    max={500}
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, Number(e.target.value || 1)))}
                    className="mt-1.5 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-4 py-2.5 font-mono text-sm focus:border-[#FF684A] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="dim-w" className="block text-sm font-medium text-[#252525]">
                    Width (mm)
                  </label>
                  <input
                    id="dim-w"
                    type="number"
                    min={1}
                    value={widthMm}
                    onChange={(e) => setWidthMm(e.target.value)}
                    placeholder="e.g. 80"
                    className="mt-1.5 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-4 py-2.5 font-mono text-sm focus:border-[#FF684A] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="dim-h" className="block text-sm font-medium text-[#252525]">
                    Height (mm)
                  </label>
                  <input
                    id="dim-h"
                    type="number"
                    min={1}
                    value={heightMm}
                    onChange={(e) => setHeightMm(e.target.value)}
                    placeholder="e.g. 120"
                    className="mt-1.5 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-4 py-2.5 font-mono text-sm focus:border-[#FF684A] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="dim-d" className="block text-sm font-medium text-[#252525]">
                    Depth (mm)
                  </label>
                  <input
                    id="dim-d"
                    type="number"
                    min={1}
                    value={depthMm}
                    onChange={(e) => setDepthMm(e.target.value)}
                    placeholder="e.g. 80"
                    className="mt-1.5 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-4 py-2.5 font-mono text-sm focus:border-[#FF684A] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="finish-sel" className="block text-sm font-medium text-[#252525]">
                    Preferred Finish
                  </label>
                  <select
                    id="finish-sel"
                    value={preferredFinish}
                    onChange={(e) => setPreferredFinish(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-4 py-3 text-sm focus:border-[#FF684A] focus:bg-white focus:outline-none"
                  >
                    <option value="Standard Matte">Standard Matte (0.20mm)</option>
                    <option value="Fine Detail">Fine Detail (0.12mm)</option>
                    <option value="Functional Strong">Functional Strong (High Infill)</option>
                    <option value="Smooth Sanded">Post-Processed / Lightly Sanded</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="print-notes" className="block text-sm font-medium text-[#252525]">
                    Additional Instructions
                  </label>
                  <input
                    id="print-notes"
                    type="text"
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    placeholder="Infill preference, orientation, tolerances..."
                    className="mt-1.5 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-4 py-3 text-sm focus:border-[#FF684A] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {/* Weight Knowledge Toggle */}
              {serviceType === 'print_file' && (
                <div className="rounded-2xl border border-[#252525]/12 bg-[#F4EFE6]/60 p-5 space-y-4">
                  <p className="text-sm font-semibold text-[#252525]">
                    Do you already know the total estimated print weight from your slicer?
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => setKnowsWeight(true)}
                      className={`rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer ${
                        knowsWeight
                          ? 'bg-[#252525] text-white'
                          : 'border border-[#252525]/20 bg-white text-[#252525]'
                      }`}
                    >
                      Yes, enter weight in grams
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setKnowsWeight(false);
                        setEstimatedWeightGrams('');
                      }}
                      className={`rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer ${
                        !knowsWeight
                          ? 'bg-[#252525] text-white'
                          : 'border border-[#252525]/20 bg-white text-[#252525]'
                      }`}
                    >
                      No, submit file for quotation
                    </button>
                  </div>

                  {knowsWeight ? (
                    <div className="max-w-xs">
                      <label
                        htmlFor="weight-grams"
                        className="block text-xs font-medium text-[#252525]/80"
                      >
                        Total Estimated Weight Across All {quantity} Piece(s) in Grams
                      </label>
                      <input
                        id="weight-grams"
                        type="number"
                        min={1}
                        value={estimatedWeightGrams}
                        onChange={(e) => setEstimatedWeightGrams(e.target.value)}
                        placeholder="e.g. 50"
                        className="mt-1.5 w-full rounded-xl border border-[#252525]/20 bg-white px-4 py-2.5 font-mono text-sm focus:border-[#FF684A] focus:outline-none"
                      />
                    </div>
                  ) : (
                    <p className="text-xs text-[#252525]/70">
                      No problem—WEAVER will slice your uploaded file and send an exact quotation
                      before printing.
                    </p>
                  )}
                </div>
              )}

              {/* Pickup & Shipping Options */}
              <div className="space-y-4 border-t border-[#252525]/10 pt-6">
                <h3 className="font-display text-lg font-bold text-[#252525]">
                  Pickup or Shipping
                </h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setDeliveryMethod('pickup')}
                    className={`rounded-2xl border-2 p-4 text-left cursor-pointer ${
                      deliveryMethod === 'pickup'
                        ? 'border-[#FF684A] bg-[#FF684A]/8'
                        : 'border-[#252525]/12 bg-[#F4EFE6]/30'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-display text-base font-bold text-[#252525]">
                      <MapPin className="h-4 w-4 text-[#FF684A]" />
                      OPTION A · Local Pickup (Free)
                    </div>
                    <p className="mt-1.5 text-xs text-[#252525]/75">
                      Collect your order from WEAVER in Pune.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeliveryMethod('shipping')}
                    className={`rounded-2xl border-2 p-4 text-left cursor-pointer ${
                      deliveryMethod === 'shipping'
                        ? 'border-[#FF684A] bg-[#FF684A]/8'
                        : 'border-[#252525]/12 bg-[#F4EFE6]/30'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-display text-base font-bold text-[#252525]">
                      <Truck className="h-4 w-4 text-[#FF684A]" />
                      OPTION B · Shipping Across India
                    </div>
                    <p className="mt-1.5 text-xs text-[#252525]/75">
                      Calculate delivery estimate by PIN code &amp; state.
                    </p>
                  </button>
                </div>

                {deliveryMethod === 'pickup' ? (
                  <div className="rounded-2xl border border-[#8CC9B5] bg-[#8CC9B5]/20 p-4 text-sm text-[#252525] space-y-1">
                    <p className="font-semibold">Collect your order from WEAVER in Pune.</p>
                    <p className="text-xs text-[#252525]/80">{catalog.settings.pickupAddress}</p>
                    <p className="text-xs text-[#252525]/75">
                      {catalog.settings.pickupInstructions}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[#252525]/12 bg-[#F4EFE6]/40 p-5 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label htmlFor="ship-addr" className="block text-xs font-medium text-[#252525]">
                        Full Address *
                      </label>
                      <input
                        id="ship-addr"
                        type="text"
                        value={shippingAddress}
                        onChange={(e) => setShippingAddress(e.target.value)}
                        placeholder="Flat / House No., Building, Street"
                        className="mt-1 w-full rounded-xl border border-[#252525]/15 bg-white px-4 py-2.5 text-sm focus:border-[#FF684A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="ship-city" className="block text-xs font-medium text-[#252525]">
                        City *
                      </label>
                      <input
                        id="ship-city"
                        type="text"
                        value={shippingCity}
                        onChange={(e) => setShippingCity(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#252525]/15 bg-white px-4 py-2.5 text-sm focus:border-[#FF684A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="ship-state" className="block text-xs font-medium text-[#252525]">
                        State *
                      </label>
                      <input
                        id="ship-state"
                        type="text"
                        value={shippingState}
                        onChange={(e) => setShippingState(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#252525]/15 bg-white px-4 py-2.5 text-sm focus:border-[#FF684A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="ship-pin" className="block text-xs font-medium text-[#252525]">
                        PIN Code *
                      </label>
                      <input
                        id="ship-pin"
                        type="text"
                        maxLength={6}
                        value={shippingPincode}
                        onChange={(e) => setShippingPincode(e.target.value)}
                        placeholder="411001"
                        className="mt-1 w-full rounded-xl border border-[#252525]/15 bg-white px-4 py-2.5 font-mono text-sm focus:border-[#FF684A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="ship-land" className="block text-xs font-medium text-[#252525]">
                        Landmark (Optional)
                      </label>
                      <input
                        id="ship-land"
                        type="text"
                        value={shippingLandmark}
                        onChange={(e) => setShippingLandmark(e.target.value)}
                        placeholder="Near Metro Station"
                        className="mt-1 w-full rounded-xl border border-[#252525]/15 bg-white px-4 py-2.5 text-sm focus:border-[#FF684A] focus:outline-none"
                      />
                    </div>

                    <div
                      className={`sm:col-span-2 rounded-xl px-4 py-3 text-xs font-medium ${
                        shippingEstimate.serviceable
                          ? 'bg-white text-[#252525]'
                          : 'bg-red-50 text-red-800 border border-red-200'
                      }`}
                    >
                      {shippingEstimate.message}
                      {!shippingEstimate.serviceable && isValidIndianPincode(shippingPincode) && (
                        <a
                          href="https://wa.me/919665082126"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ml-2 font-bold underline"
                        >
                          Contact WEAVER →
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 6: COMPLETE ORDER SUMMARY & SUBMIT */}
          {step === 6 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#252525]">
                  Step 6 · Order Summary &amp; Submission
                </h2>
                <p className="mt-1 text-sm text-[#252525]/70">
                  Review your selections before submitting. Payment is collected securely after
                  quotation confirmation.
                </p>
              </div>

              <div className="divide-y divide-[#252525]/10 rounded-2xl border border-[#252525]/10 bg-[#F4EFE6]/45 text-sm">
                <div className="flex justify-between p-4">
                  <span className="text-[#252525]/70">Customer</span>
                  <span className="text-right font-medium text-[#252525]">
                    {customerName} · {customerPhone} · {customerEmail}
                  </span>
                </div>
                <div className="flex justify-between p-4">
                  <span className="text-[#252525]/70">Service Selected</span>
                  <span className="font-medium text-[#252525]">
                    {serviceType === 'photo_to_3d' ? 'Photo to 3D Model Creation' : 'Print My 3D File'}
                  </span>
                </div>
                <div className="flex justify-between p-4">
                  <span className="text-[#252525]/70">Uploaded Files</span>
                  <span className="text-right font-medium text-[#252525]">
                    {files.map((f) => f.name).join(', ')}
                  </span>
                </div>
                <div className="flex justify-between p-4">
                  <span className="text-[#252525]/70">Material &amp; Colour</span>
                  <span className="font-medium text-[#252525]">
                    {selectedMaterial?.name} (₹{selectedMaterial?.ratePerGram}/g) · {selectedColour}
                  </span>
                </div>
                <div className="flex justify-between p-4">
                  <span className="text-[#252525]/70">Quantity &amp; Weight</span>
                  <span className="font-mono font-medium tabular-nums text-[#252525]">
                    {quantity} pcs ·{' '}
                    {parsedWeight ? `${parsedWeight} g` : 'Quotation Required'}
                  </span>
                </div>
                <div className="flex justify-between p-4">
                  <span className="text-[#252525]/70">Printing Price</span>
                  <span className="font-mono font-semibold tabular-nums text-[#252525]">
                    {printEstimate.subtotal !== null
                      ? formatINR(printEstimate.subtotal)
                      : 'Quotation Required'}
                  </span>
                </div>
                {serviceType === 'photo_to_3d' && (
                  <div className="flex justify-between p-4">
                    <span className="text-[#252525]/70">Design Charges</span>
                    <span className="font-medium text-[#FF684A]">Separate Quotation</span>
                  </div>
                )}
                <div className="flex justify-between p-4">
                  <span className="text-[#252525]/70">
                    Delivery ({deliveryMethod === 'pickup' ? 'Pune Studio Pickup' : shippingEstimate.zoneLabel})
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-[#252525]">
                    {deliveryMethod === 'pickup' ? '₹0' : formatINR(shippingEstimate.shippingCharge)}
                  </span>
                </div>
                <div className="flex justify-between bg-[#252525] p-4 text-white rounded-b-2xl">
                  <span className="font-semibold">Total Estimated Order Value</span>
                  <span className="font-mono text-lg font-bold tabular-nums text-[#FFD166]">
                    {estimatedTotal !== null ? formatINR(estimatedTotal) : 'Quotation Required'}
                  </span>
                </div>
              </div>

              <label className="flex items-start gap-3 rounded-xl border border-[#252525]/15 bg-white p-4 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[#FF684A]"
                />
                <span className="text-[#252525]">
                  I confirm that the information and uploaded files are correct.
                </span>
              </label>

              {submitting && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-medium text-[#252525]">
                    <span>Uploading files securely to WEAVER storage...</span>
                    <span className="font-mono tabular-nums">{uploadProgress}%</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F4EFE6]">
                    <div
                      className="h-full bg-[#FF684A] transition-all duration-200"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Step Navigation Footer */}
          <div className="mt-8 flex items-center justify-between border-t border-[#252525]/10 pt-6">
            <button
              type="button"
              disabled={step === 1 || submitting}
              onClick={() => goToStep(step - 1)}
              className="rounded-xl border border-[#252525]/20 px-5 py-2.5 text-sm font-semibold text-[#252525] disabled:opacity-40 hover:bg-[#F4EFE6] cursor-pointer"
            >
              Back
            </button>

            {step < 6 ? (
              <button
                type="button"
                onClick={() => goToStep(step + 1)}
                className="rounded-xl bg-[#252525] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#FF684A] transition-colors cursor-pointer"
              >
                Continue
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting || !confirmed}
                onClick={handleSubmitOrder}
                className="rounded-xl bg-[#FF684A] px-7 py-3 text-sm font-semibold text-white hover:bg-[#e8573b] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {submitting ? 'Submitting Order...' : 'SUBMIT ORDER REQUEST'}
              </button>
            )}
          </div>
        </div>

        {/* Sticky Live Price Summary Card */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24 rounded-3xl border border-[#252525]/10 bg-[#252525] p-6 text-white shadow-sm">
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <div>
              <p className="text-xs font-medium text-[#FFD166]">Live Price Estimate</p>
              <h3 className="font-display text-lg font-bold">WEAVER Calculator</h3>
            </div>
            <span className="font-mono text-xs text-white/60">INR (₹)</span>
          </div>

          <div className="mt-5 space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-white/70">Service</span>
              <span className="font-medium">
                {serviceType === 'photo_to_3d' ? 'Photo to 3D' : '3D File Print'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-white/70">Material</span>
              <span className="font-medium">
                {selectedMaterial?.name} (₹{selectedMaterial?.ratePerGram}/g)
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-white/70">Colour</span>
              <span className="flex items-center gap-2 font-medium">
                <span
                  className="h-3.5 w-3.5 rounded-full border border-white/30"
                  style={{ background: selectedColourObj?.hex || '#FF684A' }}
                />
                {selectedColour}
              </span>
            </div>
            <div className="flex justify-between border-t border-white/10 pt-3">
              <span className="text-white/70">Base Order Price</span>
              <span className="font-mono tabular-nums">₹{catalog.settings.baseOrderPrice}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-white/70">
                Printing Charge {parsedWeight ? `(${parsedWeight}g × ₹${selectedMaterial?.ratePerGram})` : ''}
              </span>
              <span className="font-mono tabular-nums">
                {printEstimate.printingPrice !== null
                  ? formatINR(printEstimate.printingPrice)
                  : 'Pending weight'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-white/70">Shipping ({deliveryMethod === 'pickup' ? 'Pickup' : 'Courier'})</span>
              <span className="font-mono tabular-nums">
                {deliveryMethod === 'pickup'
                  ? '₹0'
                  : shippingEstimate.serviceable
                    ? formatINR(shippingEstimate.shippingCharge)
                    : 'Check PIN'}
              </span>
            </div>
          </div>

          <div className="mt-5 rounded-2xl bg-white/10 p-4">
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-white/75">Estimated Total</span>
              <span className="font-mono text-2xl font-bold tabular-nums text-[#FFD166]">
                {estimatedTotal !== null ? formatINR(estimatedTotal) : 'Quotation Required'}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-white/65">
              Minimum order price is ₹100. Final prices may adjust after slicer verification for
              supports, print time, or finishing.
            </p>
          </div>
        </aside>
      </div>
    </main>
  );
}

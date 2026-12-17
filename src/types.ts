export interface AppSettings {
  id: number;
  baseOrderPrice: number;
  puneShippingRate: number;
  maharashtraShippingRate: number;
  otherStatesShippingRate: number;
  freeShippingThreshold: number | null;
  advancePaymentEnabled: boolean;
  advancePaymentPercent: number;
  pickupAddress: string;
  pickupInstructions: string;
}

export interface MaterialItem {
  id: number;
  slug: string;
  name: string;
  ratePerGram: number;
  description: string;
  active: boolean;
  sortOrder: number;
}

export interface FilamentColourItem {
  id: number;
  name: string;
  hex: string;
  isTransparent: boolean;
  available: boolean;
  sortOrder: number;
}

export interface PincodeRateItem {
  id: number;
  pincode: string;
  city: string;
  state: string;
  rate: number;
  serviceable: boolean;
  note: string;
}

export interface ProductItem {
  id: number;
  name: string;
  category: string;
  description: string;
  basePrice: number;
  defaultWeightGrams: number;
  imageUrl: string;
  active: boolean;
}

export interface CatalogData {
  settings: AppSettings;
  materials: MaterialItem[];
  colours: FilamentColourItem[];
  pincodeRates: PincodeRateItem[];
  products: ProductItem[];
  razorpayConfigured: boolean;
  razorpayKeyId: string | null;
  maxFileMb: number;
}

export interface OrderFileMeta {
  id: number;
  originalName: string;
  mimeType?: string;
  sizeBytes: number;
  fileKind: string;
  retentionUntil?: string;
}

export interface OrderHistoryItem {
  status: string;
  note: string;
  createdAt: string;
}

export interface NotificationAttempt {
  channel: 'whatsapp' | 'email';
  status: 'sent' | 'not_configured' | 'failed';
  detail: string;
  timestamp: string;
}

export interface CreatedOrderResponse {
  order: {
    orderCode: string;
    trackingToken: string;
    serviceType: 'print_file' | 'photo_to_3d';
    materialName: string;
    colourName: string;
    colourHex: string;
    quantity: number;
    estimatedWeightGrams: number | null;
    deliveryMethod: 'pickup' | 'shipping';
    basePrice: number;
    printingPrice: number | null;
    shippingCharge: number;
    estimatedTotal: number | null;
    finalPrice: number | null;
    requiresManualQuote: boolean;
    status: string;
    paymentStatus: string;
    createdAt: string;
  };
  files: OrderFileMeta[];
  notifications: NotificationAttempt[];
  whatsappOrderText?: string;
  trackedOrder?: TrackedOrderResponse;
}

export interface TrackedOrderResponse {
  order: {
    orderCode: string;
    customerName: string;
    serviceType: string;
    materialName: string;
    colourName: string;
    colourHex: string;
    quantity: number;
    preferredFinish: string;
    estimatedWeightGrams: number | null;
    deliveryMethod: string;
    shippingCity: string;
    shippingState: string;
    shippingPincode: string;
    basePrice: number;
    printingPrice: number | null;
    designCharge: number;
    shippingCharge: number;
    estimatedTotal: number | null;
    finalPrice: number | null;
    requiresManualQuote: boolean;
    status: string;
    paymentStatus: string;
    paymentMode: string;
    paidAmount: number;
    paymentLinkUrl: string | null;
    createdAt: string;
    updatedAt: string;
  };
  files: OrderFileMeta[];
  history: OrderHistoryItem[];
  advancePaymentEnabled: boolean;
  advancePaymentPercent: number;
  razorpayConfigured: boolean;
  razorpayKeyId: string | null;
}

export interface AdminOrder {
  id: number;
  orderCode: string;
  trackingToken: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  customerCity: string;
  customerPincode: string;
  serviceType: string;
  materialName: string;
  ratePerGram: number;
  colourName: string;
  colourHex: string;
  quantity: number;
  widthMm: number | null;
  heightMm: number | null;
  depthMm: number | null;
  preferredFinish: string;
  knowsWeight: boolean;
  estimatedWeightGrams: number | null;
  objectGoal: string;
  description: string;
  instructions: string;
  deliveryMethod: string;
  shippingAddress: string;
  shippingCity: string;
  shippingState: string;
  shippingPincode: string;
  shippingLandmark: string;
  basePrice: number;
  printingPrice: number | null;
  designCharge: number;
  shippingCharge: number;
  estimatedTotal: number | null;
  finalPrice: number | null;
  requiresManualQuote: boolean;
  status: string;
  paymentStatus: string;
  paymentMode: string;
  paidAmount: number;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  paymentLinkUrl: string | null;
  internalNotes: string;
  createdAt: string;
  updatedAt: string;
  files: OrderFileMeta[];
  history: OrderHistoryItem[];
  notifications: NotificationAttempt[];
}

export interface IntegrationConfigStatus {
  whatsapp: { configured: boolean; target: string; requiredEnv: string[] };
  email: { configured: boolean; target: string; requiredEnv: string[] };
  razorpay: { configured: boolean; requiredEnv: string[] };
}

export interface CustomerProfile {
  id: number;
  email: string;
  fullName: string;
  phone: string;
  city: string;
  pincode: string;
  shippingAddress: string;
  shippingCity: string;
  shippingState: string;
  shippingPincode: string;
  shippingLandmark: string;
  preferredDeliveryMethod: 'pickup' | 'shipping';
  createdAt: string;
}

export interface CustomerOrderSummary {
  orderCode: string;
  trackingToken: string;
  serviceType: string;
  materialName: string;
  colourName: string;
  colourHex: string;
  quantity: number;
  deliveryMethod: string;
  estimatedTotal: number | null;
  finalPrice: number | null;
  requiresManualQuote: boolean;
  status: string;
  paymentStatus: string;
  paidAmount: number;
  createdAt: string;
  updatedAt: string;
  files: OrderFileMeta[];
}

export interface CustomerAuthResponse {
  token: string;
  customer: CustomerProfile;
}

export type AppView = 'home' | 'order' | 'track' | 'account' | 'auth' | 'privacy' | 'terms';

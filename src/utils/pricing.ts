export const ORDER_STATUSES = [
  'New Request',
  'Under Review',
  'Quotation Sent',
  'Awaiting Payment',
  'Payment Received',
  'Printing',
  'Quality Check',
  'Ready for Pickup',
  'Shipped',
  'Completed',
  'Cancelled',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const TRACKING_TIMELINE_STEPS = [
  'Order Received',
  'Under Review',
  'Quotation Sent',
  'Payment Received',
  'Printing',
  'Quality Check',
  'Ready / Shipped',
  'Completed',
] as const;

export interface PricingSettings {
  baseOrderPrice: number;
  puneShippingRate: number;
  maharashtraShippingRate: number;
  otherStatesShippingRate: number;
  freeShippingThreshold: number | null;
}

export interface PincodeRule {
  pincode: string;
  city?: string;
  state?: string;
  rate: number;
  serviceable: boolean;
  note?: string;
}

export interface PrintEstimateInput {
  serviceType: 'print_file' | 'photo_to_3d';
  knowsWeight: boolean;
  estimatedWeightGrams: number | null;
  ratePerGram: number;
  baseOrderPrice: number;
  designCharge?: number;
}

export interface PrintEstimateResult {
  requiresManualQuote: boolean;
  basePrice: number;
  printingPrice: number | null;
  designCharge: number;
  subtotal: number | null;
  label: string;
}

export interface ShippingCalculationInput {
  deliveryMethod: 'pickup' | 'shipping';
  city: string;
  state: string;
  pincode: string;
  subtotalForThreshold: number | null;
  settings: PricingSettings;
  pincodeRules: PincodeRule[];
}

export interface ShippingCalculationResult {
  serviceable: boolean;
  shippingCharge: number;
  freeShippingApplied: boolean;
  zoneLabel: string;
  message: string;
}

export function calculatePrintEstimate(input: PrintEstimateInput): PrintEstimateResult {
  const basePrice = Math.max(100, Math.round(input.baseOrderPrice || 100));
  const designCharge = Math.max(0, Math.round(input.designCharge || 0));

  if (input.serviceType === 'photo_to_3d') {
    return {
      requiresManualQuote: true,
      basePrice,
      printingPrice: null,
      designCharge,
      subtotal: null,
      label: 'Quotation Required',
    };
  }

  if (!input.knowsWeight || !input.estimatedWeightGrams || input.estimatedWeightGrams <= 0) {
    return {
      requiresManualQuote: true,
      basePrice,
      printingPrice: null,
      designCharge,
      subtotal: null,
      label: 'Quotation Required',
    };
  }

  const weight = Math.round(input.estimatedWeightGrams);
  const printingPrice = Math.max(0, Math.round(weight * input.ratePerGram));
  const subtotal = Math.max(100, basePrice + printingPrice + designCharge);

  return {
    requiresManualQuote: false,
    basePrice,
    printingPrice,
    designCharge,
    subtotal,
    label: `₹${subtotal.toLocaleString('en-IN')}`,
  };
}

export function isValidIndianPincode(pincode: string): boolean {
  return /^[1-9][0-9]{5}$/.test(pincode.trim());
}

export function calculateShipping(input: ShippingCalculationInput): ShippingCalculationResult {
  if (input.deliveryMethod === 'pickup') {
    return {
      serviceable: true,
      shippingCharge: 0,
      freeShippingApplied: false,
      zoneLabel: 'Pune Studio Pickup',
      message: 'Collect your order from WEAVER in Pune.',
    };
  }

  const pin = input.pincode.trim();
  const city = input.city.trim().toLowerCase();
  const state = input.state.trim().toLowerCase();

  if (!isValidIndianPincode(pin)) {
    return {
      serviceable: false,
      shippingCharge: 0,
      freeShippingApplied: false,
      zoneLabel: 'Invalid PIN Code',
      message: 'Enter a valid 6-digit Indian PIN code to calculate shipping.',
    };
  }

  const specificRule = input.pincodeRules.find((r) => r.pincode.trim() === pin);
  if (specificRule) {
    if (!specificRule.serviceable) {
      return {
        serviceable: false,
        shippingCharge: 0,
        freeShippingApplied: false,
        zoneLabel: 'Unserviceable PIN Code',
        message:
          specificRule.note ||
          `PIN code ${pin} is currently not serviceable via standard courier. Contact WEAVER on WhatsApp (+91 9665082126) for special delivery.`,
      };
    }

    const freeThreshold = input.settings.freeShippingThreshold;
    if (
      freeThreshold &&
      freeThreshold > 0 &&
      input.subtotalForThreshold !== null &&
      input.subtotalForThreshold >= freeThreshold
    ) {
      return {
        serviceable: true,
        shippingCharge: 0,
        freeShippingApplied: true,
        zoneLabel: `PIN ${pin} · Free Shipping`,
        message: `Free shipping unlocked on orders above ₹${freeThreshold.toLocaleString('en-IN')}.`,
      };
    }

    return {
      serviceable: true,
      shippingCharge: specificRule.rate,
      freeShippingApplied: false,
      zoneLabel: `PIN ${pin} Custom Rate`,
      message: specificRule.note || `Estimated shipping for PIN ${pin} is ₹${specificRule.rate}.`,
    };
  }

  let zoneLabel = 'Other Indian States';
  let baseRate = input.settings.otherStatesShippingRate;

  const isPunePin = pin.startsWith('411') || pin.startsWith('412');
  const isPuneCity = city.includes('pune') || city.includes('pimpri') || city.includes('chinchwad');
  const isMaharashtraPin =
    pin.startsWith('40') ||
    pin.startsWith('41') ||
    pin.startsWith('42') ||
    pin.startsWith('43') ||
    pin.startsWith('44');
  const isMaharashtraState = state.includes('maharashtra');

  if (isPunePin || isPuneCity) {
    zoneLabel = 'Pune Local Delivery';
    baseRate = input.settings.puneShippingRate;
  } else if (isMaharashtraPin || isMaharashtraState) {
    zoneLabel = 'Maharashtra Shipping';
    baseRate = input.settings.maharashtraShippingRate;
  }

  const freeThreshold = input.settings.freeShippingThreshold;
  if (
    freeThreshold &&
    freeThreshold > 0 &&
    input.subtotalForThreshold !== null &&
    input.subtotalForThreshold >= freeThreshold
  ) {
    return {
      serviceable: true,
      shippingCharge: 0,
      freeShippingApplied: true,
      zoneLabel: `${zoneLabel} · Free`,
      message: `Free shipping applied (order value meets ₹${freeThreshold.toLocaleString('en-IN')} threshold).`,
    };
  }

  return {
    serviceable: true,
    shippingCharge: baseRate,
    freeShippingApplied: false,
    zoneLabel,
    message: `Estimated ${zoneLabel.toLowerCase()} charge: ₹${baseRate}. Shipping rate confirmed before dispatch.`,
  };
}

export function mapOrderStatusToTimelineIndex(status: string): number {
  switch (status) {
    case 'New Request':
      return 0;
    case 'Under Review':
      return 1;
    case 'Quotation Sent':
    case 'Awaiting Payment':
      return 2;
    case 'Payment Received':
      return 3;
    case 'Printing':
      return 4;
    case 'Quality Check':
      return 5;
    case 'Ready for Pickup':
    case 'Shipped':
      return 6;
    case 'Completed':
      return 7;
    default:
      return 0;
  }
}

export function formatINR(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return 'Quotation Required';
  }
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

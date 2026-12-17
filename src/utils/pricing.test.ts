import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePrintEstimate,
  calculateShipping,
  isValidIndianPincode,
  mapOrderStatusToTimelineIndex,
} from './pricing';

const defaultSettings = {
  baseOrderPrice: 100,
  puneShippingRate: 80,
  maharashtraShippingRate: 150,
  otherStatesShippingRate: 220,
  freeShippingThreshold: 1500,
};

test('calculatePrintEstimate matches WEAVER example (100 + 50g * 6 = 400)', () => {
  const result = calculatePrintEstimate({
    serviceType: 'print_file',
    knowsWeight: true,
    estimatedWeightGrams: 50,
    ratePerGram: 6,
    baseOrderPrice: 100,
  });

  assert.equal(result.requiresManualQuote, false);
  assert.equal(result.basePrice, 100);
  assert.equal(result.printingPrice, 300);
  assert.equal(result.subtotal, 400);
  assert.equal(result.label, '₹400');
});

test('calculatePrintEstimate enforces ₹100 minimum base price', () => {
  const result = calculatePrintEstimate({
    serviceType: 'print_file',
    knowsWeight: true,
    estimatedWeightGrams: 10,
    ratePerGram: 6,
    baseOrderPrice: 50,
  });

  assert.equal(result.basePrice, 100);
  assert.equal(result.subtotal, 160);
});

test('calculatePrintEstimate requires manual quotation when weight unknown or photo_to_3d', () => {
  const unknownWeight = calculatePrintEstimate({
    serviceType: 'print_file',
    knowsWeight: false,
    estimatedWeightGrams: null,
    ratePerGram: 6,
    baseOrderPrice: 100,
  });
  assert.equal(unknownWeight.requiresManualQuote, true);
  assert.equal(unknownWeight.label, 'Quotation Required');

  const photoTo3d = calculatePrintEstimate({
    serviceType: 'photo_to_3d',
    knowsWeight: true,
    estimatedWeightGrams: 120,
    ratePerGram: 6,
    baseOrderPrice: 100,
  });
  assert.equal(photoTo3d.requiresManualQuote, true);
  assert.equal(photoTo3d.subtotal, null);
});

test('calculateShipping computes Pune, Maharashtra, Other States, PIN overrides, and unserviceable PINs', () => {
  const pickup = calculateShipping({
    deliveryMethod: 'pickup',
    city: 'Pune',
    state: 'Maharashtra',
    pincode: '411038',
    subtotalForThreshold: 400,
    settings: defaultSettings,
    pincodeRules: [],
  });
  assert.equal(pickup.shippingCharge, 0);
  assert.equal(pickup.serviceable, true);

  const puneShipping = calculateShipping({
    deliveryMethod: 'shipping',
    city: 'Pune',
    state: 'Maharashtra',
    pincode: '411004',
    subtotalForThreshold: 400,
    settings: defaultSettings,
    pincodeRules: [],
  });
  assert.equal(puneShipping.shippingCharge, 80);
  assert.equal(puneShipping.zoneLabel, 'Pune Local Delivery');

  const mhShipping = calculateShipping({
    deliveryMethod: 'shipping',
    city: 'Nashik',
    state: 'Maharashtra',
    pincode: '422001',
    subtotalForThreshold: 400,
    settings: defaultSettings,
    pincodeRules: [],
  });
  assert.equal(mhShipping.shippingCharge, 150);

  const otherState = calculateShipping({
    deliveryMethod: 'shipping',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560001',
    subtotalForThreshold: 400,
    settings: defaultSettings,
    pincodeRules: [],
  });
  assert.equal(otherState.shippingCharge, 220);

  const freeShipping = calculateShipping({
    deliveryMethod: 'shipping',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560001',
    subtotalForThreshold: 1600,
    settings: defaultSettings,
    pincodeRules: [],
  });
  assert.equal(freeShipping.shippingCharge, 0);
  assert.equal(freeShipping.freeShippingApplied, true);

  const unserviceable = calculateShipping({
    deliveryMethod: 'shipping',
    city: 'Remote',
    state: 'Ladakh',
    pincode: '194101',
    subtotalForThreshold: 400,
    settings: defaultSettings,
    pincodeRules: [{ pincode: '194101', rate: 0, serviceable: false }],
  });
  assert.equal(unserviceable.serviceable, false);
});

test('PIN validation & timeline index mapping work accurately', () => {
  assert.equal(isValidIndianPincode('411038'), true);
  assert.equal(isValidIndianPincode('011038'), false);
  assert.equal(isValidIndianPincode('4110'), false);
  assert.equal(mapOrderStatusToTimelineIndex('New Request'), 0);
  assert.equal(mapOrderStatusToTimelineIndex('Printing'), 4);
  assert.equal(mapOrderStatusToTimelineIndex('Completed'), 7);
});

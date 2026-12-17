import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatWhatsAppOrderText,
  getIntegrationConfigStatus,
  parseEmailRecipients,
} from './notifications';

test('parseEmailRecipients handles single and comma-separated email addresses', () => {
  assert.deepEqual(parseEmailRecipients('weaverstudio4@gmail.com'), ['weaverstudio4@gmail.com']);
  assert.deepEqual(
    parseEmailRecipients(' weaverstudio4@gmail.com , rujalbharti@gmail.com , '),
    ['weaverstudio4@gmail.com', 'rujalbharti@gmail.com'],
  );
  assert.deepEqual(parseEmailRecipients(''), []);
});

test('formatWhatsAppOrderText includes order summary and studio formatting', () => {
  const text = formatWhatsAppOrderText({
    orderCode: 'WVR-2612-ABCD',
    customerName: 'Aarav Kulkarni',
    customerPhone: '9876543210',
    customerEmail: 'aarav@example.com',
    serviceType: 'print_file',
    materialName: 'PLA',
    colourName: 'Coral',
    quantity: 2,
    estimatedWeightGrams: 50,
    description: 'Prototype bracket',
    deliveryMethod: 'pickup',
    fullAddress: 'Pune Studio Pickup',
    estimatedPriceLabel: '₹400',
    paymentStatus: 'Payment Pending',
    fileDownloadLinks: [{ name: 'part.stl', url: 'https://example.com/file' }],
    createdAtIso: '17/12/2026, 10:00 pm',
    adminDashboardUrl: 'https://example.com/admin.html',
  });

  assert.equal(text.includes('WEAVER — NEW ORDER!'), true);
  assert.equal(text.includes('WVR-2612-ABCD'), true);
  assert.equal(text.includes('Aarav Kulkarni'), true);
  assert.equal(text.includes('₹400'), true);
});

test('getIntegrationConfigStatus recognizes CallMeBot or Meta Cloud API for WhatsApp', () => {
  const prevKey = process.env['CALLMEBOT_WHATSAPP_APIKEY'];
  const prevToken = process.env['WHATSAPP_CLOUD_TOKEN'];
  const prevPhoneId = process.env['WHATSAPP_PHONE_NUMBER_ID'];

  delete process.env['WHATSAPP_CLOUD_TOKEN'];
  delete process.env['WHATSAPP_PHONE_NUMBER_ID'];
  process.env['CALLMEBOT_WHATSAPP_APIKEY'] = 'test_key';
  assert.equal(getIntegrationConfigStatus().whatsapp.configured, true);

  delete process.env['CALLMEBOT_WHATSAPP_APIKEY'];
  assert.equal(getIntegrationConfigStatus().whatsapp.configured, false);

  if (prevKey !== undefined) process.env['CALLMEBOT_WHATSAPP_APIKEY'] = prevKey;
  if (prevToken !== undefined) process.env['WHATSAPP_CLOUD_TOKEN'] = prevToken;
  if (prevPhoneId !== undefined) process.env['WHATSAPP_PHONE_NUMBER_ID'] = prevPhoneId;
});

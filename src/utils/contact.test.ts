import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCustomerEmailDraftUrl,
  buildCustomerWhatsAppUrl,
  buildStudioEmailDraftUrl,
  buildTrackOrderUrl,
  getVisibleOrderNotifications,
  STUDIO_EMAIL,
} from './contact';

test('buildStudioEmailDraftUrl opens compose draft addressed to weaverstudio4@gmail.com', () => {
  const url = buildStudioEmailDraftUrl();
  const parsed = new URL(url);

  assert.equal(parsed.origin, 'https://mail.google.com');
  assert.equal(parsed.searchParams.get('view'), 'cm');
  assert.equal(parsed.searchParams.get('fs'), '1');
  assert.equal(parsed.searchParams.get('to'), STUDIO_EMAIL);
  assert.ok(parsed.searchParams.get('su')?.includes('WEAVER'));
  assert.ok(parsed.searchParams.get('body')?.includes('WEAVER'));
});

test('buildStudioEmailDraftUrl embeds custom order subject and body', () => {
  const url = buildStudioEmailDraftUrl({
    subject: 'Order WVR-2612-AB12 — WEAVER',
    body: 'Hi WEAVER, please share status for WVR-2612-AB12.',
  });
  const parsed = new URL(url);

  assert.equal(parsed.searchParams.get('to'), 'weaverstudio4@gmail.com');
  assert.equal(parsed.searchParams.get('su'), 'Order WVR-2612-AB12 — WEAVER');
  assert.equal(
    parsed.searchParams.get('body'),
    'Hi WEAVER, please share status for WVR-2612-AB12.',
  );
});

test('buildCustomerEmailDraftUrl addresses customer with custom subject and body', () => {
  const url = buildCustomerEmailDraftUrl({
    to: 'customer@example.com',
    subject: 'WEAVER Order WVR-2612-7440 Update',
    body: 'Hello, your 3D print is now Printing.',
  });
  const parsed = new URL(url);

  assert.equal(parsed.searchParams.get('to'), 'customer@example.com');
  assert.equal(parsed.searchParams.get('su'), 'WEAVER Order WVR-2612-7440 Update');
  assert.equal(parsed.searchParams.get('body'), 'Hello, your 3D print is now Printing.');
});

test('buildCustomerWhatsAppUrl normalizes 10-digit Indian phone and encodes text', () => {
  const url = buildCustomerWhatsAppUrl('9876543210', 'Order WVR-2612-7440 ready');
  const parsed = new URL(url);

  assert.equal(parsed.origin, 'https://wa.me');
  assert.equal(parsed.pathname, '/919876543210');
  assert.equal(parsed.searchParams.get('text'), 'Order WVR-2612-7440 ready');
});

test('getVisibleOrderNotifications hides not_configured diagnostic noise', () => {
  const visible = getVisibleOrderNotifications([
    {
      channel: 'whatsapp',
      status: 'not_configured',
      detail: 'Missing WHATSAPP_CLOUD_TOKEN',
      timestamp: '2026-12-17T00:00:00Z',
    },
    {
      channel: 'email',
      status: 'sent',
      detail: 'Sent via SMTP',
      timestamp: '2026-12-17T00:00:01Z',
    },
    {
      channel: 'whatsapp',
      status: 'failed',
      detail: 'Gateway timeout',
      timestamp: '2026-12-17T00:00:02Z',
    },
  ]);

  assert.equal(visible.length, 2);
  assert.deepEqual(
    visible.map((v) => v.channel),
    ['email', 'whatsapp'],
  );
});

test('buildTrackOrderUrl constructs order progress link with optional thanks flag', () => {
  const withThanks = buildTrackOrderUrl({
    orderCode: 'WVR-2612-7440',
    token: 'abc123',
    thanks: true,
  });
  assert.equal(withThanks, '/?view=track&order=WVR-2612-7440&token=abc123&thanks=1');

  const withoutThanks = buildTrackOrderUrl({
    orderCode: 'WVR-2612-7440',
    token: 'abc123',
  });
  assert.equal(withoutThanks, '/?view=track&order=WVR-2612-7440&token=abc123');
});



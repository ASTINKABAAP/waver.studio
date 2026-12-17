import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createAdminSessionToken,
  createCustomerSessionToken,
  CUSTOMER_SESSION_COOKIE_NAME,
  extractCookieToken,
  getAllowedAdminEmails,
  hashAdminPassword,
  isAdminEmail,
  isLikelyFirebaseJwt,
  verifyAdminPassword,
  verifyAdminSessionToken,
  verifyCustomerSessionToken,
} from './auth';

test('admin allowlist uses weaverstudio4@gmail.com', () => {
  const allowed = getAllowedAdminEmails();
  assert.equal(allowed.includes('weaverstudio4@gmail.com'), true);
  assert.equal(allowed.includes('rujalbharti@gmail.com'), false);
  assert.equal(isAdminEmail('WeaverStudio4@gmail.com'), true);
  assert.equal(isAdminEmail('random@example.com'), false);
  assert.equal(isAdminEmail(undefined), false);
});

test('admin password hashing uses salted scrypt and verifies accurately', () => {
  const hash1 = hashAdminPassword('ExampleStudioPass#1');
  const hash2 = hashAdminPassword('ExampleStudioPass#1');

  assert.notEqual(hash1, hash2);
  assert.equal(verifyAdminPassword('ExampleStudioPass#1', hash1), true);
  assert.equal(verifyAdminPassword('WrongPassword123', hash1), false);
});

test('admin session token verifies valid email and rejects tampering or expiry', () => {
  const token = createAdminSessionToken('weaverstudio4@gmail.com');
  const verified = verifyAdminSessionToken(token);
  assert.deepEqual(verified, { email: 'weaverstudio4@gmail.com' });

  const tampered = `${token.slice(0, -4)}XXXX`;
  assert.equal(verifyAdminSessionToken(tampered), null);

  const expired = createAdminSessionToken('weaverstudio4@gmail.com', -1000);
  assert.equal(verifyAdminSessionToken(expired), null);

  const nonAdmin = createAdminSessionToken('other@example.com');
  assert.equal(verifyAdminSessionToken(nonAdmin), null);
});

test('customer session token verifies id and email and rejects tampering or expiry', () => {
  const token = createCustomerSessionToken(42, 'Customer@Example.com');
  assert.equal(token.startsWith('wvr_cust.'), true);
  assert.deepEqual(verifyCustomerSessionToken(token), {
    id: 42,
    email: 'customer@example.com',
  });

  const tampered = `${token.slice(0, -4)}YYYY`;
  assert.equal(verifyCustomerSessionToken(tampered), null);

  const expired = createCustomerSessionToken(42, 'customer@example.com', -500);
  assert.equal(verifyCustomerSessionToken(expired), null);

  assert.equal(isLikelyFirebaseJwt(token), false);
});

test('extractCookieToken reads admin and customer cookies from headers', () => {
  assert.equal(extractCookieToken(undefined), null);
  assert.equal(extractCookieToken('foo=bar; wvr_adm_session=tok123.abc.def; baz=1'), 'tok123.abc.def');
  assert.equal(
    extractCookieToken(
      'foo=bar; wvr_cust_session=wvr_cust.abc.def; baz=1',
      CUSTOMER_SESSION_COOKIE_NAME,
    ),
    'wvr_cust.abc.def',
  );
  assert.equal(extractCookieToken('other=123'), null);
});

test('isLikelyFirebaseJwt rejects wvr_adm tokens and malformed strings', () => {
  assert.equal(isLikelyFirebaseJwt('wvr_adm.eyJlbWFpbCI6InRlc3QifQ.sig'), false);
  assert.equal(isLikelyFirebaseJwt('invalid'), false);
  assert.equal(isLikelyFirebaseJwt(''), false);
  assert.equal(isLikelyFirebaseJwt('header123.payload_456.signature-789'), true);
});

import crypto from 'node:crypto';
import Razorpay from 'razorpay';

export function isRazorpayConfigured(): boolean {
  return Boolean(process.env['RAZORPAY_KEY_ID'] && process.env['RAZORPAY_KEY_SECRET']);
}

export function getRazorpayKeyId(): string | null {
  return process.env['RAZORPAY_KEY_ID'] || null;
}

export async function createRazorpayOrder(params: {
  amountInRupees: number;
  orderCode: string;
  customerEmail: string;
  customerPhone: string;
}) {
  const keyId = process.env['RAZORPAY_KEY_ID'];
  const keySecret = process.env['RAZORPAY_KEY_SECRET'];

  if (!keyId || !keySecret) {
    throw new Error('Razorpay credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured on the server.');
  }

  const instance = new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });

  const amountPaise = Math.max(10000, Math.round(params.amountInRupees * 100));
  const rzpOrder = await instance.orders.create({
    amount: amountPaise,
    currency: 'INR',
    receipt: params.orderCode,
    notes: {
      weaver_order_code: params.orderCode,
      customer_email: params.customerEmail,
      customer_phone: params.customerPhone,
    },
  });

  return {
    razorpayOrderId: rzpOrder.id,
    amountPaise: rzpOrder.amount,
    currency: rzpOrder.currency,
    keyId,
  };
}

export function verifyRazorpayPaymentSignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): boolean {
  const keySecret = process.env['RAZORPAY_KEY_SECRET'];
  if (!keySecret) return false;

  const body = `${params.razorpayOrderId}|${params.razorpayPaymentId}`;
  const expected = crypto.createHmac('sha256', keySecret).update(body).digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(params.razorpaySignature || '', 'utf8');
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export function verifyRazorpayWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
): boolean {
  const webhookSecret = process.env['RAZORPAY_WEBHOOK_SECRET'];
  if (!webhookSecret || !signatureHeader) return false;

  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(signatureHeader.trim(), 'utf8');
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

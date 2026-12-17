export const STUDIO_EMAIL = 'weaverstudio4@gmail.com';
export const STUDIO_WHATSAPP_NUMBER = '919665082126';

export function buildStudioEmailDraftUrl(options?: {
  subject?: string;
  body?: string;
}): string {
  const subject = options?.subject || 'Custom 3D Printing Enquiry — WEAVER';
  const body =
    options?.body ||
    'Hi WEAVER Studio,\n\nI would like to enquire about a custom 3D printing order.\n';

  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
    STUDIO_EMAIL,
  )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildCustomerEmailDraftUrl(options: {
  to: string;
  subject: string;
  body: string;
}): string {
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
    options.to.trim(),
  )}&su=${encodeURIComponent(options.subject)}&body=${encodeURIComponent(options.body)}`;
}

export function normalizeIndianPhoneDigits(phone: string): string {
  const digits = phone.replace(/[^0-9]/g, '');
  if (digits.length === 10) {
    return `91${digits}`;
  }
  return digits;
}

export function buildCustomerWhatsAppUrl(phone: string, message: string): string {
  const digits = normalizeIndianPhoneDigits(phone);
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export interface OrderNotificationEntry {
  channel: string;
  status: string;
  detail: string;
  timestamp: string;
}

export function getVisibleOrderNotifications(
  notifications: OrderNotificationEntry[] | undefined | null,
): OrderNotificationEntry[] {
  if (!Array.isArray(notifications)) return [];
  return notifications.filter((entry) => entry.status === 'sent' || entry.status === 'failed');
}

export function buildTrackOrderUrl(options: {
  orderCode: string;
  token: string;
  thanks?: boolean;
}): string {
  const params = new URLSearchParams({
    view: 'track',
    order: options.orderCode,
    token: options.token,
  });
  if (options.thanks) {
    params.set('thanks', '1');
  }
  return `/?${params.toString()}`;
}



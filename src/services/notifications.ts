import nodemailer from 'nodemailer';

export interface NotificationOrderPayload {
  orderCode: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  serviceType: string;
  materialName: string;
  colourName: string;
  quantity: number;
  estimatedWeightGrams: number | null;
  description: string;
  deliveryMethod: string;
  fullAddress: string;
  estimatedPriceLabel: string;
  paymentStatus: string;
  fileDownloadLinks: Array<{ name: string; url: string }>;
  createdAtIso: string;
  adminDashboardUrl: string;
}

export interface ChannelAttemptResult {
  channel: 'whatsapp' | 'email';
  status: 'sent' | 'not_configured' | 'failed';
  detail: string;
  timestamp: string;
}

export function parseEmailRecipients(raw: string): string[] {
  return raw
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean);
}

export function getIntegrationConfigStatus() {
  const whatsappCloudConfigured = Boolean(
    process.env['WHATSAPP_CLOUD_TOKEN'] && process.env['WHATSAPP_PHONE_NUMBER_ID'],
  );
  const callMeBotConfigured = Boolean(process.env['CALLMEBOT_WHATSAPP_APIKEY']?.trim());
  const whatsappConfigured = whatsappCloudConfigured || callMeBotConfigured;
  const emailConfigured = Boolean(
    process.env['RESEND_API_KEY'] ||
      (process.env['SMTP_HOST'] && process.env['SMTP_USER'] && process.env['SMTP_PASS']),
  );
  const razorpayConfigured = Boolean(
    process.env['RAZORPAY_KEY_ID'] && process.env['RAZORPAY_KEY_SECRET'],
  );

  return {
    whatsapp: {
      configured: whatsappConfigured,
      target: process.env['WHATSAPP_ADMIN_PHONE'] || '+91 9665082126',
      requiredEnv: [
        'WHATSAPP_CLOUD_TOKEN & WHATSAPP_PHONE_NUMBER_ID (Meta Cloud API) OR CALLMEBOT_WHATSAPP_APIKEY',
        'WHATSAPP_ADMIN_PHONE',
      ],
    },
    email: {
      configured: emailConfigured,
      target: process.env['ADMIN_NOTIFICATION_EMAIL'] || 'weaverstudio4@gmail.com',
      requiredEnv: ['SMTP_HOST, SMTP_USER, SMTP_PASS OR RESEND_API_KEY', 'ADMIN_NOTIFICATION_EMAIL'],
    },
    razorpay: {
      configured: razorpayConfigured,
      requiredEnv: ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET'],
    },
  };
}

export function formatWhatsAppOrderText(payload: NotificationOrderPayload): string {
  const serviceLabel =
    payload.serviceType === 'photo_to_3d' ? 'Photo to 3D Model' : 'Print My 3D File';
  const weightText = payload.estimatedWeightGrams
    ? `${payload.estimatedWeightGrams}g`
    : 'Not specified (Quote needed)';
  const filesText =
    payload.fileDownloadLinks.length > 0
      ? payload.fileDownloadLinks.map((f) => `${f.name}: ${f.url}`).join('\n')
      : 'No files attached';

  return [
    'WEAVER — NEW ORDER!',
    '',
    `Order ID: ${payload.orderCode}`,
    '',
    `Customer Name: ${payload.customerName}`,
    `Contact: ${payload.customerPhone}`,
    `Email: ${payload.customerEmail}`,
    '',
    `Service: ${serviceLabel}`,
    `Material: ${payload.materialName}`,
    `Colour: ${payload.colourName}`,
    `Quantity: ${payload.quantity}`,
    `Weight: ${weightText}`,
    '',
    `Description: ${payload.description || 'N/A'}`,
    '',
    `Delivery: ${payload.deliveryMethod === 'pickup' ? 'Local Pickup (Pune)' : 'Shipping'}`,
    `Address: ${payload.fullAddress || 'Pune Studio Pickup'}`,
    '',
    `Estimated Price: ${payload.estimatedPriceLabel}`,
    '',
    `Uploaded Files:\n${filesText}`,
    '',
    `Order Date: ${payload.createdAtIso}`,
  ].join('\n');
}

export function buildOrderEmailHtml(payload: NotificationOrderPayload, heading = 'New Custom 3D Print Order'): string {
  const fileItems = payload.fileDownloadLinks
    .map(
      (f) =>
        `<li style="margin:6px 0;"><a href="${f.url}" style="color:#FF684A;font-weight:600;text-decoration:none;">${f.name}</a></li>`,
    )
    .join('');

  return `
  <div style="font-family:Inter,Arial,sans-serif;background:#F4EFE6;padding:32px 16px;color:#252525;">
    <div style="max-width:620px;margin:0 auto;background:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E5DFD3;">
      <div style="background:#252525;padding:24px 28px;color:#FFFFFF;">
        <div style="font-size:22px;font-weight:700;letter-spacing:-0.02em;">WEAVER</div>
        <div style="font-size:13px;color:#FFD166;margin-top:4px;">Ideas Made Tangible · Pune, India</div>
      </div>
      <div style="padding:28px;">
        <h2 style="margin:0 0 8px 0;font-size:20px;color:#252525;">${heading}</h2>
        <p style="margin:0 0 20px 0;color:#555;font-size:14px;">Order ID: <strong style="color:#FF684A;">${payload.orderCode}</strong> · Payment Status: <strong>${payload.paymentStatus}</strong></p>

        <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:20px;">
          <tr><td style="padding:8px 0;border-bottom:1px solid #F0ECE3;color:#666;">Customer</td><td style="padding:8px 0;border-bottom:1px solid #F0ECE3;font-weight:600;">${payload.customerName} (${payload.customerPhone})</td></tr>
          <tr><td style="padding:8px 0;border-bottom:1px solid #F0ECE3;color:#666;">Email</td><td style="padding:8px 0;border-bottom:1px solid #F0ECE3;">${payload.customerEmail}</td></tr>
          <tr><td style="padding:8px 0;border-bottom:1px solid #F0ECE3;color:#666;">Service</td><td style="padding:8px 0;border-bottom:1px solid #F0ECE3;">${payload.serviceType === 'photo_to_3d' ? 'Photo to 3D Model' : 'Print My 3D File'}</td></tr>
          <tr><td style="padding:8px 0;border-bottom:1px solid #F0ECE3;color:#666;">Material &amp; Colour</td><td style="padding:8px 0;border-bottom:1px solid #F0ECE3;">${payload.materialName} · ${payload.colourName}</td></tr>
          <tr><td style="padding:8px 0;border-bottom:1px solid #F0ECE3;color:#666;">Quantity &amp; Weight</td><td style="padding:8px 0;border-bottom:1px solid #F0ECE3;">${payload.quantity} pcs · ${payload.estimatedWeightGrams ? `${payload.estimatedWeightGrams}g` : 'Weight pending review'}</td></tr>
          <tr><td style="padding:8px 0;border-bottom:1px solid #F0ECE3;color:#666;">Delivery</td><td style="padding:8px 0;border-bottom:1px solid #F0ECE3;">${payload.deliveryMethod === 'pickup' ? 'Local Pickup (Pune)' : payload.fullAddress}</td></tr>
          <tr><td style="padding:8px 0;border-bottom:1px solid #F0ECE3;color:#666;">Estimated Price</td><td style="padding:8px 0;border-bottom:1px solid #F0ECE3;font-weight:700;color:#FF684A;">${payload.estimatedPriceLabel}</td></tr>
        </table>

        <div style="background:#F4EFE6;padding:16px;border-radius:12px;margin-bottom:20px;">
          <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:#555;margin-bottom:6px;">Notes &amp; Description</div>
          <div style="font-size:14px;line-height:1.5;">${payload.description || 'No description provided.'}</div>
        </div>

        <div style="margin-bottom:24px;">
          <div style="font-size:13px;font-weight:700;margin-bottom:8px;">Secure Uploaded File Links</div>
          <ul style="padding-left:18px;margin:0;">${fileItems || '<li>No files attached</li>'}</ul>
        </div>

        <a href="${payload.adminDashboardUrl}" style="display:inline-block;background:#FF684A;color:#FFFFFF;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:600;font-size:14px;">Open Admin Dashboard</a>
      </div>
      <div style="background:#FAF7F2;padding:16px 28px;font-size:12px;color:#666;border-top:1px solid #ECE6DA;">
        WEAVER · Pune, Maharashtra, India · WhatsApp +91 9665082126 · weaverstudio4@gmail.com
      </div>
    </div>
  </div>`;
}

async function sendWhatsAppCloudNotification(
  payload: NotificationOrderPayload,
): Promise<ChannelAttemptResult> {
  const timestamp = new Date().toISOString();
  const token = process.env['WHATSAPP_CLOUD_TOKEN']?.trim();
  const phoneNumberId = process.env['WHATSAPP_PHONE_NUMBER_ID']?.trim();
  const callMeBotKey = process.env['CALLMEBOT_WHATSAPP_APIKEY']?.trim();
  const recipient = (process.env['WHATSAPP_ADMIN_PHONE'] || '919665082126').replace(/[^0-9]/g, '');
  const templateName = process.env['WHATSAPP_TEMPLATE_NAME']?.trim();

  if (!token || !phoneNumberId) {
    if (callMeBotKey) {
      try {
        const messageText = formatWhatsAppOrderText(payload);
        const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(
          `+${recipient}`,
        )}&text=${encodeURIComponent(messageText)}&apikey=${encodeURIComponent(callMeBotKey)}`;
        const res = await fetch(url);
        if (!res.ok) {
          const bodyText = await res.text().catch(() => '');
          return {
            channel: 'whatsapp',
            status: 'failed',
            detail: `CallMeBot WhatsApp error (${res.status}): ${bodyText.slice(0, 180)}`,
            timestamp,
          };
        }
        return {
          channel: 'whatsapp',
          status: 'sent',
          detail: `Delivered via CallMeBot WhatsApp to +${recipient}`,
          timestamp,
        };
      } catch (err) {
        return {
          channel: 'whatsapp',
          status: 'failed',
          detail: err instanceof Error ? err.message : 'CallMeBot WhatsApp request failed',
          timestamp,
        };
      }
    }

    return {
      channel: 'whatsapp',
      status: 'not_configured',
      detail: 'Manual WhatsApp follow-up ready via Admin Console.',
      timestamp,
    };
  }

  try {
    const endpoint = `https://graph.facebook.com/v20.0/${phoneNumberId}/messages`;
    const body = templateName
      ? {
          messaging_product: 'whatsapp',
          to: recipient,
          type: 'template',
          template: {
            name: templateName,
            language: { code: 'en' },
            components: [
              {
                type: 'body',
                parameters: [
                  { type: 'text', text: payload.orderCode },
                  { type: 'text', text: payload.customerName },
                  { type: 'text', text: payload.estimatedPriceLabel },
                ],
              },
            ],
          },
        }
      : {
          messaging_product: 'whatsapp',
          to: recipient,
          type: 'text',
          text: { body: formatWhatsAppOrderText(payload) },
        };

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        channel: 'whatsapp',
        status: 'failed',
        detail: `WhatsApp API error (${res.status}): ${JSON.stringify(data)}`,
        timestamp,
      };
    }

    return {
      channel: 'whatsapp',
      status: 'sent',
      detail: `Delivered via WhatsApp Cloud API to +${recipient}`,
      timestamp,
    };
  } catch (err) {
    return {
      channel: 'whatsapp',
      status: 'failed',
      detail: err instanceof Error ? err.message : 'WhatsApp network request failed',
      timestamp,
    };
  }
}

export async function sendEmailDirect(options: {
  to: string;
  subject: string;
  html: string;
}): Promise<{ ok: boolean; status: 'sent' | 'not_configured' | 'failed'; detail: string }> {
  const resendKey = process.env['RESEND_API_KEY']?.trim();
  const replyTo = process.env['ADMIN_NOTIFICATION_EMAIL'] || 'weaverstudio4@gmail.com';
  const resendFrom = process.env['SMTP_FROM'] || 'WEAVER Studio <onboarding@resend.dev>';

  const host = process.env['SMTP_HOST']?.trim();
  const port = Number(process.env['SMTP_PORT'] || 587);
  const user = process.env['SMTP_USER']?.trim();
  const pass = process.env['SMTP_PASS']?.trim();
  const smtpFrom = process.env['SMTP_FROM'] || `WEAVER Studio <${user || 'weaverstudio4@gmail.com'}>`;

  const recipients = parseEmailRecipients(options.to);
  if (recipients.length === 0) {
    return { ok: false, status: 'failed', detail: 'No email recipient specified.' };
  }

  let lastErrorDetail: string | null = null;

  if (host && user && pass) {
    try {
      const transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
      });
      await transporter.sendMail({
        from: smtpFrom,
        replyTo,
        to: recipients.join(', '),
        subject: options.subject,
        html: options.html,
      });
      return { ok: true, status: 'sent', detail: `Sent via SMTP to ${recipients.join(', ')}` };
    } catch (err) {
      lastErrorDetail = err instanceof Error ? err.message : 'SMTP delivery failed';
    }
  }

  if (resendKey) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: resendFrom,
          reply_to: replyTo,
          to: recipients,
          subject: options.subject,
          html: options.html,
        }),
      });
      if (!res.ok) {
        const errText = await res.text();
        return {
          ok: false,
          status: 'failed',
          detail: lastErrorDetail
            ? `SMTP failed (${lastErrorDetail}); Resend error: ${errText}`
            : `Resend error: ${errText}`,
        };
      }
      return { ok: true, status: 'sent', detail: `Sent via Resend to ${recipients.join(', ')}` };
    } catch (err) {
      const resendErr = err instanceof Error ? err.message : 'Resend request failed';
      return {
        ok: false,
        status: 'failed',
        detail: lastErrorDetail
          ? `SMTP failed (${lastErrorDetail}); Resend failed (${resendErr})`
          : resendErr,
      };
    }
  }

  if (lastErrorDetail) {
    return { ok: false, status: 'failed', detail: lastErrorDetail };
  }

  return {
    ok: false,
    status: 'not_configured',
    detail: 'Manual Gmail draft ready via Admin Console.',
  };
}

async function sendAdminEmailNotification(
  payload: NotificationOrderPayload,
): Promise<ChannelAttemptResult> {
  const timestamp = new Date().toISOString();
  const targetEmail = process.env['ADMIN_NOTIFICATION_EMAIL'] || 'weaverstudio4@gmail.com';
  const result = await sendEmailDirect({
    to: targetEmail,
    subject: `WEAVER — New Order ${payload.orderCode} (${payload.customerName})`,
    html: buildOrderEmailHtml(payload),
  });
  return {
    channel: 'email',
    status: result.status,
    detail: result.detail,
    timestamp,
  };
}

export async function dispatchNewOrderNotifications(
  payload: NotificationOrderPayload,
): Promise<ChannelAttemptResult[]> {
  return Promise.all([
    sendWhatsAppCloudNotification(payload),
    sendAdminEmailNotification(payload),
  ]);
}

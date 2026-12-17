import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import express from 'express';
import multer from 'multer';
import Razorpay from 'razorpay';

const require = createRequire(import.meta.url);
const archiver = require('archiver') as (format: string, options?: { zlib?: { level?: number } }) => {
  on: (event: string, cb: (err: Error) => void) => void;
  pipe: (dest: NodeJS.WritableStream) => void;
  file: (filePath: string, data: { name: string }) => void;
  finalize: () => Promise<void>;
};
import { createServer as createViteServer } from 'vite';
import { count, desc, eq, inArray } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  adminCredentials,
  appSettings,
  customers,
  filamentColours,
  materials,
  orderFiles,
  orderStatusHistory,
  orders,
  pincodeRates,
  products,
  users,
} from './src/db/schema.ts';
import { ensureDatabaseSeeded } from './src/db/seed.ts';
import {
  ADMIN_SESSION_COOKIE_NAME,
  createAdminSessionToken,
  createCustomerSessionToken,
  CUSTOMER_SESSION_COOKIE_NAME,
  extractCookieToken,
  extractCustomerSessionFromRequest,
  hashAdminPassword,
  hashPassword,
  isAdminEmail,
  PRIMARY_ADMIN_EMAIL,
  requireAdmin,
  requireCustomerAuth,
  verifyAdminPassword,
  verifyAdminSessionToken,
  verifyEnvAdminPassword,
  verifyPassword,
  type AuthRequest,
  type CustomerAuthRequest,
} from './src/middleware/auth.ts';
import {
  calculatePrintEstimate,
  calculateShipping,
  formatINR,
  ORDER_STATUSES,
} from './src/utils/pricing.ts';
import {
  buildOrderEmailHtml,
  dispatchNewOrderNotifications,
  formatWhatsAppOrderText,
  getIntegrationConfigStatus,
  sendEmailDirect,
} from './src/services/notifications.ts';
import {
  createRazorpayOrder,
  getRazorpayKeyId,
  isRazorpayConfigured,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from './src/services/razorpay.ts';

const PORT = Number(process.env['PORT'] || 3000);
const STORAGE_ROOT = path.resolve(process.cwd(), 'storage', 'orders');
const TEMP_UPLOAD_DIR = path.resolve(process.cwd(), 'storage', 'tmp');
const MAX_FILE_MB = Math.max(5, Number(process.env['FILE_MAX_MB'] || 50));
const RETENTION_DAYS = Math.max(30, Number(process.env['FILE_RETENTION_DAYS'] || 180));

fs.mkdirSync(STORAGE_ROOT, { recursive: true });
fs.mkdirSync(TEMP_UPLOAD_DIR, { recursive: true });

const MODEL_EXTENSIONS = new Set(['.stl', '.3mf', '.obj', '.step', '.stp', '.ply']);
const PHOTO_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.pdf']);
const ALL_ALLOWED_EXTENSIONS = new Set([...MODEL_EXTENSIONS, ...PHOTO_EXTENSIONS]);

function sanitizeFilename(original: string): string {
  const base = path.basename(original).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 120) || 'upload.bin';
}

function resolveSafeOrderFilePath(folderName: string, storedName: string): string {
  const safeFolder = path.basename(folderName);
  const safeFile = path.basename(storedName);
  const resolved = path.resolve(STORAGE_ROOT, safeFolder, safeFile);
  if (!resolved.startsWith(STORAGE_ROOT + path.sep)) {
    throw new Error('Invalid file storage path');
  }
  return resolved;
}

function getAppBaseUrl(req: express.Request): string {
  if (process.env['APP_URL']) {
    return process.env['APP_URL'].replace(/\/+$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function generateOrderCode(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `WVR-${yy}${mm}-${rand}`;
}

function verifyCustomerOrderAccess(
  order: { customerEmail: string; customerPhone: string; trackingToken: string },
  verification: string,
): boolean {
  const clean = (verification || '').trim();
  if (!clean) return false;
  if (clean === order.trackingToken) return true;
  if (clean.toLowerCase() === order.customerEmail.trim().toLowerCase()) return true;
  const inputDigits = clean.replace(/\D/g, '');
  const orderDigits = order.customerPhone.replace(/\D/g, '');
  if (inputDigits.length >= 4 && orderDigits.endsWith(inputDigits)) return true;
  return false;
}

const upload = multer({
  dest: TEMP_UPLOAD_DIR,
  limits: {
    fileSize: MAX_FILE_MB * 1024 * 1024,
    files: 10,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALL_ALLOWED_EXTENSIONS.has(ext)) {
      cb(
        new Error(
          `Unsupported file type (${ext}). Allowed: STL, 3MF, OBJ, STEP, STP, PLY, JPG, JPEG, PNG, WEBP, PDF.`,
        ),
      );
      return;
    }
    cb(null, true);
  },
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Raw body parser strictly for Razorpay webhook signature verification
  app.post(
    '/api/webhooks/razorpay',
    express.raw({ type: 'application/json' }),
    async (req, res) => {
      try {
        const signature = req.headers['x-razorpay-signature'] as string | undefined;
        const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));

        if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
          res.status(400).json({ error: 'Invalid Razorpay webhook signature' });
          return;
        }

        const event = JSON.parse(rawBody.toString('utf8'));
        const eventType = String(event?.event || '');
        const paymentEntity = event?.payload?.payment?.entity;
        const rzpOrderId = paymentEntity?.order_id as string | undefined;
        const rzpPaymentId = paymentEntity?.id as string | undefined;
        const amountPaise = Number(paymentEntity?.amount || 0);

        if (rzpOrderId) {
          const matched = await db
            .select()
            .from(orders)
            .where(eq(orders.razorpayOrderId, rzpOrderId))
            .limit(1);

          if (matched[0]) {
            const ord = matched[0];
            if (eventType === 'payment.captured' || eventType === 'order.paid') {
              const paidRupees = Math.round(amountPaise / 100);
              const totalDue = ord.finalPrice ?? ord.estimatedTotal ?? paidRupees;
              const isAdvance = paidRupees < totalDue;
              const newPayStatus = isAdvance ? 'Advance Paid' : 'Payment Successful';

              await db
                .update(orders)
                .set({
                  paymentStatus: newPayStatus,
                  paidAmount: paidRupees,
                  razorpayPaymentId: rzpPaymentId || ord.razorpayPaymentId,
                  status: 'Payment Received',
                  updatedAt: new Date(),
                })
                .where(eq(orders.id, ord.id));

              await db.insert(orderStatusHistory).values({
                orderId: ord.id,
                status: 'Payment Received',
                note: `Verified via Razorpay webhook (${eventType}) · Payment ID: ${rzpPaymentId || 'N/A'}`,
              });
            } else if (eventType === 'payment.failed') {
              await db
                .update(orders)
                .set({
                  paymentStatus: 'Payment Failed',
                  updatedAt: new Date(),
                })
                .where(eq(orders.id, ord.id));
            }
          }
        }

        res.json({ received: true });
      } catch (err) {
        console.error('Razorpay webhook error:', err);
        res.status(500).json({ error: 'Webhook processing failed' });
      }
    },
  );

  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, brand: 'WEAVER' });
  });

  // =========================================================================
  // CUSTOMER AUTH & SAVED ACCOUNT DATA
  // =========================================================================

  function setCustomerSessionCookie(
    req: express.Request,
    res: express.Response,
    token: string,
  ): void {
    const maxAgeSec = 30 * 24 * 60 * 60;
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    const parts = [
      `${CUSTOMER_SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
      'Path=/',
      `Max-Age=${maxAgeSec}`,
      'HttpOnly',
      isHttps ? 'SameSite=None' : 'SameSite=Lax',
    ];
    if (isHttps) {
      parts.push('Secure', 'Partitioned');
    }
    res.append('Set-Cookie', parts.join('; '));
  }

  function clearCustomerSessionCookie(req: express.Request, res: express.Response): void {
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    const parts = [
      `${CUSTOMER_SESSION_COOKIE_NAME}=`,
      'Path=/',
      'Max-Age=0',
      'HttpOnly',
      isHttps ? 'SameSite=None' : 'SameSite=Lax',
    ];
    if (isHttps) {
      parts.push('Secure', 'Partitioned');
    }
    res.append('Set-Cookie', parts.join('; '));
  }

  function serializeCustomerProfile(row: typeof customers.$inferSelect) {
    return {
      id: row.id,
      email: row.email,
      fullName: row.fullName,
      phone: row.phone,
      city: row.city,
      pincode: row.pincode,
      shippingAddress: row.shippingAddress,
      shippingCity: row.shippingCity,
      shippingState: row.shippingState,
      shippingPincode: row.shippingPincode,
      shippingLandmark: row.shippingLandmark,
      preferredDeliveryMethod: row.preferredDeliveryMethod === 'shipping' ? 'shipping' : 'pickup',
      createdAt: row.createdAt,
    };
  }

  app.use(['/api/auth', '/api/customer'], (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/auth/me', async (req, res) => {
    try {
      const session = extractCustomerSessionFromRequest(req);
      if (!session) {
        res.json({ authenticated: false, customer: null });
        return;
      }
      const rows = await db
        .select()
        .from(customers)
        .where(eq(customers.id, session.id))
        .limit(1);
      const row = rows[0];
      if (!row) {
        clearCustomerSessionCookie(req, res);
        res.json({ authenticated: false, customer: null });
        return;
      }
      res.json({ authenticated: true, customer: serializeCustomerProfile(row) });
    } catch (err) {
      console.error('Customer session check error:', err);
      res.status(500).json({ error: 'Unable to check account session.' });
    }
  });

  app.post('/api/auth/register', async (req, res) => {
    try {
      const fullName = String(req.body?.fullName || '').trim();
      const phone = String(req.body?.phone || '').trim();
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');
      const city = String(req.body?.city || 'Pune').trim() || 'Pune';
      const pincode = String(req.body?.pincode || '').trim();

      if (!fullName || !phone || !email) {
        res.status(400).json({ error: 'Full Name, Contact Number, and Email Address are required.' });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (phone.replace(/\D/g, '').length < 8) {
        res.status(400).json({ error: 'Please enter a valid phone / WhatsApp number.' });
        return;
      }
      if (password.length < 6 || password.length > 128) {
        res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
        return;
      }
      if (pincode && !/^\d{6}$/.test(pincode)) {
        res.status(400).json({ error: 'PIN Code must be 6 digits.' });
        return;
      }

      const existing = await db
        .select({ id: customers.id })
        .from(customers)
        .where(eq(customers.email, email))
        .limit(1);

      if (existing[0]) {
        res.status(409).json({
          error: 'An account with this email already exists. Please sign in instead.',
        });
        return;
      }

      const [created] = await db
        .insert(customers)
        .values({
          email,
          passwordHash: hashPassword(password),
          fullName,
          phone,
          city,
          pincode,
          shippingCity: city,
          shippingPincode: pincode,
        })
        .returning();

      const token = createCustomerSessionToken(created.id, created.email);
      setCustomerSessionCookie(req, res, token);
      res.status(201).json({
        token,
        customer: serializeCustomerProfile(created),
      });
    } catch (err) {
      console.error('Customer register error:', err);
      res.status(500).json({ error: 'Unable to create account right now. Please try again.' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');

      if (!email || !password) {
        res.status(400).json({ error: 'Please enter both Email Address and Password.' });
        return;
      }

      const rows = await db
        .select()
        .from(customers)
        .where(eq(customers.email, email))
        .limit(1);
      const customerRow = rows[0];

      if (!customerRow || !verifyPassword(password, customerRow.passwordHash)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const token = createCustomerSessionToken(customerRow.id, customerRow.email);
      setCustomerSessionCookie(req, res, token);
      res.json({
        token,
        customer: serializeCustomerProfile(customerRow),
      });
    } catch (err) {
      console.error('Customer login error:', err);
      res.status(500).json({ error: 'Unable to sign in right now. Please try again.' });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    clearCustomerSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.put('/api/customer/profile', requireCustomerAuth, async (req: CustomerAuthRequest, res) => {
    try {
      const customerId = req.customer!.id;
      const fullName = String(req.body?.fullName || '').trim();
      const phone = String(req.body?.phone || '').trim();
      const city = String(req.body?.city || '').trim() || 'Pune';
      const pincode = String(req.body?.pincode || '').trim();
      const shippingAddress = String(req.body?.shippingAddress || '').trim();
      const shippingCity = String(req.body?.shippingCity || '').trim() || city;
      const shippingState = String(req.body?.shippingState || '').trim() || 'Maharashtra';
      const shippingPincode = String(req.body?.shippingPincode || '').trim();
      const shippingLandmark = String(req.body?.shippingLandmark || '').trim();
      const preferredDeliveryMethod =
        req.body?.preferredDeliveryMethod === 'shipping' ? 'shipping' : 'pickup';

      if (!fullName || !phone) {
        res.status(400).json({ error: 'Full Name and Contact Number are required.' });
        return;
      }
      if (phone.replace(/\D/g, '').length < 8) {
        res.status(400).json({ error: 'Please enter a valid phone / WhatsApp number.' });
        return;
      }
      if (pincode && !/^\d{6}$/.test(pincode)) {
        res.status(400).json({ error: 'PIN Code must be 6 digits.' });
        return;
      }
      if (shippingPincode && !/^\d{6}$/.test(shippingPincode)) {
        res.status(400).json({ error: 'Shipping PIN Code must be 6 digits.' });
        return;
      }

      const [updated] = await db
        .update(customers)
        .set({
          fullName,
          phone,
          city,
          pincode,
          shippingAddress,
          shippingCity,
          shippingState,
          shippingPincode,
          shippingLandmark,
          preferredDeliveryMethod,
          updatedAt: new Date(),
        })
        .where(eq(customers.id, customerId))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Customer profile not found.' });
        return;
      }

      res.json({ customer: serializeCustomerProfile(updated) });
    } catch (err) {
      console.error('Update customer profile error:', err);
      res.status(500).json({ error: 'Unable to save customer profile.' });
    }
  });

  app.get('/api/customer/orders', requireCustomerAuth, async (req: CustomerAuthRequest, res) => {
    try {
      const customerId = req.customer!.id;
      const customerOrders = await db
        .select()
        .from(orders)
        .where(eq(orders.customerId, customerId))
        .orderBy(desc(orders.createdAt));

      if (customerOrders.length === 0) {
        res.json({ orders: [] });
        return;
      }

      const orderIds = customerOrders.map((o) => o.id);
      const files = await db
        .select({
          id: orderFiles.id,
          orderId: orderFiles.orderId,
          originalName: orderFiles.originalName,
          sizeBytes: orderFiles.sizeBytes,
          fileKind: orderFiles.fileKind,
        })
        .from(orderFiles)
        .where(inArray(orderFiles.orderId, orderIds));

      const filesByOrder = new Map<number, Array<{ id: number; originalName: string; sizeBytes: number; fileKind: string }>>();
      for (const f of files) {
        const list = filesByOrder.get(f.orderId) || [];
        list.push({
          id: f.id,
          originalName: f.originalName,
          sizeBytes: f.sizeBytes,
          fileKind: f.fileKind,
        });
        filesByOrder.set(f.orderId, list);
      }

      res.json({
        orders: customerOrders.map((o) => ({
          orderCode: o.orderCode,
          trackingToken: o.trackingToken,
          serviceType: o.serviceType,
          materialName: o.materialName,
          colourName: o.colourName,
          colourHex: o.colourHex,
          quantity: o.quantity,
          deliveryMethod: o.deliveryMethod,
          estimatedTotal: o.estimatedTotal,
          finalPrice: o.finalPrice,
          requiresManualQuote: o.requiresManualQuote,
          status: o.status,
          paymentStatus: o.paymentStatus,
          paidAmount: o.paidAmount,
          createdAt: o.createdAt,
          updatedAt: o.updatedAt,
          files: filesByOrder.get(o.id) || [],
        })),
      });
    } catch (err) {
      console.error('Fetch customer orders error:', err);
      res.status(500).json({ error: 'Unable to fetch saved orders.' });
    }
  });

  // Public catalog: materials, filament colours, settings, pincode rules, products
  app.get('/api/catalog', async (_req, res) => {
    try {
      await ensureDatabaseSeeded();
      const [settingsRows, materialRows, colourRows, pinRows, productRows] = await Promise.all([
        db.select().from(appSettings).where(eq(appSettings.id, 1)).limit(1),
        db.select().from(materials).where(eq(materials.active, true)).orderBy(materials.sortOrder),
        db.select().from(filamentColours).orderBy(filamentColours.sortOrder),
        db.select().from(pincodeRates),
        db.select().from(products).where(eq(products.active, true)).orderBy(products.id),
      ]);

      res.json({
        settings: settingsRows[0] || {
          id: 1,
          baseOrderPrice: 100,
          puneShippingRate: 80,
          maharashtraShippingRate: 150,
          otherStatesShippingRate: 220,
          freeShippingThreshold: 1500,
          advancePaymentEnabled: false,
          advancePaymentPercent: 50,
          pickupAddress: 'WEAVER Studio, Kothrud, Pune, Maharashtra 411038',
          pickupInstructions: 'Collect your order from WEAVER in Pune.',
        },
        materials: materialRows,
        colours: colourRows,
        pincodeRates: pinRows,
        products: productRows,
        razorpayConfigured: isRazorpayConfigured(),
        razorpayKeyId: getRazorpayKeyId(),
        maxFileMb: MAX_FILE_MB,
      });
    } catch (err) {
      console.error('Catalog error:', err);
      res.status(500).json({ error: 'Failed to load WEAVER catalog.' });
    }
  });

  app.post('/api/calculate-shipping', async (req, res) => {
    try {
      await ensureDatabaseSeeded();
      const { deliveryMethod, city, state, pincode, subtotalForThreshold } = req.body || {};
      const [settingsRows, pinRows] = await Promise.all([
        db.select().from(appSettings).where(eq(appSettings.id, 1)).limit(1),
        db.select().from(pincodeRates),
      ]);
      const s = settingsRows[0];
      if (!s) {
        res.status(500).json({ error: 'Shipping settings unavailable.' });
        return;
      }

      const result = calculateShipping({
        deliveryMethod: deliveryMethod === 'shipping' ? 'shipping' : 'pickup',
        city: String(city || ''),
        state: String(state || ''),
        pincode: String(pincode || ''),
        subtotalForThreshold:
          typeof subtotalForThreshold === 'number' ? subtotalForThreshold : null,
        settings: {
          baseOrderPrice: s.baseOrderPrice,
          puneShippingRate: s.puneShippingRate,
          maharashtraShippingRate: s.maharashtraShippingRate,
          otherStatesShippingRate: s.otherStatesShippingRate,
          freeShippingThreshold: s.freeShippingThreshold,
        },
        pincodeRules: pinRows,
      });

      res.json(result);
    } catch (err) {
      console.error('Shipping calculation error:', err);
      res.status(500).json({ error: 'Could not calculate shipping.' });
    }
  });

  // Create custom 3D printing or Photo-to-3D order with file uploads (Customer login compulsory)
  app.post('/api/orders', requireCustomerAuth, (req: CustomerAuthRequest, res) => {
    upload.array('files', 10)(req, res, async (uploadErr) => {
      const uploadedFiles = (req.files as Express.Multer.File[] | undefined) || [];
      const cleanupTempFiles = () => {
        for (const f of uploadedFiles) {
          if (f.path && fs.existsSync(f.path)) {
            fs.unlinkSync(f.path);
          }
        }
      };

      if (uploadErr) {
        cleanupTempFiles();
        res.status(400).json({ error: uploadErr.message || 'File upload failed.' });
        return;
      }

      try {
        await ensureDatabaseSeeded();
        const body = req.body || {};
        const customerName = String(body.customerName || '').trim();
        const customerPhone = String(body.customerPhone || '').trim();
        const customerEmail = String(body.customerEmail || '').trim();
        const customerCity = String(body.customerCity || '').trim();
        const customerPincode = String(body.customerPincode || '').trim();
        const serviceType =
          body.serviceType === 'photo_to_3d' ? 'photo_to_3d' : 'print_file';
        const materialId = Number(body.materialId);
        const colourName = String(body.colourName || '').trim();
        const quantity = Math.max(1, Math.min(500, Number(body.quantity || 1)));
        const widthMm = body.widthMm ? Number(body.widthMm) : null;
        const heightMm = body.heightMm ? Number(body.heightMm) : null;
        const depthMm = body.depthMm ? Number(body.depthMm) : null;
        const preferredFinish = String(body.preferredFinish || 'Standard Matte').trim();
        const knowsWeight = body.knowsWeight === 'true' || body.knowsWeight === true;
        const estimatedWeightGrams =
          knowsWeight && body.estimatedWeightGrams ? Number(body.estimatedWeightGrams) : null;
        const objectGoal = String(body.objectGoal || '').trim();
        const description = String(body.description || '').trim();
        const instructions = String(body.instructions || '').trim();
        const deliveryMethod = body.deliveryMethod === 'shipping' ? 'shipping' : 'pickup';
        const shippingAddress = String(body.shippingAddress || '').trim();
        const shippingCity = String(body.shippingCity || '').trim();
        const shippingState = String(body.shippingState || '').trim();
        const shippingPincode = String(body.shippingPincode || '').trim();
        const shippingLandmark = String(body.shippingLandmark || '').trim();
        const confirmed = body.confirmed === 'true' || body.confirmed === true;

        if (!customerName || !customerPhone || !customerEmail) {
          cleanupTempFiles();
          res.status(400).json({ error: 'Full Name, Contact Number, and Email Address are required.' });
          return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
          cleanupTempFiles();
          res.status(400).json({ error: 'Please enter a valid email address.' });
          return;
        }
        if (!confirmed) {
          cleanupTempFiles();
          res.status(400).json({ error: 'Please confirm that your information and files are correct.' });
          return;
        }
        if (uploadedFiles.length === 0) {
          cleanupTempFiles();
          res.status(400).json({
            error:
              serviceType === 'photo_to_3d'
                ? 'Please upload at least one reference photo or PDF.'
                : 'Please upload at least one 3D model file (STL, 3MF, OBJ, STEP, STP, PLY).',
          });
          return;
        }

        // Validate uploaded extensions match selected service
        for (const f of uploadedFiles) {
          const ext = path.extname(f.originalname).toLowerCase();
          if (serviceType === 'print_file' && !MODEL_EXTENSIONS.has(ext)) {
            cleanupTempFiles();
            res.status(400).json({
              error: `Invalid 3D model file (${f.originalname}). Supported: STL, 3MF, OBJ, STEP, STP, PLY.`,
            });
            return;
          }
          if (serviceType === 'photo_to_3d' && !PHOTO_EXTENSIONS.has(ext)) {
            cleanupTempFiles();
            res.status(400).json({
              error: `Invalid reference file (${f.originalname}). Supported: JPG, JPEG, PNG, WEBP, PDF.`,
            });
            return;
          }
        }

        const [matRows, colRows, settingsRows, pinRows] = await Promise.all([
          db.select().from(materials).where(eq(materials.id, materialId)).limit(1),
          db.select().from(filamentColours).where(eq(filamentColours.name, colourName)).limit(1),
          db.select().from(appSettings).where(eq(appSettings.id, 1)).limit(1),
          db.select().from(pincodeRates),
        ]);

        const mat = matRows[0];
        if (!mat || !mat.active) {
          cleanupTempFiles();
          res.status(400).json({ error: 'Selected material is not available.' });
          return;
        }

        const col = colRows[0];
        if (!col || !col.available) {
          cleanupTempFiles();
          res.status(400).json({
            error: `Selected filament colour (${colourName || 'none'}) is currently out of stock.`,
          });
          return;
        }

        const settings = settingsRows[0]!;
        const estimate = calculatePrintEstimate({
          serviceType,
          knowsWeight,
          estimatedWeightGrams,
          ratePerGram: mat.ratePerGram,
          baseOrderPrice: settings.baseOrderPrice,
        });

        const shippingResult = calculateShipping({
          deliveryMethod,
          city: shippingCity || customerCity,
          state: shippingState,
          pincode: shippingPincode || customerPincode,
          subtotalForThreshold: estimate.subtotal,
          settings: {
            baseOrderPrice: settings.baseOrderPrice,
            puneShippingRate: settings.puneShippingRate,
            maharashtraShippingRate: settings.maharashtraShippingRate,
            otherStatesShippingRate: settings.otherStatesShippingRate,
            freeShippingThreshold: settings.freeShippingThreshold,
          },
          pincodeRules: pinRows,
        });

        if (deliveryMethod === 'shipping') {
          if (!shippingAddress || !shippingCity || !shippingState || !shippingPincode) {
            cleanupTempFiles();
            res.status(400).json({ error: 'Please complete the full shipping address, city, state, and PIN code.' });
            return;
          }
          if (!shippingResult.serviceable) {
            cleanupTempFiles();
            res.status(400).json({ error: shippingResult.message });
            return;
          }
        }

        const estimatedTotal =
          estimate.subtotal !== null ? estimate.subtotal + shippingResult.shippingCharge : null;

        const orderCode = generateOrderCode();
        const trackingToken = crypto.randomBytes(16).toString('hex');
        const orderFolder = path.resolve(STORAGE_ROOT, orderCode);
        if (!orderFolder.startsWith(STORAGE_ROOT + path.sep)) {
          cleanupTempFiles();
          res.status(500).json({ error: 'Invalid order folder path.' });
          return;
        }
        fs.mkdirSync(orderFolder, { recursive: true });

        const authenticatedCustomerId = req.customer!.id;

        const [createdOrder] = await db
          .insert(orders)
          .values({
            customerId: authenticatedCustomerId,
            orderCode,
            trackingToken,
            customerName,
            customerPhone,
            customerEmail,
            customerCity,
            customerPincode,
            serviceType,
            materialId: mat.id,
            materialName: mat.name,
            ratePerGram: mat.ratePerGram,
            colourName: col.name,
            colourHex: col.hex,
            quantity,
            widthMm: Number.isFinite(widthMm) ? widthMm : null,
            heightMm: Number.isFinite(heightMm) ? heightMm : null,
            depthMm: Number.isFinite(depthMm) ? depthMm : null,
            preferredFinish,
            knowsWeight,
            estimatedWeightGrams:
              estimatedWeightGrams && Number.isFinite(estimatedWeightGrams)
                ? Math.round(estimatedWeightGrams)
                : null,
            objectGoal,
            description,
            instructions,
            deliveryMethod,
            shippingAddress,
            shippingCity,
            shippingState,
            shippingPincode,
            shippingLandmark,
            basePrice: estimate.basePrice,
            printingPrice: estimate.printingPrice,
            designCharge: 0,
            shippingCharge: shippingResult.shippingCharge,
            estimatedTotal,
            finalPrice: null,
            requiresManualQuote: estimate.requiresManualQuote,
            status: 'New Request',
            paymentStatus: 'Payment Pending',
          })
          .returning();

        // Automatically keep customer's saved profile up-to-date with their latest details
        await db
          .update(customers)
          .set({
            fullName: customerName,
            phone: customerPhone,
            city: customerCity || 'Pune',
            pincode: customerPincode,
            preferredDeliveryMethod: deliveryMethod,
            ...(deliveryMethod === 'shipping'
              ? {
                  shippingAddress,
                  shippingCity,
                  shippingState,
                  shippingPincode,
                  shippingLandmark,
                }
              : {}),
            updatedAt: new Date(),
          })
          .where(eq(customers.id, authenticatedCustomerId));

        const retentionUntil = new Date(Date.now() + RETENTION_DAYS * 24 * 60 * 60 * 1000);
        const baseUrl = getAppBaseUrl(req);
        const savedFileRecords: Array<{
          id: number;
          originalName: string;
          mimeType: string;
          sizeBytes: number;
          fileKind: string;
          signedUrl: string;
        }> = [];

        for (const f of uploadedFiles) {
          const safeOriginal = sanitizeFilename(f.originalname);
          const storedName = `${crypto.randomUUID()}-${safeOriginal}`;
          const targetPath = resolveSafeOrderFilePath(orderCode, storedName);
          fs.renameSync(f.path, targetPath);

          const ext = path.extname(safeOriginal).toLowerCase();
          const fileKind = MODEL_EXTENSIONS.has(ext)
            ? '3d_model'
            : ext === '.pdf'
              ? 'document'
              : 'reference_image';
          const downloadToken = crypto.randomBytes(24).toString('hex');

          const [fileRow] = await db
            .insert(orderFiles)
            .values({
              orderId: createdOrder.id,
              folderName: orderCode,
              originalName: f.originalname,
              storedName,
              mimeType: f.mimetype || 'application/octet-stream',
              sizeBytes: f.size,
              fileKind,
              downloadToken,
              retentionUntil,
            })
            .returning();

          savedFileRecords.push({
            id: fileRow.id,
            originalName: fileRow.originalName,
            mimeType: fileRow.mimeType,
            sizeBytes: fileRow.sizeBytes,
            fileKind: fileRow.fileKind,
            signedUrl: `${baseUrl}/api/files/signed/${fileRow.id}?token=${downloadToken}`,
          });
        }

        const initialHistoryNote = estimate.requiresManualQuote
          ? 'Order received and queued for WEAVER quotation review.'
          : 'Order received with automatic price estimate.';

        const [historyRow] = await db
          .insert(orderStatusHistory)
          .values({
            orderId: createdOrder.id,
            status: 'New Request',
            note: initialHistoryNote,
          })
          .returning({
            status: orderStatusHistory.status,
            note: orderStatusHistory.note,
            createdAt: orderStatusHistory.createdAt,
          });

        const fullAddress =
          deliveryMethod === 'pickup'
            ? 'Pune Studio Pickup'
            : [shippingAddress, shippingLandmark, shippingCity, shippingState, shippingPincode]
                .filter(Boolean)
                .join(', ');

        const notificationPayload = {
          orderCode,
          customerName,
          customerPhone,
          customerEmail,
          serviceType,
          materialName: mat.name,
          colourName: col.name,
          quantity,
          estimatedWeightGrams: createdOrder.estimatedWeightGrams,
          description: [objectGoal, description, instructions].filter(Boolean).join(' | '),
          deliveryMethod,
          fullAddress,
          estimatedPriceLabel:
            estimatedTotal !== null ? formatINR(estimatedTotal) : 'Quotation Required',
          paymentStatus: createdOrder.paymentStatus,
          fileDownloadLinks: savedFileRecords.map((sf) => ({
            name: sf.originalName,
            url: sf.signedUrl,
          })),
          createdAtIso: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
          adminDashboardUrl: `${baseUrl}/admin.html?order=${orderCode}`,
        };

        const whatsappOrderText = formatWhatsAppOrderText(notificationPayload);

        // Immediately dispatch email (Gmail SMTP / Resend) and WhatsApp Cloud notifications in background
        // so the customer's Thank You & Live Order Progress window opens instantaneously.
        void (async () => {
          try {
            const notificationResults = await dispatchNewOrderNotifications(notificationPayload);
            await db
              .update(orders)
              .set({ notificationLog: JSON.stringify(notificationResults) })
              .where(eq(orders.id, createdOrder.id));
          } catch (notifyErr) {
            console.error('Background order notification error:', notifyErr);
          }
        })();

        const fileMetaList = savedFileRecords.map((f) => ({
          id: f.id,
          originalName: f.originalName,
          sizeBytes: f.sizeBytes,
          fileKind: f.fileKind,
        }));

        res.status(201).json({
          order: {
            orderCode: createdOrder.orderCode,
            trackingToken: createdOrder.trackingToken,
            serviceType: createdOrder.serviceType,
            materialName: createdOrder.materialName,
            colourName: createdOrder.colourName,
            colourHex: createdOrder.colourHex,
            quantity: createdOrder.quantity,
            estimatedWeightGrams: createdOrder.estimatedWeightGrams,
            deliveryMethod: createdOrder.deliveryMethod,
            basePrice: createdOrder.basePrice,
            printingPrice: createdOrder.printingPrice,
            shippingCharge: createdOrder.shippingCharge,
            estimatedTotal: createdOrder.estimatedTotal,
            finalPrice: createdOrder.finalPrice,
            requiresManualQuote: createdOrder.requiresManualQuote,
            status: createdOrder.status,
            paymentStatus: createdOrder.paymentStatus,
            createdAt: createdOrder.createdAt,
          },
          files: fileMetaList,
          notifications: [],
          whatsappOrderText,
          trackedOrder: {
            order: {
              orderCode: createdOrder.orderCode,
              customerName: createdOrder.customerName,
              serviceType: createdOrder.serviceType,
              materialName: createdOrder.materialName,
              colourName: createdOrder.colourName,
              colourHex: createdOrder.colourHex,
              quantity: createdOrder.quantity,
              preferredFinish: createdOrder.preferredFinish,
              estimatedWeightGrams: createdOrder.estimatedWeightGrams,
              deliveryMethod: createdOrder.deliveryMethod,
              shippingCity: createdOrder.shippingCity,
              shippingState: createdOrder.shippingState,
              shippingPincode: createdOrder.shippingPincode,
              basePrice: createdOrder.basePrice,
              printingPrice: createdOrder.printingPrice,
              designCharge: createdOrder.designCharge,
              shippingCharge: createdOrder.shippingCharge,
              estimatedTotal: createdOrder.estimatedTotal,
              finalPrice: createdOrder.finalPrice,
              requiresManualQuote: createdOrder.requiresManualQuote,
              status: createdOrder.status,
              paymentStatus: createdOrder.paymentStatus,
              paymentMode: createdOrder.paymentMode,
              paidAmount: createdOrder.paidAmount,
              paymentLinkUrl: createdOrder.paymentLinkUrl,
              createdAt: createdOrder.createdAt,
              updatedAt: createdOrder.updatedAt,
            },
            files: fileMetaList,
            history: historyRow
              ? [historyRow]
              : [
                  {
                    status: 'New Request',
                    note: initialHistoryNote,
                    createdAt: new Date().toISOString(),
                  },
                ],
            advancePaymentEnabled: settings.advancePaymentEnabled ?? false,
            advancePaymentPercent: settings.advancePaymentPercent ?? 50,
            razorpayConfigured: isRazorpayConfigured(),
            razorpayKeyId: getRazorpayKeyId(),
          },
        });
      } catch (err) {
        cleanupTempFiles();
        console.error('Create order error:', err);
        res.status(500).json({ error: 'Unable to submit order. Please try again.' });
      }
    });
  });

  // Secure token-signed file download route (for admin email/WhatsApp links)
  app.get('/api/files/signed/:fileId', async (req, res) => {
    try {
      const fileId = Number(req.params.fileId);
      const token = String(req.query['token'] || '');
      if (!fileId || !token) {
        res.status(401).json({ error: 'Unauthorized: Missing file token' });
        return;
      }

      const rows = await db
        .select()
        .from(orderFiles)
        .where(eq(orderFiles.id, fileId))
        .limit(1);
      const fileRow = rows[0];
      if (!fileRow) {
        res.status(404).json({ error: 'File not found' });
        return;
      }

      const expectedBuf = Buffer.from(fileRow.downloadToken, 'utf8');
      const providedBuf = Buffer.from(token, 'utf8');
      if (
        expectedBuf.length !== providedBuf.length ||
        !crypto.timingSafeEqual(expectedBuf, providedBuf)
      ) {
        res.status(403).json({ error: 'Forbidden: Invalid download token' });
        return;
      }

      const fullPath = resolveSafeOrderFilePath(fileRow.folderName, fileRow.storedName);
      if (!fs.existsSync(fullPath)) {
        res.status(404).json({ error: 'Stored file missing on disk' });
        return;
      }

      res.download(fullPath, fileRow.originalName);
    } catch (err) {
      console.error('Signed download error:', err);
      res.status(500).json({ error: 'File download failed' });
    }
  });

  // Customer Order Tracking (requires Order ID + Email or Phone verification)
  app.post('/api/orders/track', async (req, res) => {
    try {
      const orderCode = String(req.body?.orderCode || '').trim().toUpperCase();
      const verification = String(req.body?.verification || '').trim();

      if (!orderCode || !verification) {
        res.status(400).json({ error: 'Order ID and email/phone verification are required.' });
        return;
      }

      const rows = await db
        .select()
        .from(orders)
        .where(eq(orders.orderCode, orderCode))
        .limit(1);
      const order = rows[0];

      if (!order || !verifyCustomerOrderAccess(order, verification)) {
        res.status(404).json({
          error: 'No matching order found. Please check your Order ID and verification email or phone.',
        });
        return;
      }

      const [historyRows, fileRows, settingsRows] = await Promise.all([
        db
          .select({
            status: orderStatusHistory.status,
            note: orderStatusHistory.note,
            createdAt: orderStatusHistory.createdAt,
          })
          .from(orderStatusHistory)
          .where(eq(orderStatusHistory.orderId, order.id))
          .orderBy(orderStatusHistory.createdAt),
        db
          .select({
            id: orderFiles.id,
            originalName: orderFiles.originalName,
            sizeBytes: orderFiles.sizeBytes,
            fileKind: orderFiles.fileKind,
          })
          .from(orderFiles)
          .where(eq(orderFiles.orderId, order.id)),
        db.select().from(appSettings).where(eq(appSettings.id, 1)).limit(1),
      ]);

      const settings = settingsRows[0];

      res.json({
        order: {
          orderCode: order.orderCode,
          customerName: order.customerName,
          serviceType: order.serviceType,
          materialName: order.materialName,
          colourName: order.colourName,
          colourHex: order.colourHex,
          quantity: order.quantity,
          preferredFinish: order.preferredFinish,
          estimatedWeightGrams: order.estimatedWeightGrams,
          deliveryMethod: order.deliveryMethod,
          shippingCity: order.shippingCity,
          shippingState: order.shippingState,
          shippingPincode: order.shippingPincode,
          basePrice: order.basePrice,
          printingPrice: order.printingPrice,
          designCharge: order.designCharge,
          shippingCharge: order.shippingCharge,
          estimatedTotal: order.estimatedTotal,
          finalPrice: order.finalPrice,
          requiresManualQuote: order.requiresManualQuote,
          status: order.status,
          paymentStatus: order.paymentStatus,
          paymentMode: order.paymentMode,
          paidAmount: order.paidAmount,
          paymentLinkUrl: order.paymentLinkUrl,
          createdAt: order.createdAt,
          updatedAt: order.updatedAt,
        },
        files: fileRows,
        history: historyRows,
        advancePaymentEnabled: settings?.advancePaymentEnabled ?? false,
        advancePaymentPercent: settings?.advancePaymentPercent ?? 50,
        razorpayConfigured: isRazorpayConfigured(),
        razorpayKeyId: getRazorpayKeyId(),
      });
    } catch (err) {
      console.error('Order tracking error:', err);
      res.status(500).json({ error: 'Unable to retrieve order status.' });
    }
  });

  // Create Razorpay order for verified customer order
  app.post('/api/payments/create-order', async (req, res) => {
    try {
      const orderCode = String(req.body?.orderCode || '').trim().toUpperCase();
      const verification = String(req.body?.verification || '').trim();
      const requestedMode = req.body?.paymentMode === 'advance' ? 'advance' : 'full';

      const rows = await db
        .select()
        .from(orders)
        .where(eq(orders.orderCode, orderCode))
        .limit(1);
      const order = rows[0];

      if (!order || !verifyCustomerOrderAccess(order, verification)) {
        res.status(403).json({ error: 'Unauthorized order payment request.' });
        return;
      }

      if (order.paymentStatus === 'Payment Successful') {
        res.status(400).json({ error: 'This order has already been paid in full.' });
        return;
      }

      const payableTotal = order.finalPrice ?? order.estimatedTotal;
      if (!payableTotal || payableTotal < 100) {
        res.status(400).json({
          error: 'Final quotation is pending review from WEAVER before payment can begin.',
        });
        return;
      }

      const settingsRows = await db.select().from(appSettings).where(eq(appSettings.id, 1)).limit(1);
      const settings = settingsRows[0];
      let amountToCharge = payableTotal - (order.paidAmount || 0);
      let mode: 'full' | 'advance' = 'full';

      if (
        requestedMode === 'advance' &&
        settings?.advancePaymentEnabled &&
        order.paidAmount === 0
      ) {
        mode = 'advance';
        amountToCharge = Math.max(
          100,
          Math.round((payableTotal * (settings.advancePaymentPercent || 50)) / 100),
        );
      }

      if (!isRazorpayConfigured()) {
        res.status(503).json({
          error:
            'Razorpay credentials are not configured yet on the server (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET).',
        });
        return;
      }

      const rzp = await createRazorpayOrder({
        amountInRupees: amountToCharge,
        orderCode: order.orderCode,
        customerEmail: order.customerEmail,
        customerPhone: order.customerPhone,
      });

      await db
        .update(orders)
        .set({
          razorpayOrderId: rzp.razorpayOrderId,
          paymentMode: mode,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, order.id));

      res.json({
        ...rzp,
        amountInRupees: amountToCharge,
        paymentMode: mode,
        customerName: order.customerName,
        customerEmail: order.customerEmail,
        customerPhone: order.customerPhone,
      });
    } catch (err) {
      console.error('Create Razorpay order error:', err);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to initiate Razorpay checkout.',
      });
    }
  });

  // Verify Razorpay checkout completion by verifying signature AND querying Razorpay API
  app.post('/api/payments/verify', async (req, res) => {
    try {
      const { orderCode, verification, razorpayOrderId, razorpayPaymentId, razorpaySignature } =
        req.body || {};

      const rows = await db
        .select()
        .from(orders)
        .where(eq(orders.orderCode, String(orderCode || '').trim().toUpperCase()))
        .limit(1);
      const order = rows[0];

      if (!order || !verifyCustomerOrderAccess(order, String(verification || ''))) {
        res.status(403).json({ error: 'Unauthorized verification attempt.' });
        return;
      }

      if (order.razorpayOrderId !== razorpayOrderId) {
        res.status(400).json({ error: 'Razorpay order ID mismatch.' });
        return;
      }

      const validSig = verifyRazorpayPaymentSignature({
        razorpayOrderId: String(razorpayOrderId || ''),
        razorpayPaymentId: String(razorpayPaymentId || ''),
        razorpaySignature: String(razorpaySignature || ''),
      });

      if (!validSig) {
        res.status(400).json({ error: 'Invalid payment signature.' });
        return;
      }

      const keyId = process.env['RAZORPAY_KEY_ID'];
      const keySecret = process.env['RAZORPAY_KEY_SECRET'];
      if (!keyId || !keySecret) {
        res.status(503).json({ error: 'Razorpay server keys missing.' });
        return;
      }

      const instance = new Razorpay({ key_id: keyId, key_secret: keySecret });
      const paymentDetails = await instance.payments.fetch(String(razorpayPaymentId));

      if (paymentDetails.status !== 'captured' && paymentDetails.status !== 'authorized') {
        res.status(400).json({
          error: `Payment status is "${paymentDetails.status}". Order remains pending until captured.`,
        });
        return;
      }

      const paidRupees = Math.round(Number(paymentDetails.amount || 0) / 100);
      const totalPaid = (order.paidAmount || 0) + paidRupees;
      const totalDue = order.finalPrice ?? order.estimatedTotal ?? totalPaid;
      const newPayStatus = totalPaid >= totalDue ? 'Payment Successful' : 'Advance Paid';

      await db
        .update(orders)
        .set({
          paymentStatus: newPayStatus,
          paidAmount: totalPaid,
          razorpayPaymentId: String(razorpayPaymentId),
          status: 'Payment Received',
          updatedAt: new Date(),
        })
        .where(eq(orders.id, order.id));

      await db.insert(orderStatusHistory).values({
        orderId: order.id,
        status: 'Payment Received',
        note: `Server-verified payment ₹${paidRupees} (${razorpayPaymentId})`,
      });

      res.json({
        verified: true,
        paymentStatus: newPayStatus,
        paidAmount: totalPaid,
      });
    } catch (err) {
      console.error('Payment verify error:', err);
      res.status(500).json({ error: 'Payment verification failed.' });
    }
  });

  // =========================================================================
  // ADMIN AUTH (Password Session + Google Sign-In Allowlist)
  // =========================================================================

  function setAdminSessionCookie(
    req: express.Request,
    res: express.Response,
    token: string,
  ): void {
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.cookie(ADMIN_SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      path: '/',
      maxAge: 12 * 60 * 60 * 1000,
      sameSite: isHttps ? 'none' : 'lax',
      secure: isHttps,
    });
  }

  function clearAdminSessionCookie(req: express.Request, res: express.Response): void {
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.clearCookie(ADMIN_SESSION_COOKIE_NAME, {
      httpOnly: true,
      path: '/',
      sameSite: isHttps ? 'none' : 'lax',
      secure: isHttps,
    });
  }

  app.use('/api/admin', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/admin/auth-status', async (req, res) => {
    try {
      const envOverrideActive = Boolean(process.env['ADMIN_PASSWORD']?.trim());
      const [{ total }] = await db.select({ total: count() }).from(adminCredentials);
      const cookieToken = extractCookieToken(req.headers.cookie);
      const cookieSession = cookieToken ? verifyAdminSessionToken(cookieToken) : null;
      res.json({
        passwordConfigured: envOverrideActive || Number(total) > 0,
        envOverrideActive,
        primaryAdminEmail: PRIMARY_ADMIN_EMAIL,
        authenticated: Boolean(cookieSession),
      });
    } catch (err) {
      console.error('Admin auth-status error:', err);
      res.status(500).json({ error: 'Failed to check admin setup status.' });
    }
  });

  app.post('/api/admin/bootstrap-password', async (req, res) => {
    try {
      if (process.env['ADMIN_PASSWORD']?.trim()) {
        res.status(409).json({
          error: 'Admin password is already managed by the server ADMIN_PASSWORD secret.',
        });
        return;
      }
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');

      if (!isAdminEmail(email)) {
        res.status(403).json({ error: 'Only an authorized WEAVER admin email can claim access.' });
        return;
      }
      if (password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
        return;
      }

      const result = await db.transaction(async (tx) => {
        const [{ total }] = await tx.select({ total: count() }).from(adminCredentials);
        if (Number(total) > 0) {
          return 'ALREADY_CONFIGURED' as const;
        }
        await tx.insert(adminCredentials).values({
          email,
          passwordHash: hashAdminPassword(password),
        });
        return 'CREATED' as const;
      });

      if (result === 'ALREADY_CONFIGURED') {
        res.status(409).json({ error: 'Admin password is already configured. Please sign in.' });
        return;
      }

      const token = createAdminSessionToken(email);
      setAdminSessionCookie(req, res, token);
      res.status(201).json({ token, email });
    } catch (err) {
      console.error('Bootstrap admin password error:', err);
      res.status(500).json({ error: 'Failed to set initial admin password.' });
    }
  });

  app.post('/api/admin/login', async (req, res) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');

      if (!isAdminEmail(email) || !password) {
        res.status(401).json({ error: 'Invalid admin email or password.' });
        return;
      }

      if (process.env['ADMIN_PASSWORD']?.trim()) {
        if (!verifyEnvAdminPassword(password)) {
          res.status(401).json({ error: 'Invalid admin email or password.' });
          return;
        }
        const token = createAdminSessionToken(email);
        setAdminSessionCookie(req, res, token);
        res.json({ token, email });
        return;
      }

      const [cred] = await db
        .select()
        .from(adminCredentials)
        .where(eq(adminCredentials.email, email));
      if (!cred || !verifyAdminPassword(password, cred.passwordHash)) {
        res.status(401).json({ error: 'Invalid admin email or password.' });
        return;
      }

      const token = createAdminSessionToken(email);
      setAdminSessionCookie(req, res, token);
      res.json({ token, email });
    } catch (err) {
      console.error('Admin login error:', err);
      res.status(500).json({ error: 'Admin sign-in failed.' });
    }
  });

  app.post('/api/admin/logout', (req, res) => {
    clearAdminSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.post('/api/admin/change-password', requireAdmin, async (req: AuthRequest, res) => {
    try {
      if (process.env['ADMIN_PASSWORD']?.trim()) {
        res.status(409).json({
          error: 'Password is controlled by the ADMIN_PASSWORD secret. Update it in Settings -> Secrets.',
        });
        return;
      }
      const currentPassword = String(req.body?.currentPassword || '');
      const newPassword = String(req.body?.newPassword || '');
      if (newPassword.length < 8 || newPassword.length > 128) {
        res.status(400).json({ error: 'New password must be between 8 and 128 characters.' });
        return;
      }

      const email = (req.user?.email || '').trim().toLowerCase();
      const [existing] = await db
        .select()
        .from(adminCredentials)
        .where(eq(adminCredentials.email, email));

      const isPasswordSession = Boolean(req.user && 'authType' in req.user);
      if (existing && isPasswordSession && !verifyAdminPassword(currentPassword, existing.passwordHash)) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }

      const nextHash = hashAdminPassword(newPassword);
      await db
        .insert(adminCredentials)
        .values({ email, passwordHash: nextHash })
        .onConflictDoUpdate({
          target: adminCredentials.email,
          set: { passwordHash: nextHash, updatedAt: new Date() },
        });

      res.json({ updated: true });
    } catch (err) {
      console.error('Change admin password error:', err);
      res.status(500).json({ error: 'Failed to update admin password.' });
    }
  });

  // =========================================================================
  // PROTECTED ADMIN ROUTES (Session Token or Firebase Auth + Allowlist Check)
  // =========================================================================

  app.get('/api/admin/me', requireAdmin, async (req: AuthRequest, res) => {
    try {
      await ensureDatabaseSeeded();
      const uid = req.user!.uid;
      const email = req.user!.email || '';
      await db
        .insert(users)
        .values({ uid, email, role: 'admin' })
        .onConflictDoUpdate({
          target: users.uid,
          set: { email, role: 'admin' },
        });

      res.json({
        admin: { uid, email },
        integrations: getIntegrationConfigStatus(),
      });
    } catch (err) {
      console.error('Admin me error:', err);
      res.status(500).json({ error: 'Failed to verify admin profile.' });
    }
  });

  app.post('/api/admin/test-notifications', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const baseUrl = getAppBaseUrl(req);
      const results = await dispatchNewOrderNotifications({
        orderCode: 'WVR-TEST-0001',
        customerName: 'WEAVER Test Customer',
        customerPhone: '+91 9665082126',
        customerEmail: process.env['ADMIN_NOTIFICATION_EMAIL'] || 'weaverstudio4@gmail.com',
        serviceType: 'print_file',
        materialName: 'PLA',
        colourName: 'Coral',
        quantity: 1,
        estimatedWeightGrams: 50,
        description: 'Live notification channel verification from WEAVER Admin Console',
        deliveryMethod: 'pickup',
        fullAddress: 'Pune Studio Pickup',
        estimatedPriceLabel: '₹400',
        paymentStatus: 'Payment Pending',
        fileDownloadLinks: [],
        createdAtIso: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
        adminDashboardUrl: `${baseUrl}/admin.html`,
      });
      res.json({ results });
    } catch (err) {
      console.error('Test notifications error:', err);
      res.status(500).json({ error: 'Failed to test notification channels.' });
    }
  });

  app.get('/api/admin/orders', requireAdmin, async (req: AuthRequest, res) => {
    try {
      await ensureDatabaseSeeded();
      const q = String(req.query['q'] || '').trim().toLowerCase();
      const statusFilter = String(req.query['status'] || '').trim();

      const allOrders = await db.select().from(orders).orderBy(desc(orders.createdAt));
      const allFiles = await db.select().from(orderFiles);
      const allHistory = await db
        .select()
        .from(orderStatusHistory)
        .orderBy(orderStatusHistory.createdAt);

      const filesByOrderId = new Map<number, typeof allFiles>();
      for (const f of allFiles) {
        const list = filesByOrderId.get(f.orderId) || [];
        list.push(f);
        filesByOrderId.set(f.orderId, list);
      }

      const historyByOrderId = new Map<number, typeof allHistory>();
      for (const h of allHistory) {
        const list = historyByOrderId.get(h.orderId) || [];
        list.push(h);
        historyByOrderId.set(h.orderId, list);
      }

      const overview = {
        totalOrders: allOrders.length,
        newOrders: allOrders.filter((o) => o.status === 'New Request').length,
        pendingQuotations: allOrders.filter(
          (o) =>
            o.status === 'New Request' ||
            o.status === 'Under Review' ||
            (o.requiresManualQuote && !o.finalPrice),
        ).length,
        inProduction: allOrders.filter((o) =>
          ['Printing', 'Quality Check'].includes(o.status),
        ).length,
        completedOrders: allOrders.filter((o) => o.status === 'Completed').length,
        totalCollectedPayments: allOrders.reduce((sum, o) => sum + (o.paidAmount || 0), 0),
      };

      const filtered = allOrders.filter((o) => {
        if (statusFilter && statusFilter !== 'ALL' && o.status !== statusFilter) {
          return false;
        }
        if (q) {
          const hay = `${o.orderCode} ${o.customerName} ${o.customerEmail} ${o.customerPhone}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      const enriched = filtered.map((o) => ({
        ...o,
        files: (filesByOrderId.get(o.id) || []).map((f) => ({
          id: f.id,
          originalName: f.originalName,
          mimeType: f.mimeType,
          sizeBytes: f.sizeBytes,
          fileKind: f.fileKind,
          retentionUntil: f.retentionUntil,
        })),
        history: historyByOrderId.get(o.id) || [],
        notifications: (() => {
          try {
            return JSON.parse(o.notificationLog || '[]');
          } catch {
            return [];
          }
        })(),
      }));

      res.json({ overview, orders: enriched });
    } catch (err) {
      console.error('Admin orders list error:', err);
      res.status(500).json({ error: 'Failed to load orders.' });
    }
  });

  app.patch('/api/admin/orders/:orderCode', requireAdmin, async (req: AuthRequest, res) => {
    try {
      const orderCode = String(req.params['orderCode'] || '').trim().toUpperCase();
      const rows = await db
        .select()
        .from(orders)
        .where(eq(orders.orderCode, orderCode))
        .limit(1);
      const existing = rows[0];
      if (!existing) {
        res.status(404).json({ error: 'Order not found' });
        return;
      }

      const body = req.body || {};
      const nextStatus =
        typeof body.status === 'string' &&
        (ORDER_STATUSES as readonly string[]).includes(body.status)
          ? body.status
          : existing.status;

      const designCharge =
        body.designCharge !== undefined ? Math.max(0, Number(body.designCharge)) : existing.designCharge;
      const shippingCharge =
        body.shippingCharge !== undefined
          ? Math.max(0, Number(body.shippingCharge))
          : existing.shippingCharge;
      const finalPrice =
        body.finalPrice !== undefined && body.finalPrice !== null && body.finalPrice !== ''
          ? Math.max(100, Number(body.finalPrice))
          : existing.finalPrice;
      const internalNotes =
        typeof body.internalNotes === 'string' ? body.internalNotes : existing.internalNotes;
      const paymentStatus =
        typeof body.paymentStatus === 'string' ? body.paymentStatus : existing.paymentStatus;
      const paymentMode =
        body.paymentMode === 'advance' || body.paymentMode === 'full'
          ? body.paymentMode
          : existing.paymentMode;

      const [updated] = await db
        .update(orders)
        .set({
          status: nextStatus,
          designCharge,
          shippingCharge,
          finalPrice,
          internalNotes,
          paymentStatus,
          paymentMode,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, existing.id))
        .returning();

      if (nextStatus !== existing.status || body.statusNote) {
        await db.insert(orderStatusHistory).values({
          orderId: existing.id,
          status: nextStatus,
          note: String(body.statusNote || `Status updated to ${nextStatus} by admin.`),
        });
      }

      res.json({ order: updated });
    } catch (err) {
      console.error('Admin update order error:', err);
      res.status(500).json({ error: 'Failed to update order.' });
    }
  });

  app.post('/api/admin/orders/:orderCode/generate-payment-link', requireAdmin, async (req, res) => {
    try {
      const orderCode = String(req.params['orderCode'] || '').trim().toUpperCase();
      const rows = await db
        .select()
        .from(orders)
        .where(eq(orders.orderCode, orderCode))
        .limit(1);
      const order = rows[0];
      if (!order) {
        res.status(404).json({ error: 'Order not found' });
        return;
      }

      const amount = order.finalPrice ?? order.estimatedTotal;
      if (!amount || amount < 100) {
        res.status(400).json({ error: 'Please set a Final Price (min ₹100) before generating a payment link.' });
        return;
      }

      const baseUrl = getAppBaseUrl(req);
      let paymentLinkUrl = `${baseUrl}/?view=track&order=${order.orderCode}&token=${order.trackingToken}`;

      if (isRazorpayConfigured()) {
        try {
          const instance = new Razorpay({
            key_id: process.env['RAZORPAY_KEY_ID']!,
            key_secret: process.env['RAZORPAY_KEY_SECRET']!,
          });
          const linkRes = await instance.paymentLink.create({
            amount: Math.round(amount * 100),
            currency: 'INR',
            description: `WEAVER 3D Print Order ${order.orderCode}`,
            customer: {
              name: order.customerName,
              email: order.customerEmail,
              contact: order.customerPhone,
            },
            notify: { sms: false, email: false },
            reference_id: order.orderCode,
          });
          if (linkRes?.short_url) {
            paymentLinkUrl = linkRes.short_url;
          }
        } catch (rzpErr) {
          console.warn('Razorpay Payment Link fallback to secure tracking checkout URL:', rzpErr);
        }
      }

      await db
        .update(orders)
        .set({
          paymentLinkUrl,
          status: order.status === 'New Request' || order.status === 'Under Review' ? 'Awaiting Payment' : order.status,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, order.id));

      res.json({ paymentLinkUrl });
    } catch (err) {
      console.error('Generate payment link error:', err);
      res.status(500).json({ error: 'Failed to generate payment link.' });
    }
  });

  app.post('/api/admin/orders/:orderCode/send-quotation', requireAdmin, async (req, res) => {
    try {
      const orderCode = String(req.params['orderCode'] || '').trim().toUpperCase();
      const rows = await db
        .select()
        .from(orders)
        .where(eq(orders.orderCode, orderCode))
        .limit(1);
      const order = rows[0];
      if (!order) {
        res.status(404).json({ error: 'Order not found' });
        return;
      }

      const finalAmount = order.finalPrice ?? order.estimatedTotal;
      if (!finalAmount || finalAmount < 100) {
        res.status(400).json({ error: 'Set Final Price before sending a quotation email.' });
        return;
      }

      const baseUrl = getAppBaseUrl(req);
      const checkoutUrl =
        order.paymentLinkUrl ||
        `${baseUrl}/?view=track&order=${order.orderCode}&token=${order.trackingToken}`;

      const emailHtml = buildOrderEmailHtml(
        {
          orderCode: order.orderCode,
          customerName: order.customerName,
          customerPhone: order.customerPhone,
          customerEmail: order.customerEmail,
          serviceType: order.serviceType,
          materialName: order.materialName,
          colourName: order.colourName,
          quantity: order.quantity,
          estimatedWeightGrams: order.estimatedWeightGrams,
          description: `Final Quotation: ${formatINR(finalAmount)} (Design: ${formatINR(order.designCharge)}, Shipping: ${formatINR(order.shippingCharge)}). Pay securely here: ${checkoutUrl}`,
          deliveryMethod: order.deliveryMethod,
          fullAddress: order.shippingAddress || 'Pune Studio Pickup',
          estimatedPriceLabel: formatINR(finalAmount),
          paymentStatus: order.paymentStatus,
          fileDownloadLinks: [],
          createdAtIso: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
          adminDashboardUrl: checkoutUrl,
        },
        `Your WEAVER Quotation for ${order.orderCode} is Ready`,
      );

      const emailResult = await sendEmailDirect({
        to: order.customerEmail,
        subject: `WEAVER Quotation Ready — ${order.orderCode} (${formatINR(finalAmount)})`,
        html: emailHtml,
      });

      const gmailSubject = `WEAVER Quotation Ready — ${order.orderCode} (${formatINR(finalAmount)})`;
      const gmailBody = [
        `Hi ${order.customerName},`,
        '',
        `Your custom 3D printing quotation from WEAVER is ready for Order ${order.orderCode}.`,
        '',
        `Material & Colour: ${order.materialName} · ${order.colourName}`,
        `Quantity: ${order.quantity} pcs`,
        `Final Quotation: ${formatINR(finalAmount)}`,
        '',
        `View your order & proceed securely here:`,
        checkoutUrl,
        '',
        'Thank you,',
        'WEAVER Studio · Pune',
        'WhatsApp: +91 9665082126',
      ].join('\n');
      const gmailDraftUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
        order.customerEmail,
      )}&su=${encodeURIComponent(gmailSubject)}&body=${encodeURIComponent(gmailBody)}`;

      await db
        .update(orders)
        .set({
          status: 'Quotation Sent',
          paymentLinkUrl: checkoutUrl,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, order.id));

      await db.insert(orderStatusHistory).values({
        orderId: order.id,
        status: 'Quotation Sent',
        note:
          emailResult.status === 'sent'
            ? `Quotation (${formatINR(finalAmount)}) emailed to customer.`
            : `Quotation (${formatINR(finalAmount)}) prepared for customer.`,
      });

      res.json({ emailResult, checkoutUrl, gmailDraftUrl });
    } catch (err) {
      console.error('Send quotation error:', err);
      res.status(500).json({ error: 'Failed to send quotation.' });
    }
  });

  // Admin file download / image preview (authenticated!)
  app.get('/api/admin/orders/:orderCode/files/:fileId', requireAdmin, async (req, res) => {
    try {
      const orderCode = String(req.params['orderCode'] || '').trim().toUpperCase();
      const fileId = Number(req.params['fileId']);
      const inline = req.query['inline'] === '1';

      const rows = await db
        .select()
        .from(orderFiles)
        .where(eq(orderFiles.id, fileId))
        .limit(1);
      const fileRow = rows[0];
      if (!fileRow || fileRow.folderName !== orderCode) {
        res.status(404).json({ error: 'Order file not found' });
        return;
      }

      const fullPath = resolveSafeOrderFilePath(fileRow.folderName, fileRow.storedName);
      if (!fs.existsSync(fullPath)) {
        res.status(404).json({ error: 'File missing on storage volume' });
        return;
      }

      if (inline) {
        res.setHeader('Content-Type', fileRow.mimeType || 'application/octet-stream');
        res.sendFile(fullPath);
      } else {
        res.download(fullPath, fileRow.originalName);
      }
    } catch (err) {
      console.error('Admin file fetch error:', err);
      res.status(500).json({ error: 'Failed to retrieve file.' });
    }
  });

  // Download ALL files of an order as a single ZIP archive
  app.get('/api/admin/orders/:orderCode/files-zip', requireAdmin, async (req, res) => {
    try {
      const orderCode = String(req.params['orderCode'] || '').trim().toUpperCase();
      const orderRows = await db
        .select()
        .from(orders)
        .where(eq(orders.orderCode, orderCode))
        .limit(1);
      const order = orderRows[0];
      if (!order) {
        res.status(404).json({ error: 'Order not found' });
        return;
      }

      const fileRows = await db
        .select()
        .from(orderFiles)
        .where(eq(orderFiles.orderId, order.id));

      if (fileRows.length === 0) {
        res.status(404).json({ error: 'No uploaded files for this order.' });
        return;
      }

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${orderCode}-files.zip"`);

      const archive = archiver('zip', { zlib: { level: 6 } });
      archive.on('error', (err: Error) => {
        console.error('Archive error:', err);
        if (!res.headersSent) res.status(500).end();
      });
      archive.pipe(res);

      for (const f of fileRows) {
        const fullPath = resolveSafeOrderFilePath(f.folderName, f.storedName);
        if (fs.existsSync(fullPath)) {
          archive.file(fullPath, { name: f.originalName });
        }
      }

      await archive.finalize();
    } catch (err) {
      console.error('ZIP download error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Failed to build ZIP archive.' });
      }
    }
  });

  // Admin Catalog, Materials, Filament Colours, Shipping Rates & Products CRUD
  app.get('/api/admin/catalog', requireAdmin, async (_req, res) => {
    try {
      await ensureDatabaseSeeded();
      const [settingsRows, materialRows, colourRows, pinRows, productRows] = await Promise.all([
        db.select().from(appSettings).where(eq(appSettings.id, 1)).limit(1),
        db.select().from(materials).orderBy(materials.sortOrder, materials.id),
        db.select().from(filamentColours).orderBy(filamentColours.sortOrder, filamentColours.id),
        db.select().from(pincodeRates).orderBy(pincodeRates.pincode),
        db.select().from(products).orderBy(products.id),
      ]);

      res.json({
        settings: settingsRows[0],
        materials: materialRows,
        colours: colourRows,
        pincodeRates: pinRows,
        products: productRows,
      });
    } catch (err) {
      console.error('Admin catalog error:', err);
      res.status(500).json({ error: 'Failed to load admin catalog.' });
    }
  });

  app.post('/api/admin/materials', requireAdmin, async (req, res) => {
    try {
      const name = String(req.body?.name || '').trim();
      const ratePerGram = Math.max(1, Number(req.body?.ratePerGram || 6));
      const description = String(req.body?.description || '').trim();
      if (!name || !description) {
        res.status(400).json({ error: 'Material name and description are required.' });
        return;
      }
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const [created] = await db
        .insert(materials)
        .values({ slug, name, ratePerGram, description, active: true, sortOrder: 10 })
        .returning();
      res.status(201).json({ material: created });
    } catch (err) {
      console.error('Add material error:', err);
      res.status(500).json({ error: 'Failed to create material.' });
    }
  });

  app.patch('/api/admin/materials/:id', requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params['id']);
      const { name, ratePerGram, description, active } = req.body || {};
      const [updated] = await db
        .update(materials)
        .set({
          ...(typeof name === 'string' && name.trim() ? { name: name.trim() } : {}),
          ...(ratePerGram !== undefined ? { ratePerGram: Math.max(1, Number(ratePerGram)) } : {}),
          ...(typeof description === 'string' ? { description } : {}),
          ...(typeof active === 'boolean' ? { active } : {}),
        })
        .where(eq(materials.id, id))
        .returning();
      res.json({ material: updated });
    } catch (err) {
      console.error('Update material error:', err);
      res.status(500).json({ error: 'Failed to update material.' });
    }
  });

  app.post('/api/admin/colours', requireAdmin, async (req, res) => {
    try {
      const name = String(req.body?.name || '').trim();
      const hex = String(req.body?.hex || '#FF684A').trim();
      const isTransparent = Boolean(req.body?.isTransparent);
      if (!name) {
        res.status(400).json({ error: 'Colour name is required.' });
        return;
      }
      const [created] = await db
        .insert(filamentColours)
        .values({ name, hex, isTransparent, available: true, sortOrder: 30 })
        .returning();
      res.status(201).json({ colour: created });
    } catch (err) {
      console.error('Add colour error:', err);
      res.status(500).json({ error: 'Failed to add filament colour.' });
    }
  });

  app.patch('/api/admin/colours/:id', requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params['id']);
      const { available, hex, name } = req.body || {};
      const [updated] = await db
        .update(filamentColours)
        .set({
          ...(typeof available === 'boolean' ? { available } : {}),
          ...(typeof hex === 'string' ? { hex } : {}),
          ...(typeof name === 'string' && name.trim() ? { name: name.trim() } : {}),
        })
        .where(eq(filamentColours.id, id))
        .returning();
      res.json({ colour: updated });
    } catch (err) {
      console.error('Update colour error:', err);
      res.status(500).json({ error: 'Failed to update colour.' });
    }
  });

  app.patch('/api/admin/settings', requireAdmin, async (req, res) => {
    try {
      const b = req.body || {};
      const [updated] = await db
        .update(appSettings)
        .set({
          ...(b.baseOrderPrice !== undefined
            ? { baseOrderPrice: Math.max(100, Number(b.baseOrderPrice)) }
            : {}),
          ...(b.puneShippingRate !== undefined
            ? { puneShippingRate: Math.max(0, Number(b.puneShippingRate)) }
            : {}),
          ...(b.maharashtraShippingRate !== undefined
            ? { maharashtraShippingRate: Math.max(0, Number(b.maharashtraShippingRate)) }
            : {}),
          ...(b.otherStatesShippingRate !== undefined
            ? { otherStatesShippingRate: Math.max(0, Number(b.otherStatesShippingRate)) }
            : {}),
          ...(b.freeShippingThreshold !== undefined
            ? {
                freeShippingThreshold:
                  b.freeShippingThreshold === null || b.freeShippingThreshold === ''
                    ? null
                    : Math.max(0, Number(b.freeShippingThreshold)),
              }
            : {}),
          ...(typeof b.advancePaymentEnabled === 'boolean'
            ? { advancePaymentEnabled: b.advancePaymentEnabled }
            : {}),
          ...(b.advancePaymentPercent !== undefined
            ? { advancePaymentPercent: Math.min(90, Math.max(10, Number(b.advancePaymentPercent))) }
            : {}),
          ...(typeof b.pickupAddress === 'string' ? { pickupAddress: b.pickupAddress } : {}),
          ...(typeof b.pickupInstructions === 'string'
            ? { pickupInstructions: b.pickupInstructions }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(appSettings.id, 1))
        .returning();
      res.json({ settings: updated });
    } catch (err) {
      console.error('Update settings error:', err);
      res.status(500).json({ error: 'Failed to update pricing and shipping settings.' });
    }
  });

  app.post('/api/admin/pincode-rates', requireAdmin, async (req, res) => {
    try {
      const pincode = String(req.body?.pincode || '').trim();
      const city = String(req.body?.city || '').trim();
      const state = String(req.body?.state || '').trim();
      const rate = Math.max(0, Number(req.body?.rate || 0));
      const serviceable = req.body?.serviceable !== false;
      const note = String(req.body?.note || '').trim();

      if (!/^[1-9][0-9]{5}$/.test(pincode)) {
        res.status(400).json({ error: 'Enter a valid 6-digit Indian PIN code.' });
        return;
      }

      const [saved] = await db
        .insert(pincodeRates)
        .values({ pincode, city, state, rate, serviceable, note })
        .onConflictDoUpdate({
          target: pincodeRates.pincode,
          set: { city, state, rate, serviceable, note },
        })
        .returning();
      res.status(201).json({ pincodeRate: saved });
    } catch (err) {
      console.error('Save PIN rate error:', err);
      res.status(500).json({ error: 'Failed to save PIN code rate.' });
    }
  });

  app.delete('/api/admin/pincode-rates/:id', requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params['id']);
      await db.delete(pincodeRates).where(eq(pincodeRates.id, id));
      res.json({ deleted: true });
    } catch (err) {
      console.error('Delete PIN rate error:', err);
      res.status(500).json({ error: 'Failed to delete PIN rate.' });
    }
  });

  app.post('/api/admin/products', requireAdmin, async (req, res) => {
    try {
      const name = String(req.body?.name || '').trim();
      const category = String(req.body?.category || 'Personalised Products').trim();
      const description = String(req.body?.description || '').trim();
      const basePrice = Math.max(100, Number(req.body?.basePrice || 400));
      const defaultWeightGrams = Math.max(10, Number(req.body?.defaultWeightGrams || 50));
      const imageUrl = String(req.body?.imageUrl || '').trim();

      if (!name || !description) {
        res.status(400).json({ error: 'Product name and description are required.' });
        return;
      }

      const [created] = await db
        .insert(products)
        .values({
          name,
          category,
          description,
          basePrice,
          defaultWeightGrams,
          imageUrl,
          active: true,
        })
        .returning();
      res.status(201).json({ product: created });
    } catch (err) {
      console.error('Create product error:', err);
      res.status(500).json({ error: 'Failed to create product.' });
    }
  });

  app.patch('/api/admin/products/:id', requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params['id']);
      const b = req.body || {};
      const [updated] = await db
        .update(products)
        .set({
          ...(typeof b.name === 'string' && b.name.trim() ? { name: b.name.trim() } : {}),
          ...(typeof b.category === 'string' ? { category: b.category } : {}),
          ...(typeof b.description === 'string' ? { description: b.description } : {}),
          ...(b.basePrice !== undefined ? { basePrice: Math.max(100, Number(b.basePrice)) } : {}),
          ...(b.defaultWeightGrams !== undefined
            ? { defaultWeightGrams: Math.max(1, Number(b.defaultWeightGrams)) }
            : {}),
          ...(typeof b.active === 'boolean' ? { active: b.active } : {}),
        })
        .where(eq(products.id, id))
        .returning();
      res.json({ product: updated });
    } catch (err) {
      console.error('Update product error:', err);
      res.status(500).json({ error: 'Failed to update product.' });
    }
  });

  app.delete('/api/admin/products/:id', requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params['id']);
      await db.delete(products).where(eq(products.id, id));
      res.json({ deleted: true });
    } catch (err) {
      console.error('Delete product error:', err);
      res.status(500).json({ error: 'Failed to delete product.' });
    }
  });

  // Vite dev middleware in development, static dist in production
  const isProd = process.env['NODE_ENV'] === 'production';
  if (!isProd) {
    app.get('/admin', (_req, res) => {
      res.redirect('/admin.html');
    });
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get(['/admin', '/admin.html'], (_req, res) => {
      res.sendFile(path.resolve(distPath, 'admin.html'));
    });
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`WEAVER server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});

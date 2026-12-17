import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  role: text('role').notNull().default('customer'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const adminCredentials = pgTable('admin_credentials', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const customers = pgTable('customers', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  fullName: text('full_name').notNull(),
  phone: text('phone').notNull(),
  city: text('city').notNull().default('Pune'),
  pincode: text('pincode').notNull().default(''),
  shippingAddress: text('shipping_address').notNull().default(''),
  shippingCity: text('shipping_city').notNull().default('Pune'),
  shippingState: text('shipping_state').notNull().default('Maharashtra'),
  shippingPincode: text('shipping_pincode').notNull().default(''),
  shippingLandmark: text('shipping_landmark').notNull().default(''),
  preferredDeliveryMethod: text('preferred_delivery_method').notNull().default('pickup'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const appSettings = pgTable('app_settings', {
  id: integer('id').primaryKey(),
  baseOrderPrice: integer('base_order_price').notNull().default(100),
  puneShippingRate: integer('pune_shipping_rate').notNull().default(80),
  maharashtraShippingRate: integer('maharashtra_shipping_rate').notNull().default(150),
  otherStatesShippingRate: integer('other_states_shipping_rate').notNull().default(220),
  freeShippingThreshold: integer('free_shipping_threshold'),
  advancePaymentEnabled: boolean('advance_payment_enabled').notNull().default(false),
  advancePaymentPercent: integer('advance_payment_percent').notNull().default(50),
  pickupAddress: text('pickup_address')
    .notNull()
    .default('WEAVER Studio, Kothrud, Pune, Maharashtra 411038'),
  pickupInstructions: text('pickup_instructions')
    .notNull()
    .default('Collect your order from WEAVER in Pune. Pickup slot details are shared once printing and quality check finish.'),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const pincodeRates = pgTable('pincode_rates', {
  id: serial('id').primaryKey(),
  pincode: text('pincode').notNull().unique(),
  city: text('city').notNull().default(''),
  state: text('state').notNull().default(''),
  rate: integer('rate').notNull().default(80),
  serviceable: boolean('serviceable').notNull().default(true),
  note: text('note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
});

export const materials = pgTable('materials', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  ratePerGram: integer('rate_per_gram').notNull().default(6),
  description: text('description').notNull(),
  active: boolean('active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const filamentColours = pgTable('filament_colours', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  hex: text('hex').notNull(),
  isTransparent: boolean('is_transparent').notNull().default(false),
  available: boolean('available').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  category: text('category').notNull(),
  description: text('description').notNull(),
  basePrice: integer('base_price').notNull().default(400),
  defaultWeightGrams: integer('default_weight_grams').notNull().default(50),
  imageUrl: text('image_url').notNull().default(''),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow(),
});

export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  customerId: integer('customer_id').references(() => customers.id, { onDelete: 'set null' }),
  orderCode: text('order_code').notNull().unique(),
  trackingToken: text('tracking_token').notNull(),
  customerName: text('customer_name').notNull(),
  customerPhone: text('customer_phone').notNull(),
  customerEmail: text('customer_email').notNull(),
  customerCity: text('customer_city').notNull().default(''),
  customerPincode: text('customer_pincode').notNull().default(''),
  serviceType: text('service_type').notNull(), // 'print_file' | 'photo_to_3d'
  materialId: integer('material_id').references(() => materials.id),
  materialName: text('material_name').notNull(),
  ratePerGram: integer('rate_per_gram').notNull().default(6),
  colourName: text('colour_name').notNull(),
  colourHex: text('colour_hex').notNull().default('#FF684A'),
  quantity: integer('quantity').notNull().default(1),
  widthMm: integer('width_mm'),
  heightMm: integer('height_mm'),
  depthMm: integer('depth_mm'),
  preferredFinish: text('preferred_finish').notNull().default('Standard Matte'),
  knowsWeight: boolean('knows_weight').notNull().default(false),
  estimatedWeightGrams: integer('estimated_weight_grams'),
  objectGoal: text('object_goal').notNull().default(''),
  description: text('description').notNull().default(''),
  instructions: text('instructions').notNull().default(''),
  deliveryMethod: text('delivery_method').notNull().default('pickup'), // 'pickup' | 'shipping'
  shippingAddress: text('shipping_address').notNull().default(''),
  shippingCity: text('shipping_city').notNull().default(''),
  shippingState: text('shipping_state').notNull().default(''),
  shippingPincode: text('shipping_pincode').notNull().default(''),
  shippingLandmark: text('shipping_landmark').notNull().default(''),
  basePrice: integer('base_price').notNull().default(100),
  printingPrice: integer('printing_price'),
  designCharge: integer('design_charge').notNull().default(0),
  shippingCharge: integer('shipping_charge').notNull().default(0),
  estimatedTotal: integer('estimated_total'),
  finalPrice: integer('final_price'),
  requiresManualQuote: boolean('requires_manual_quote').notNull().default(false),
  status: text('status').notNull().default('New Request'),
  paymentStatus: text('payment_status').notNull().default('Payment Pending'),
  paymentMode: text('payment_mode').notNull().default('full'),
  paidAmount: integer('paid_amount').notNull().default(0),
  razorpayOrderId: text('razorpay_order_id'),
  razorpayPaymentId: text('razorpay_payment_id'),
  paymentLinkUrl: text('payment_link_url'),
  internalNotes: text('internal_notes').notNull().default(''),
  notificationLog: text('notification_log').notNull().default('[]'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const orderFiles = pgTable('order_files', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  folderName: text('folder_name').notNull(),
  originalName: text('original_name').notNull(),
  storedName: text('stored_name').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  fileKind: text('file_kind').notNull().default('3d_model'),
  downloadToken: text('download_token').notNull(),
  retentionUntil: timestamp('retention_until').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const orderStatusHistory = pgTable('order_status_history', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  status: text('status').notNull(),
  note: text('note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
});

export const customersRelations = relations(customers, ({ many }) => ({
  orders: many(orders),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  customer: one(customers, {
    fields: [orders.customerId],
    references: [customers.id],
  }),
  files: many(orderFiles),
  history: many(orderStatusHistory),
}));

export const orderFilesRelations = relations(orderFiles, ({ one }) => ({
  order: one(orders, {
    fields: [orderFiles.orderId],
    references: [orders.id],
  }),
}));

export const orderStatusHistoryRelations = relations(orderStatusHistory, ({ one }) => ({
  order: one(orders, {
    fields: [orderStatusHistory.orderId],
    references: [orders.id],
  }),
}));

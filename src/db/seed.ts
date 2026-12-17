import { db } from './index.ts';
import {
  appSettings,
  filamentColours,
  materials,
  pincodeRates,
  products,
} from './schema.ts';
import { count } from 'drizzle-orm';

export const DEFAULT_FILAMENT_COLOURS = [
  { name: 'White', hex: '#FFFFFF', isTransparent: false, available: true, sortOrder: 1 },
  { name: 'Black', hex: '#1E1E1E', isTransparent: false, available: true, sortOrder: 2 },
  { name: 'Red', hex: '#E13B3B', isTransparent: false, available: true, sortOrder: 3 },
  { name: 'Blue', hex: '#2B6CE4', isTransparent: false, available: true, sortOrder: 4 },
  { name: 'Dark Blue', hex: '#1B366B', isTransparent: false, available: true, sortOrder: 5 },
  { name: 'Light Blue', hex: '#7DC3F5', isTransparent: false, available: true, sortOrder: 6 },
  { name: 'Green', hex: '#2E9E63', isTransparent: false, available: true, sortOrder: 7 },
  { name: 'Dark Green', hex: '#185435', isTransparent: false, available: true, sortOrder: 8 },
  { name: 'Yellow', hex: '#FFD166', isTransparent: false, available: true, sortOrder: 9 },
  { name: 'Orange', hex: '#FF8A2B', isTransparent: false, available: true, sortOrder: 10 },
  { name: 'Coral', hex: '#FF684A', isTransparent: false, available: true, sortOrder: 11 },
  { name: 'Pink', hex: '#F38EB0', isTransparent: false, available: true, sortOrder: 12 },
  { name: 'Purple', hex: '#7C4DFF', isTransparent: false, available: true, sortOrder: 13 },
  { name: 'Lavender', hex: '#C7B8EA', isTransparent: false, available: true, sortOrder: 14 },
  { name: 'Grey', hex: '#888D94', isTransparent: false, available: true, sortOrder: 15 },
  { name: 'Silver', hex: '#C7CCD1', isTransparent: false, available: true, sortOrder: 16 },
  { name: 'Gold', hex: '#D4AF37', isTransparent: false, available: true, sortOrder: 17 },
  { name: 'Brown', hex: '#7E5233', isTransparent: false, available: true, sortOrder: 18 },
  { name: 'Beige', hex: '#D9C5A7', isTransparent: false, available: true, sortOrder: 19 },
  { name: 'Cream', hex: '#F4EFE6', isTransparent: false, available: true, sortOrder: 20 },
  { name: 'Transparent / Natural', hex: '#EDEFF2', isTransparent: true, available: true, sortOrder: 21 },
];

export const DEFAULT_MATERIALS = [
  {
    slug: 'pla',
    name: 'PLA',
    ratePerGram: 6,
    description:
      'Plant-derived rigid bioplastic with crisp surface detail, clean edges, and wide colour selection. Ideal for architectural models, display pieces, deskware, and visual prototypes.',
    active: true,
    sortOrder: 1,
  },
  {
    slug: 'pla-plus',
    name: 'PLA+',
    ratePerGram: 6,
    description:
      'Toughness-enhanced modified PLA offering higher impact resistance, better layer adhesion, and reduced brittleness for functional brackets, enclosures, and daily-use parts.',
    active: true,
    sortOrder: 2,
  },
];

export const DEFAULT_PRODUCTS = [
  {
    name: 'Ribbed Studio Planter',
    category: 'Personalised Products',
    description: 'Custom-engraved matte ribbed planter with drainage tray, printed in your chosen filament colour.',
    basePrice: 520,
    defaultWeightGrams: 70,
    imageUrl: '/src/assets/images/service_personalized_1797504258426.jpg',
    active: true,
  },
  {
    name: 'Modular Desk Organiser',
    category: 'Personalised Products',
    description: 'Interlocking pen, card, and cable trays tailored with custom initials or studio logo.',
    basePrice: 640,
    defaultWeightGrams: 90,
    imageUrl: '/src/assets/images/service_personalized_1797504258426.jpg',
    active: true,
  },
  {
    name: 'Functional Enclosure Kit',
    category: 'Prototyping',
    description: 'Precision snap-fit electronics housing and mechanical brackets in reinforced PLA+.',
    basePrice: 700,
    defaultWeightGrams: 100,
    imageUrl: '/src/assets/images/service_prototyping_1797504257629.jpg',
    active: true,
  },
  {
    name: 'Sculptural Architectural Lamp',
    category: 'Product Design',
    description: 'Diffused warm-glow desktop shade with custom organic geometry and weighted base.',
    basePrice: 1180,
    defaultWeightGrams: 180,
    imageUrl: '/src/assets/images/service_custom_print_1797504253912.jpg',
    active: true,
  },
];

let seeded = false;

export async function ensureDatabaseSeeded(): Promise<void> {
  if (seeded) return;

  await db
    .insert(appSettings)
    .values({
      id: 1,
      baseOrderPrice: 100,
      puneShippingRate: 80,
      maharashtraShippingRate: 150,
      otherStatesShippingRate: 220,
      freeShippingThreshold: 1500,
      advancePaymentEnabled: false,
      advancePaymentPercent: 50,
      pickupAddress: 'WEAVER Studio, Kothrud, Pune, Maharashtra 411038',
      pickupInstructions:
        'Collect your order from WEAVER in Pune. Pickup slot details are shared after order confirmation and quality check.',
    })
    .onConflictDoNothing();

  const existingMatCount = await db.select({ total: count() }).from(materials);
  if ((existingMatCount[0]?.total ?? 0) === 0) {
    for (const mat of DEFAULT_MATERIALS) {
      await db.insert(materials).values(mat).onConflictDoNothing();
    }
  }

  const existingColourCount = await db.select({ total: count() }).from(filamentColours);
  if ((existingColourCount[0]?.total ?? 0) === 0) {
    for (const col of DEFAULT_FILAMENT_COLOURS) {
      await db.insert(filamentColours).values(col).onConflictDoNothing();
    }
  }

  const existingPinCount = await db.select({ total: count() }).from(pincodeRates);
  if ((existingPinCount[0]?.total ?? 0) === 0) {
    await db
      .insert(pincodeRates)
      .values([
        {
          pincode: '411038',
          city: 'Pune',
          state: 'Maharashtra',
          rate: 60,
          serviceable: true,
          note: 'Same-day local studio dispatch rate for Kothrud & central Pune.',
        },
        {
          pincode: '400001',
          city: 'Mumbai',
          state: 'Maharashtra',
          rate: 120,
          serviceable: true,
          note: 'Express Mumbai courier lane.',
        },
      ])
      .onConflictDoNothing();
  }

  const existingProductCount = await db.select({ total: count() }).from(products);
  if ((existingProductCount[0]?.total ?? 0) === 0) {
    await db.insert(products).values(DEFAULT_PRODUCTS);
  }

  seeded = true;
}

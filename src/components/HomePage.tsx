import { ArrowRight, ArrowUpRight, Check, Layers, MapPin, Package, Palette, ShieldCheck, Sparkles } from 'lucide-react';
import type { FilamentColourItem, ProductItem } from '../types.ts';
import { LayerPrinterVisual } from './LayerPrinterVisual.tsx';
import { formatINR } from '../utils/pricing.ts';
import { buildStudioEmailDraftUrl } from '../utils/contact.ts';

interface HomePageProps {
  colours: FilamentColourItem[];
  products: ProductItem[];
  onStartOrder: (preset?: { serviceType?: 'print_file' | 'photo_to_3d'; product?: ProductItem }) => void;
  onTrackOrder: () => void;
}

const SERVICE_BANDS = [
  {
    index: '01',
    title: 'Custom 3D Printing',
    subtitle: 'Your digital geometry. Manufactured cleanly.',
    description:
      'Upload your STL, 3MF, OBJ, STEP, STP, or PLY files and choose from over twenty matte, metallic, and natural filament colours. Every file is inspected by our Pune print team before production.',
    includes: [
      'STL, 3MF, OBJ, STEP, STP & PLY support',
      'PLA and reinforced PLA+ at ₹6 per gram',
      'Adaptive layer height & clean support removal',
      'Transparent ₹100 base + weight-based pricing',
    ],
    bg: 'bg-[#FFD166]',
    text: 'text-[#252525]',
    muted: 'text-[#252525]/75',
    btnBg: 'bg-[#252525] text-white hover:bg-[#111111]',
    image: '/src/assets/images/service_custom_print_1797504253912.jpg',
    imageAlt: 'Custom 3D printed coral and charcoal geometric enclosures on travertine',
    serviceType: 'print_file' as const,
  },
  {
    index: '02',
    title: 'Photo to 3D Model Creation',
    subtitle: 'Reference images turned into printable geometry.',
    description:
      'Have a photograph, sketch, or physical keepsake without a CAD file? Share multi-angle photos and dimensions—our designers reconstruct a print-ready 3D mesh and send a separate design quotation.',
    includes: [
      'Multi-angle JPG, PNG, WEBP & PDF uploads',
      'Custom digital sculpting & CAD reconstruction',
      'Separate design quotation before printing starts',
      'Dimension-accurate scaling in millimetres',
    ],
    bg: 'bg-[#252525]',
    text: 'text-white',
    muted: 'text-white/75',
    btnBg: 'bg-[#FF684A] text-white hover:bg-[#e8573b]',
    image: '/src/assets/images/service_photo_to_3d_1797504258950.jpg',
    imageAlt: 'Physical reference object beside a 3D printed mint replica and calipers',
    serviceType: 'photo_to_3d' as const,
  },
  {
    index: '03',
    title: 'Product Design',
    subtitle: 'From concept sketch to functional hardware.',
    description:
      'Collaborate with WEAVER on bespoke enclosures, consumer deskware, architectural lamps, and studio objects engineered for clean additive manufacturing without excess material waste.',
    includes: [
      'Design-for-additive-manufacturing review',
      'Snap-fit tolerances & fastener clearances',
      'Material & finish pairing recommendations',
      'Iterative design revisions prior to final batch',
    ],
    bg: 'bg-[#8CC9B5]',
    text: 'text-[#252525]',
    muted: 'text-[#252525]/80',
    btnBg: 'bg-[#252525] text-white hover:bg-[#111111]',
    image: '/src/assets/images/service_custom_print_1797504253912.jpg',
    imageAlt: 'Modern sculptural 3D printed product design collection',
    serviceType: 'photo_to_3d' as const,
  },
  {
    index: '04',
    title: 'Prototyping',
    subtitle: 'Rapid physical verification in Pune & across India.',
    description:
      'Validate mechanical fit, ergonomics, and assembly clearances in days instead of weeks. Upload multi-part CAD assemblies and receive calibrated prototypes ready for bench testing.',
    includes: [
      'High-strength PLA+ functional brackets & gears',
      'Multi-part batch printing with consistent tolerances',
      'Same-city Pune pickup or pan-India shipping',
      'Manual slicer verification before final billing',
    ],
    bg: 'bg-[#F4EFE6]',
    text: 'text-[#252525]',
    muted: 'text-[#252525]/75',
    btnBg: 'bg-[#FF684A] text-white hover:bg-[#e8573b]',
    image: '/src/assets/images/service_prototyping_1797504257629.jpg',
    imageAlt: 'Precision 3D printed mechanical brackets, gears, and snap-fit housings',
    serviceType: 'print_file' as const,
  },
  {
    index: '05',
    title: 'Personalised Products',
    subtitle: 'Playful everyday objects made for your space.',
    description:
      'Order custom-named planters, modular desk organisers, architectural lampshades, and studio gifts produced to order in your choice of colour and finish.',
    includes: [
      'Custom names, logos, and bespoke colourways',
      'Curated studio templates ready to personalise',
      'Gift-ready finishing & quality inspection',
      'Small-batch quantities for events & teams',
    ],
    bg: 'bg-[#FF684A]',
    text: 'text-white',
    muted: 'text-white/90',
    btnBg: 'bg-[#252525] text-white hover:bg-[#111111]',
    image: '/src/assets/images/service_personalized_1797504258426.jpg',
    imageAlt: 'Playful personalised 3D printed ribbed planters, lamp, and desk organisers',
    serviceType: 'photo_to_3d' as const,
  },
];

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Upload your design or photo',
    detail: 'Send STL/3MF/OBJ/STEP files or multi-angle reference photos and dimensions.',
  },
  {
    step: '02',
    title: 'Select material and colour',
    detail: 'Pick PLA or PLA+ and choose from live stocked filament colour swatches.',
  },
  {
    step: '03',
    title: 'Receive your quotation',
    detail: 'Get an instant estimate for known weights or a reviewed quote from WEAVER.',
  },
  {
    step: '04',
    title: 'Approve and pay',
    detail: 'Confirm your final quotation and pay securely via UPI, card, or net banking.',
  },
  {
    step: '05',
    title: 'We print your product',
    detail: 'Your parts are sliced, printed layer by layer, finished, and quality-checked.',
  },
  {
    step: '06',
    title: 'Collect or receive your order',
    detail: 'Pick up directly from our Pune studio or receive tracked delivery across India.',
  },
];

export function HomePage({ colours, products, onStartOrder, onTrackOrder }: HomePageProps) {
  const scrollToServices = () => {
    document.getElementById('services')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <main id="main">
      {/* HERO SECTION */}
      <section className="relative overflow-hidden bg-[#F4EFE6] pt-10 pb-16 sm:pt-14 sm:pb-24">
        {/* Subtle floating geometric shapes (pure CSS, low motion) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 right-8 h-48 w-48 rounded-full bg-[#FFD166]/35 blur-2xl animate-float-slow"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-10 -left-16 h-56 w-56 rounded-full bg-[#8CC9B5]/30 blur-2xl animate-float-slow"
        />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-6 space-y-6">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#252525]/70">
                <span>WEAVER · Ideas Made Tangible</span>
                <span aria-hidden="true">·</span>
                <span>Pune, Maharashtra</span>
              </div>

              <h1
                className="font-display font-bold tracking-tight text-[#252525] leading-[1.02]"
                style={{ fontSize: 'clamp(2.5rem, 4.5vw, 4.25rem)', textWrap: 'balance' }}
              >
                YOUR IDEAS.{' '}
                <span className="text-[#FF684A]">OUR PRINT.</span>
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-[#252525]/80 sm:text-lg">
                From digital designs to physical objects. Bring your ideas to life with custom 3D
                printing by WEAVER.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => onStartOrder()}
                  className="inline-flex items-center gap-2.5 rounded-xl bg-[#FF684A] px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:bg-[#e8573b] hover:-translate-y-0.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  START YOUR ORDER
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={scrollToServices}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#252525]/20 bg-white px-6 py-3.5 text-sm font-semibold text-[#252525] transition-colors duration-150 hover:bg-[#252525] hover:text-white cursor-pointer whitespace-nowrap shrink-0"
                >
                  EXPLORE OUR SERVICES
                </button>
              </div>

              <div className="grid grid-cols-3 gap-4 border-t border-[#252525]/10 pt-6">
                <div>
                  <div className="font-mono text-lg font-semibold tabular-nums text-[#252525]">
                    ₹100
                  </div>
                  <div className="text-xs text-[#252525]/65">Base order price</div>
                </div>
                <div>
                  <div className="font-mono text-lg font-semibold tabular-nums text-[#252525]">
                    ₹6 / g
                  </div>
                  <div className="text-xs text-[#252525]/65">PLA &amp; PLA+ rate</div>
                </div>
                <div>
                  <div className="font-mono text-lg font-semibold tabular-nums whitespace-nowrap text-[#252525]">
                    {colours.filter((c) => c.available).length}+
                  </div>
                  <div className="text-xs text-[#252525]/65">Filament colours</div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <LayerPrinterVisual />
            </div>
          </div>
        </div>
      </section>

      {/* OUR SERVICES — ARISTON-INSPIRED STACKED COLOR-BLOCKED BANDS */}
      <section id="services" className="bg-[#F4EFE6] pt-6 pb-8">
        <div className="mx-auto max-w-7xl px-4 pb-8 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-[#FF684A]">
                Our Services
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#252525] sm:text-4xl">
                Five capabilities. One studio.
              </h2>
            </div>
            <p className="max-w-md text-sm text-[#252525]/70">
              Every print and design engagement is scoped transparently—upload your 3D files or
              send reference photos for custom modelling.
            </p>
          </div>
        </div>

        <div className="mx-auto max-w-7xl space-y-6 px-4 sm:px-6 lg:px-8">
          {SERVICE_BANDS.map((band) => (
            <article
              key={band.index}
              className={`rounded-[32px] ${band.bg} ${band.text} p-6 sm:p-10 lg:p-12 transition-transform duration-200`}
            >
              <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
                <div className="lg:col-span-7 space-y-5">
                  <div className="flex items-baseline gap-4">
                    <span className="font-display text-5xl font-bold outline-number tabular-nums sm:text-6xl">
                      {band.index}
                    </span>
                    <h3 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
                      {band.title}
                    </h3>
                  </div>

                  <p className="text-sm font-semibold uppercase tracking-wider opacity-85">
                    {band.subtitle}
                  </p>

                  <p className={`max-w-2xl text-base leading-relaxed ${band.muted}`}>
                    {band.description}
                  </p>

                  <div className="pt-1">
                    <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider opacity-70">
                      Includes
                    </p>
                    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {band.includes.map((item) => (
                        <li key={item} className="flex items-start gap-2 text-sm">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 opacity-85" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => onStartOrder({ serviceType: band.serviceType })}
                      className={`inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition-transform duration-150 hover:-translate-y-0.5 cursor-pointer whitespace-nowrap shrink-0 ${band.btnBg}`}
                    >
                      Start Your Order · {band.title}
                      <ArrowUpRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-5">
                  <div className="overflow-hidden rounded-2xl border border-black/10 bg-white/15 shadow-sm">
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[#252525]/10">
                      <img
                        src={band.image}
                        alt={band.imageAlt}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how-it-works" className="bg-white py-16 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-[#FF684A]">
                How It Works
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#252525] sm:text-4xl">
                Six clear steps from file to finished part.
              </h2>
            </div>
            <button
              type="button"
              onClick={onTrackOrder}
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#252525] underline decoration-[#FF684A] decoration-2 underline-offset-4 hover:text-[#FF684A] cursor-pointer whitespace-nowrap shrink-0"
            >
              Already placed an order? Track status
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {HOW_IT_WORKS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-[#252525]/10 bg-[#F4EFE6]/60 p-6 transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#F4EFE6]"
              >
                <div className="font-mono text-xs font-semibold text-[#FF684A] tabular-nums">
                  STEP {item.step}
                </div>
                <h3 className="mt-2 font-display text-lg font-bold text-[#252525]">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#252525]/75">{item.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* WHY WEAVER + FEATURED CREATIONS + FILAMENT SWATCHES */}
      <section className="bg-[#F4EFE6] py-16 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-16">
          <div>
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#FF684A]">
                Why WEAVER
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#252525] sm:text-4xl">
                Built like a product design studio, priced transparently.
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-5">
              {[
                {
                  icon: Sparkles,
                  title: 'Custom creations',
                  desc: 'One-off prototypes, architectural models, and custom-tailored builds.',
                },
                {
                  icon: ShieldCheck,
                  title: 'Quality-focused printing',
                  desc: 'Manual file review, calibrated layer lines, and clean post-processing.',
                },
                {
                  icon: Palette,
                  title: 'Multiple filament colours',
                  desc: '21+ curated colours with real-time Pune inventory availability.',
                },
                {
                  icon: Layers,
                  title: 'Personalised designs',
                  desc: 'Custom names, dimensions, and Photo-to-3D modelling on demand.',
                },
                {
                  icon: MapPin,
                  title: 'Local pickup & shipping',
                  desc: 'Collect directly in Pune or ship safely across Maharashtra and India.',
                },
              ].map((perk) => {
                const Icon = perk.icon;
                return (
                  <div
                    key={perk.title}
                    className="rounded-2xl border border-[#252525]/10 bg-white p-5 transition-transform duration-150 hover:-translate-y-0.5"
                  >
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFD166]/45 text-[#252525]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 font-display text-base font-bold text-[#252525]">
                      {perk.title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#252525]/70">{perk.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live Filament Colour Bar */}
          <div className="rounded-3xl border border-[#252525]/10 bg-white p-6 sm:p-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-display text-xl font-bold text-[#252525]">
                  Live Filament Swatch Library
                </h3>
                <p className="mt-1 text-sm text-[#252525]/70">
                  Real-time filament stock managed directly from our Pune print lab.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onStartOrder()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#FF684A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#e8573b] cursor-pointer whitespace-nowrap shrink-0"
              >
                Choose Colour &amp; Order
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              {colours.map((c) => (
                <div
                  key={c.id}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium ${
                    c.available
                      ? 'border-[#252525]/12 bg-[#F4EFE6]/50 text-[#252525]'
                      : 'border-dashed border-[#252525]/20 bg-neutral-100 text-[#252525]/45 line-through'
                  }`}
                >
                  <span
                    className="h-4 w-4 rounded-full border border-black/20 shrink-0"
                    style={{
                      background: c.isTransparent
                        ? 'linear-gradient(135deg, #ffffff 35%, #d6dde3 100%)'
                        : c.hex,
                    }}
                  />
                  <span>{c.name}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Curated Studio Products */}
          {products.length > 0 && (
            <div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-[#FF684A]">
                    Studio Editions
                  </p>
                  <h2 className="mt-1 font-display text-2xl font-bold text-[#252525] sm:text-3xl">
                    Ready-to-personalise objects
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onStartOrder()}
                  className="text-sm font-semibold text-[#FF684A] hover:underline cursor-pointer"
                >
                  Or upload your own custom design →
                </button>
              </div>

              <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {products.map((product) => (
                  <div
                    key={product.id}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-[#252525]/10 bg-white transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[#F4EFE6]">
                      {product.imageUrl ? (
                        <img
                          src={product.imageUrl}
                          alt={product.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[#252525]/35">
                          <Package className="h-10 w-10" />
                        </div>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        <p className="text-xs font-medium text-[#252525]/60">
                          {product.category} · ~{product.defaultWeightGrams}g
                        </p>
                        <h3 className="mt-1 font-display text-base font-bold text-[#252525]">
                          {product.name}
                        </h3>
                        <p className="mt-1.5 text-sm text-[#252525]/70 line-clamp-2">
                          {product.description}
                        </p>
                      </div>
                      <div className="mt-4 flex items-center justify-between border-t border-[#252525]/10 pt-3">
                        <span className="font-mono text-base font-bold tabular-nums text-[#252525]">
                          {formatINR(product.basePrice)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onStartOrder({ serviceType: 'photo_to_3d', product })}
                          className="rounded-lg bg-[#252525] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#FF684A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Customise
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* READY TO START CTA */}
      <section className="bg-[#252525] py-16 text-white sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
            <div className="max-w-xl space-y-3">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#FFD166]">
                Pune Studio · Custom Fabrication
              </p>
              <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
                Ready to bring your idea off the screen?
              </h2>
              <p className="text-base text-white/75">
                Upload your 3D CAD file for an instant weight-based estimate or send reference
                photos for custom 3D modelling.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onStartOrder()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#FF684A] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#e8573b] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                START YOUR ORDER
                <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href="https://wa.me/919665082126"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-5 py-3.5 text-sm font-semibold text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
              >
                WhatsApp Studio
              </a>
              <a
                href={buildStudioEmailDraftUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-5 py-3.5 text-sm font-semibold text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
              >
                Email Studio
              </a>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

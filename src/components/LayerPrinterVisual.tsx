import { useEffect, useState } from 'react';

export function LayerPrinterVisual() {
  const [activeLayers, setActiveLayers] = useState(8);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveLayers((prev) => (prev >= 12 ? 3 : prev + 1));
    }, 650);
    return () => window.clearInterval(timer);
  }, []);

  const totalLayers = 12;

  return (
    <div className="relative overflow-hidden rounded-3xl border border-[#252525]/10 bg-white shadow-sm">
      <div className="grid grid-cols-1 sm:grid-cols-12 items-stretch">
        {/* Studio Photography */}
        <div className="relative sm:col-span-7 min-h-[260px] bg-[#252525]">
          <img
            src="/src/assets/images/hero_3d_printer_studio_1797504258263.jpg"
            alt="WEAVER precision 3D printer creating a coral architectural model layer by layer"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#252525]/70 via-transparent to-transparent" />
          <div className="absolute bottom-4 left-4 right-4 text-white">
            <p className="text-xs font-medium text-[#FFD166]">Pune Studio · Layer Precision</p>
            <p className="font-display text-sm font-semibold">
              0.12mm – 0.28mm adaptive layer fabrication
            </p>
          </div>
        </div>

        {/* Live Layer-by-Layer Animated Extrusion Diagram */}
        <div className="sm:col-span-5 flex flex-col justify-between bg-[#252525] p-5 text-white">
          <div className="flex items-center justify-between text-xs text-white/70">
            <span>Layer Simulation</span>
            <span className="font-mono tabular-nums text-[#FFD166]">
              {activeLayers}/{totalLayers}
            </span>
          </div>

          <div className="my-4 flex flex-col items-center justify-center">
            <svg
              viewBox="0 0 220 180"
              className="w-full max-w-[210px]"
              role="img"
              aria-label="Animated 3D printer extruder building an object layer by layer"
            >
              {/* Gantry Frame */}
              <rect x="18" y="14" width="184" height="10" rx="3" fill="#3A3A3A" />
              <rect x="22" y="14" width="6" height="142" rx="2" fill="#3A3A3A" />
              <rect x="192" y="14" width="6" height="142" rx="2" fill="#3A3A3A" />

              {/* Heated Build Plate */}
              <rect x="34" y="150" width="152" height="10" rx="3" fill="#8CC9B5" />

              {/* Moving Extruder Head */}
              <g
                className="animate-nozzle"
                style={{
                  transform: `translateY(${Math.max(0, (totalLayers - activeLayers) * 5)}px)`,
                }}
              >
                <rect x="52" y="24" width="28" height="20" rx="4" fill="#FFD166" />
                <polygon points="61,44 71,44 66,54" fill="#FF684A" />
              </g>

              {/* Printed Layers Building Bottom-Up */}
              {Array.from({ length: totalLayers }).map((_, idx) => {
                const layerNum = idx + 1;
                const isBuilt = layerNum <= activeLayers;
                const y = 148 - layerNum * 6;
                const width = 104 - Math.abs(6 - idx) * 6;
                const x = 110 - width / 2;
                return (
                  <rect
                    key={layerNum}
                    x={x}
                    y={y}
                    width={width}
                    height="4.5"
                    rx="2"
                    fill={layerNum === activeLayers ? '#FFD166' : '#FF684A'}
                    opacity={isBuilt ? 1 : 0.12}
                    className="transition-opacity duration-300"
                  />
                );
              })}
            </svg>
          </div>

          <div className="space-y-2 border-t border-white/10 pt-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-white/70">Base Order Price</span>
              <span className="font-mono font-semibold tabular-nums text-white">₹100</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-white/70">PLA / PLA+ Rate</span>
              <span className="font-mono font-semibold tabular-nums text-[#8CC9B5]">₹6 / gram</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

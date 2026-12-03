import { CassetteIcon, EnvelopeIcon, PolaroidIcon, StarIcon, VinylIcon } from "@/components/icons/MemoryIcons";

/** Kahraman görseli: hafif aralık kapaklı hatıra kutusu ve içindeki dört nesne. Dekoratiftir. */
export function MemoryBoxArt({ className = "" }: { className?: string }) {
  return (
    <div className={`relative mx-auto aspect-[5/4] w-full max-w-[19rem] ${className}`} aria-hidden="true">
      <StarIcon className="sk-twinkle absolute left-[6%] top-[4%] h-4 w-4" />
      <StarIcon className="sk-twinkle absolute right-[8%] top-[14%] h-3 w-3 [animation-delay:1.1s]" />
      <StarIcon className="sk-twinkle absolute left-[18%] top-[30%] h-2.5 w-2.5 [animation-delay:2s]" />
      {/* nesneler */}
      <VinylIcon className="absolute left-[14%] top-[24%] h-[34%] w-[34%] -rotate-12" />
      <PolaroidIcon className="absolute right-[14%] top-[18%] h-[36%] w-[36%] rotate-6" />
      <EnvelopeIcon className="absolute left-[34%] top-[16%] h-[30%] w-[30%] -rotate-3" />
      <CassetteIcon className="absolute right-[30%] top-[34%] h-[26%] w-[26%] rotate-12" />
      {/* kutu */}
      <svg viewBox="0 0 200 120" className="absolute bottom-0 left-0 w-full">
        <defs>
          <linearGradient id="sk-box" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#36574B" />
            <stop offset="1" stopColor="#24413A" />
          </linearGradient>
          <radialGradient id="sk-glow" cx=".5" cy="0" r=".7">
            <stop offset="0" stopColor="#FEDA75" stopOpacity=".55" />
            <stop offset="1" stopColor="#FEDA75" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx="100" cy="40" rx="90" ry="30" fill="url(#sk-glow)" />
        <path d="M18 44h164v66a8 8 0 0 1-8 8H26a8 8 0 0 1-8-8z" fill="url(#sk-box)" />
        <rect x="90" y="44" width="20" height="74" fill="#A85D57" />
        <path d="M14 34h172v14H14z" fill="#2A3A44" />
        <rect x="88" y="34" width="24" height="14" fill="#A85D57" />
        <path d="M100 34c-12-14-28-12-24-2 3 6 14 4 24 2zm0 0c12-14 28-12 24-2-3 6-14 4-24 2z" fill="#FEDA75" />
        <path d="M30 64h40M130 64h40" stroke="#FFF5E6" strokeOpacity=".12" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </div>
  );
}

import { CassetteIcon, EnvelopeIcon, PolaroidIcon, StarIcon, VinylIcon } from "@/components/icons/MemoryIcons";

/**
 * Kahraman görseli: hafif aralık kapaklı hatıra kutusu ve içindeki dört nesne.
 * Yılbaşı dokunuşu bilerek az: üstte küçük bir yıldız, kapakta küçük bir noel şapkası.
 * Dekoratiftir.
 */
export function MemoryBoxArt({ className = "" }: { className?: string }) {
  return (
    <div className={`relative mx-auto aspect-[5/4] w-full max-w-[19rem] ${className}`} aria-hidden="true">
      {/* yılbaşı yıldızı */}
      <svg viewBox="0 0 64 64" className="sk-star absolute -top-[6%] left-1/2 h-[13%] w-[13%] -translate-x-1/2">
        <path
          d="M32 6l7.4 16 17.6 2-13 12 3.4 17.4L32 44.6 16.6 53.4 20 36 7 24l17.6-2z"
          fill="#FEDA75"
          stroke="#FFF5E6"
          strokeOpacity=".5"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
      <StarIcon className="sk-twinkle absolute left-[6%] top-[8%] h-3 w-3" />
      <StarIcon className="sk-twinkle absolute right-[8%] top-[16%] h-2.5 w-2.5 [animation-delay:1.4s]" />
      {/* nesneler */}
      <VinylIcon className="absolute left-[14%] top-[24%] h-[34%] w-[34%] -rotate-12" />
      <PolaroidIcon className="absolute right-[14%] top-[18%] h-[36%] w-[36%] rotate-6" />
      <EnvelopeIcon className="absolute left-[34%] top-[16%] h-[30%] w-[30%] -rotate-3" />
      <CassetteIcon className="absolute right-[30%] top-[34%] h-[26%] w-[26%] rotate-12" />
      {/* kutu */}
      <svg viewBox="0 0 200 120" className="absolute bottom-0 left-0 w-full overflow-visible">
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
        {/* zemine düşen hafif kar ışığı */}
        <ellipse cx="100" cy="119" rx="92" ry="5" fill="#FFF5E6" opacity=".12" />
        <path d="M18 44h164v66a8 8 0 0 1-8 8H26a8 8 0 0 1-8-8z" fill="url(#sk-box)" />
        <rect x="90" y="44" width="20" height="74" fill="#A85D57" />
        <path d="M14 34h172v14H14z" fill="#2A3A44" />
        <rect x="88" y="34" width="24" height="14" fill="#A85D57" />
        <path d="M100 34c-12-14-28-12-24-2 3 6 14 4 24 2zm0 0c12-14 28-12 24-2-3 6-14 4-24 2z" fill="#FEDA75" />
        <path d="M30 64h40M130 64h40" stroke="#FFF5E6" strokeOpacity=".12" strokeWidth="2" strokeLinecap="round" />
        {/* küçük noel şapkası: kapağın sağ köşesinde */}
        <g transform="translate(150 12) rotate(14) scale(.55)">
          <path d="M0 40C2 16 24-2 46 4c-8 1-14 7-16 14l4 22z" fill="#C8473F" />
          <circle cx="47" cy="4" r="7" fill="#FFF8EE" />
          <rect x="-6" y="35" width="46" height="12" rx="6" fill="#FFF8EE" />
        </g>
      </svg>
    </div>
  );
}

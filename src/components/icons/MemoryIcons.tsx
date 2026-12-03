/** Özgün SVG ikonlar: zarf (yazı), plak (şarkı), kaset (ses), polaroid (fotoğraf). */
type IconProps = { className?: string; title?: string; style?: React.CSSProperties };

function Svg({ className, title, style, children, viewBox = "0 0 64 64" }: IconProps & { children: React.ReactNode; viewBox?: string }) {
  return (
    <svg
      viewBox={viewBox}
      className={className}
      style={style}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      {title ? <title>{title}</title> : null}
      {children}
    </svg>
  );
}

export function EnvelopeIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="6" y="16" width="52" height="34" rx="5" fill="#FFF5E6" />
      <path d="M8 19l24 17 24-17" stroke="#A85D57" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M8 48l17-14M56 48L39 34" stroke="#C2CCD0" strokeWidth="2" />
      <circle cx="32" cy="36" r="5" fill="#A85D57" />
      <path d="M30 36h4" stroke="#FEDA75" strokeWidth="1.5" strokeLinecap="round" />
    </Svg>
  );
}

export function VinylIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="4" y="10" width="40" height="44" rx="4" fill="#36574B" />
      <path d="M10 20h20M10 26h14" stroke="#FFF5E6" strokeOpacity=".5" strokeWidth="2" strokeLinecap="round" />
      <circle cx="40" cy="32" r="20" fill="#121C24" stroke="#43515A" />
      <circle cx="40" cy="32" r="15" stroke="#2A3A44" strokeWidth="1.2" />
      <circle cx="40" cy="32" r="11" stroke="#2A3A44" strokeWidth="1.2" />
      <circle cx="40" cy="32" r="6" fill="#FEDA75" />
      <circle cx="40" cy="32" r="1.5" fill="#121C24" />
    </Svg>
  );
}

export function CassetteIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="5" y="14" width="54" height="36" rx="5" fill="#A85D57" />
      <rect x="11" y="19" width="42" height="15" rx="3" fill="#FFF5E6" />
      <circle cx="22" cy="27" r="4.5" fill="#121C24" />
      <circle cx="42" cy="27" r="4.5" fill="#121C24" />
      <rect x="26" y="24.5" width="12" height="5" rx="1" fill="#2A3A44" />
      <path d="M17 50l4-9h22l4 9" fill="#2A3A44" />
      <path d="M14 40h36" stroke="#FEDA75" strokeWidth="1.5" strokeDasharray="2 3" />
    </Svg>
  );
}

export function PolaroidIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <g transform="rotate(-6 32 32)">
        <rect x="12" y="6" width="40" height="50" rx="2" fill="#FFF5E6" />
        <rect x="16" y="10" width="32" height="32" fill="#1D2B35" />
        <circle cx="38" cy="19" r="4" fill="#FEDA75" />
        <path d="M16 42l10-12 8 8 5-5 9 9z" fill="#36574B" />
      </g>
    </Svg>
  );
}

export function StarIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z" fill="#FEDA75" />
    </svg>
  );
}

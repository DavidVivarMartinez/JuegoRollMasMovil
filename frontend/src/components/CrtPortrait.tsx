/**
 * Retrato visto en el monitor del terminal: fósforo verde, líneas de barrido, viñeta y esquinas de visor.
 * El color original no se ve nunca en la app; solo en las hojas impresas.
 */
export default function CrtPortrait({
  src,
  alt,
  label,
  className = "w-28",
}: {
  src: string;
  alt: string;
  label?: string;
  className?: string;
}) {
  return (
    <div className={`relative shrink-0 overflow-hidden rounded border border-term-green/60 bg-black ${className}`} style={{ aspectRatio: "3 / 4" }}>
      <img
        src={src}
        alt={alt}
        loading="lazy"
        draggable={false}
        className="h-full w-full object-cover"
        style={{ filter: "grayscale(1) contrast(1.35) brightness(0.85) sepia(1) hue-rotate(95deg) saturate(3.2)" }}
      />
      {/* líneas de barrido */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: "repeating-linear-gradient(to bottom, rgba(0,0,0,0.38) 0px, rgba(0,0,0,0.38) 1px, transparent 1px, transparent 3px)" }}
      />
      {/* brillo de pantalla y viñeta */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: "radial-gradient(ellipse at 50% 40%, rgba(57,255,138,0.10), transparent 65%)",
          boxShadow: "inset 0 0 28px rgba(0,0,0,0.9)",
        }}
      />
      {/* esquinas de visor */}
      <span className="pointer-events-none absolute left-1 top-1 h-3 w-3 border-l border-t border-term-green" />
      <span className="pointer-events-none absolute right-1 top-1 h-3 w-3 border-r border-t border-term-green" />
      <span className="pointer-events-none absolute bottom-1 left-1 h-3 w-3 border-b border-l border-term-green" />
      <span className="pointer-events-none absolute bottom-1 right-1 h-3 w-3 border-b border-r border-term-green" />
      {label && (
        <span className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap bg-black/70 px-1 text-[8px] tracking-widest text-term-green">
          {label}
        </span>
      )}
    </div>
  );
}

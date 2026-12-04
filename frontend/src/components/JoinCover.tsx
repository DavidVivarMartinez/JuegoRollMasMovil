/**
 * Portada de la pantalla de entrada: un eclipse en verde de terminal (el planetoide tapando una estrella, con su
 * corona), la órbita del TX-41, estrellas que parpadean y el arranque del sistema. Solo decora: no recibe toques.
 */

// estrellas fijas (posiciones deterministas para que no salten al recargar)
const STARS = Array.from({ length: 46 }, (_, i) => {
  const r = (n: number) => ((Math.sin((i + 1) * n) * 10000) % 1 + 1) % 1;
  return { x: r(12.9898) * 100, y: r(78.233) * 100, s: 0.6 + r(37.719) * 1.4, d: r(4.581) * 6 };
});

const BOOT = [
  "COMPAÑÍA ESTIGIA · RED MATRIZ",
  "SOPORTE VITAL ............ OK",
  "CÁPSULAS DE CRIOSUEÑO ..... 4/4",
  "NAVEGACIÓN ............ EN RUTA",
  "BIOMETRÍA ............. NOMINAL",
  "ENLACE DE TERMINALES ... ESPERA",
];

// meridianos y paralelos del planetoide, en coordenadas del dibujo (centro 200,200, radio 120)
const MERIDIANS = [20, 45, 70, 95, 120];
const PARALLELS = [-90, -60, -30, 0, 30, 60, 90];

export default function JoinCover() {
  return (
    <div className="join-cover pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {/* estrellas (puntos sueltos, para que no se estiren en pantallas anchas) */}
      {STARS.map((st, i) => (
        <span
          key={i}
          className="join-star absolute rounded-full bg-term-green"
          style={{
            left: `${st.x}%`,
            top: `${st.y}%`,
            width: `${st.s * 1.6}px`,
            height: `${st.s * 1.6}px`,
            animationDelay: `${st.d}s`,
          }}
        />
      ))}

      {/* el eclipse */}
      <svg
        className="absolute left-1/2 top-[2vh] w-[min(108vw,560px)] -translate-x-1/2"
        viewBox="0 0 400 400"
      >
        <defs>
          <radialGradient id="jc-corona" cx="50%" cy="50%" r="50%">
            <stop offset="62%" stopColor="#39ff8a" stopOpacity="0.55" />
            <stop offset="72%" stopColor="#39ff8a" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#39ff8a" stopOpacity="0" />
          </radialGradient>
          <filter id="jc-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
          <clipPath id="jc-planet">
            <circle cx="200" cy="200" r="120" />
          </clipPath>
        </defs>

        {/* corona de la estrella tapada */}
        <circle cx="200" cy="200" r="190" fill="url(#jc-corona)" className="join-corona" />
        {/* órbita (detrás del planeta) */}
        <ellipse
          id="jc-orbit"
          cx="200"
          cy="200"
          rx="185"
          ry="44"
          transform="rotate(-16 200 200)"
          fill="none"
          stroke="#2a8f5c"
          strokeOpacity="0.55"
          strokeDasharray="2 5"
        />
        {/* planetoide en sombra, con su rejilla */}
        <circle cx="200" cy="200" r="120" fill="#05080a" />
        <g clipPath="url(#jc-planet)" stroke="#2a8f5c" strokeOpacity="0.32" fill="none" strokeWidth="0.8">
          {PARALLELS.map((y) => (
            <ellipse key={`p${y}`} cx="200" cy={200 + y} rx={Math.sqrt(120 * 120 - y * y)} ry={Math.max(2, 16 - Math.abs(y) / 8)} />
          ))}
          {MERIDIANS.map((rx) => (
            <ellipse key={`m${rx}`} cx="200" cy="200" rx={rx} ry="120" />
          ))}
          <line x1="200" y1="80" x2="200" y2="320" />
        </g>
        {/* el borde iluminado y el «anillo de diamante» */}
        <circle cx="200" cy="200" r="120" fill="none" stroke="#39ff8a" strokeWidth="1.6" filter="url(#jc-glow)" />
        <circle cx="200" cy="200" r="120" fill="none" stroke="#39ff8a" strokeOpacity="0.9" strokeWidth="0.8" />
        <circle cx="286" cy="117" r="5" fill="#d9ffe9" filter="url(#jc-glow)" className="join-diamond" />
        <circle cx="286" cy="117" r="2" fill="#ffffff" />

        {/* el TX-41 en su órbita */}
        <g>
          <circle r="2.6" fill="#39ff8a" filter="url(#jc-glow)" />
          <circle r="1.4" fill="#d9ffe9" />
          <animateMotion dur="26s" repeatCount="indefinite" rotate="auto">
            <mpath href="#jc-orbit" />
          </animateMotion>
        </g>
        {/* marcas de mira */}
        <g stroke="#2a8f5c" strokeOpacity="0.7" strokeWidth="1">
          <path d="M40 40 h18 M40 40 v18" />
          <path d="M360 40 h-18 M360 40 v18" />
          <path d="M40 360 h18 M40 360 v-18" />
          <path d="M360 360 h-18 M360 360 v-18" />
        </g>
        <text x="356" y="34" fill="#2a8f5c" fontSize="8" fontFamily="inherit" letterSpacing="2" textAnchor="end">
          TX-41 · EN RUTA
        </text>
      </svg>

      {/* arranque del sistema */}
      <div className="absolute left-4 top-4 hidden font-mono text-[9px] leading-[1.6] text-term-dim/70 sm:block">
        {BOOT.map((line, i) => (
          <div key={line} className="join-boot" style={{ animationDelay: `${0.25 + i * 0.35}s` }}>
            {line}
          </div>
        ))}
        <div className="join-boot join-caret" style={{ animationDelay: `${0.25 + BOOT.length * 0.35}s` }}>
          _
        </div>
      </div>

      {/* viñeta de monitor */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(0,0,0,0.65)_100%)]" />
    </div>
  );
}

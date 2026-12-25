import React from "react";
import Link from "next/link";
import Image from "next/image";

/**
 * Custom vector artwork & approved full uncropped brand elements for MFC
 * authentication screens. Every raster image referenced here is rendered whole
 * and uncropped per AGENTS.md Image Asset Standards.
 */

export function MfcWordmark({
  tone = "light",
  centered = false,
  compact = false,
}: {
  tone?: "light" | "dark";
  centered?: boolean;
  compact?: boolean;
}) {
  const accent = tone === "dark" ? "text-[#F97316]" : "text-saffron";
  const primary = tone === "dark" ? "text-white" : "text-[#241309]";
  const divider = tone === "dark" ? "bg-white/25" : "bg-[#C8B9AA]";

  return (
    <Link
      href="/"
      className={`inline-flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-saffron ${
        centered ? "justify-center" : ""
      }`}
    >
      <div className="flex flex-col items-center leading-none">
        <svg
          viewBox="0 0 64 22"
          fill="none"
          aria-hidden="true"
          className={`mb-0.5 ${compact ? "h-4 w-9" : "h-5 w-11"} ${accent}`}
        >
          <path
            d="M21 18.5C16.8 18.5 13.5 15.6 13.5 12C13.5 9 15.7 6.6 18.6 6.2C20.1 3.1 23.1 1.2 26.6 1.2C28.8 1.2 30.8 2 32 3.3C33.2 2 35.2 1.2 37.4 1.2C40.9 1.2 43.9 3.1 45.4 6.2C48.3 6.6 50.5 9 50.5 12C50.5 15.6 47.2 18.5 43 18.5H21Z"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinejoin="round"
          />
        </svg>
        <span
          className={`font-serif font-bold leading-none ${
            compact ? "text-2xl" : "text-[28px]"
          } ${accent}`}
        >
          MFC
        </span>
      </div>
      <span aria-hidden="true" className={`w-px ${compact ? "h-9" : "h-11"} ${divider}`} />
      <div className="flex flex-col leading-[1.15] text-left">
        <span className={`font-bold ${compact ? "text-sm" : "text-[15px]"} ${primary}`}>
          Manikanta
          <br />
          Food Court
        </span>
        <span className={`mt-0.5 text-[9.5px] font-bold uppercase tracking-[0.2em] ${accent}`}>
          Restaurant
        </span>
      </div>
    </Link>
  );
}

/** Full uncropped architectural sketch (never cropped off-edge) */
export function BuildingSketch({
  className = "",
  opacityClass = "opacity-45",
}: {
  className?: string;
  opacityClass?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none flex justify-center ${className}`}
    >
      <Image
        src="/images/categories-fort-sketch.webp"
        alt=""
        width={420}
        height={160}
        loading="lazy"
        sizes="(max-width: 640px) 82vw, 420px"
        className={`h-auto w-full max-w-[360px] object-contain mix-blend-multiply sm:max-w-[420px] ${opacityClass}`}
      />
    </div>
  );
}

/** Smooth layered burnt-orange wave band for bottom edge */
export function OrangeBottomWave({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none w-full leading-none ${className}`}
    >
      <svg
        viewBox="0 0 1440 96"
        preserveAspectRatio="none"
        className="block h-[42px] w-full sm:h-[60px] lg:h-[74px]"
      >
        <path
          d="M0,48 C220,92 480,18 760,44 C1040,70 1260,12 1440,26 L1440,96 L0,96 Z"
          fill="#F9D5B8"
        />
        <path
          d="M0,62 C260,104 560,34 860,54 C1120,72 1300,24 1440,18 L1440,96 L0,96 Z"
          fill="#C84E14"
        />
      </svg>
    </div>
  );
}

/** Custom SVG warm orange envelope on pedestal for Verify Your Email */
export function EnvelopeArtwork({ className = "w-56 sm:w-64" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 280 230"
      fill="none"
      aria-hidden="true"
      className={`mx-auto h-auto ${className}`}
    >
      {/* Warm circular halo */}
      <circle cx="140" cy="108" r="76" fill="#FCE5C8" />
      {/* Sparkles */}
      <path d="M214 52L224 38" stroke="#EA580C" strokeWidth="5" strokeLinecap="round" />
      <path d="M226 68L244 64" stroke="#EA580C" strokeWidth="5" strokeLinecap="round" />
      <path d="M226 88L242 94" stroke="#EA580C" strokeWidth="4.5" strokeLinecap="round" />
      {/* Stone pedestal */}
      <ellipse cx="140" cy="186" rx="88" ry="18" fill="#E6CDB5" />
      <rect x="52" y="168" width="176" height="18" rx="4" fill="#EFE0D0" />
      <ellipse cx="140" cy="168" rx="88" ry="16" fill="#F6EBDF" />
      {/* Subtle foliage accents */}
      <path d="M68 164C54 148 48 134 52 122C66 130 74 144 74 164Z" fill="#5D8233" />
      <path d="M74 166C66 150 66 134 76 124C84 136 86 150 78 166Z" fill="#466B25" />
      {/* Open envelope back flap */}
      <path
        d="M84 96L140 52L196 96V166C196 171 192 174 187 174H93C88 174 84 171 84 166V96Z"
        fill="#D95E18"
      />
      {/* Letter card with @ */}
      <rect x="98" y="66" width="84" height="84" rx="10" fill="#FFFDF9" stroke="#F0DFCE" strokeWidth="2" />
      <text
        x="140"
        y="112"
        textAnchor="middle"
        fill="#EA580C"
        fontFamily="Georgia, serif"
        fontSize="44"
        fontWeight="700"
      >
        @
      </text>
      {/* Envelope front pocket */}
      <path d="M84 98L140 136L196 98V166C196 171 192 174 187 174H93C88 174 84 171 84 166V98Z" fill="#EC6F20" />
      <path d="M84 172L134 128C137.5 125 142.5 125 146 128L196 172H84Z" fill="#D45414" />
      {/* Tiny brand mark */}
      <text
        x="140"
        y="163"
        textAnchor="middle"
        fill="#FDE7CC"
        fontFamily="Georgia, serif"
        fontSize="13"
        fontWeight="700"
        letterSpacing="1"
      >
        MFC
      </text>
    </svg>
  );
}

/** Custom SVG glowing golden shield on pedestal for Set a New Password */
export function ShieldPedestalArtwork({ className = "w-52 xl:w-60" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 240 220"
      fill="none"
      aria-hidden="true"
      className={`mx-auto h-auto ${className}`}
    >
      <defs>
        <radialGradient id="mfcShieldGlow" cx="50%" cy="45%" r="50%">
          <stop offset="0%" stopColor="#FBBF24" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#EA580C" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="mfcShieldGrad" x1="120" y1="32" x2="120" y2="162" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FDBA74" />
          <stop offset="0.55" stopColor="#EA580C" />
          <stop offset="1" stopColor="#B45309" />
        </linearGradient>
      </defs>
      <circle cx="120" cy="98" r="88" fill="url(#mfcShieldGlow)" />
      {/* Stone pedestal */}
      <ellipse cx="120" cy="192" rx="68" ry="14" fill="#2A1D16" />
      <rect x="52" y="170" width="136" height="22" rx="4" fill="#5A463A" />
      <ellipse cx="120" cy="170" rx="68" ry="12" fill="#7D6555" />
      {/* Orbital security ring */}
      <ellipse
        cx="120"
        cy="104"
        rx="82"
        ry="24"
        transform="rotate(-14 120 104)"
        stroke="#FDBA74"
        strokeWidth="2.5"
        strokeOpacity="0.65"
      />
      {/* Shield body */}
      <path
        d="M120 34L172 52V104C172 135 149 156 120 166C91 156 68 135 68 104V52L120 34Z"
        fill="url(#mfcShieldGrad)"
        stroke="#FED7AA"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <path
        d="M120 48L158 61V101C158 124 141 141 120 150C99 141 82 124 82 101V61L120 48Z"
        fill="#4B200B"
        fillOpacity="0.45"
      />
      {/* Glowing padlock */}
      <path
        d="M106 94V82C106 74.268 112.268 68 120 68C127.732 68 134 74.268 134 82V94"
        stroke="#FEF3C7"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <rect x="98" y="92" width="44" height="36" rx="8" fill="#FEF3C7" />
      <circle cx="120" cy="107" r="5" fill="#9A3412" />
      <path d="M117.5 110H122.5L124 120H116L117.5 110Z" fill="#9A3412" />
    </svg>
  );
}

/** Desktop orange ribbon check badge for Password Updated! */
export function RibbonCheckBadge({ className = "w-44 sm:w-52" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 240 200"
      fill="none"
      aria-hidden="true"
      className={`mx-auto h-auto ${className}`}
    >
      {/* Sparkles & subtle rays */}
      <path d="M62 50L50 34" stroke="#F59E0B" strokeWidth="5" strokeLinecap="round" />
      <path d="M52 72L36 66" stroke="#F59E0B" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M178 50L190 34" stroke="#F59E0B" strokeWidth="5" strokeLinecap="round" />
      <path d="M188 72L204 66" stroke="#F59E0B" strokeWidth="4.5" strokeLinecap="round" />
      {/* Subtle golden sprigs */}
      <path d="M66 138C48 124 44 102 52 84" stroke="#D97706" strokeWidth="3" strokeLinecap="round" />
      <path d="M52 118C42 118 36 112 36 106C44 106 50 110 52 118Z" fill="#F59E0B" />
      <path d="M48 98C38 96 34 90 36 84C42 86 48 92 48 98Z" fill="#F59E0B" />
      <path d="M174 138C192 124 196 102 188 84" stroke="#D97706" strokeWidth="3" strokeLinecap="round" />
      <path d="M188 118C198 118 204 112 204 106C196 106 190 110 188 118Z" fill="#F59E0B" />
      <path d="M192 98C202 96 206 90 204 84C198 86 192 92 192 98Z" fill="#F59E0B" />
      {/* Ribbons */}
      <path d="M98 128L82 184L108 172L120 188L124 136Z" fill="#EA580C" />
      <path d="M142 128L158 184L132 172L120 188L116 136Z" fill="#C2410C" />
      {/* Scalloped orange seal */}
      <circle cx="120" cy="88" r="52" fill="#EA580C" />
      <circle cx="120" cy="88" r="44" fill="#F97316" />
      <circle cx="120" cy="88" r="36" stroke="#FED7AA" strokeWidth="2.5" strokeOpacity="0.65" />
      {/* Crisp white checkmark */}
      <path
        d="M101 89L114 102L141 74"
        stroke="#FFFFFF"
        strokeWidth="10"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Green scalloped check badge for Email Verified! and mobile Password Updated! */
export function ScallopedCheckBadge({ className = "w-32 sm:w-36" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 180 160"
      fill="none"
      aria-hidden="true"
      className={`mx-auto h-auto ${className}`}
    >
      <ellipse cx="90" cy="84" rx="64" ry="44" fill="#FBEBD7" />
      <path d="M36 44L24 30" stroke="#EA580C" strokeWidth="5" strokeLinecap="round" />
      <path d="M28 60L14 58" stroke="#EA580C" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M144 44L156 30" stroke="#EA580C" strokeWidth="5" strokeLinecap="round" />
      <path d="M152 60L166 58" stroke="#EA580C" strokeWidth="4.5" strokeLinecap="round" />
      {/* Scalloped green seal */}
      <path
        d="M90 22C98 22 103 28 110 30C117 32 125 30 130 35C135 40 134 48 138 54C142 60 149 64 149 72C149 80 142 84 140 91C138 98 140 106 135 111C130 116 122 115 116 119C110 123 106 130 98 130C90 130 86 123 79 121C72 119 64 121 59 116C54 111 55 103 51 97C47 91 40 87 40 79C40 71 47 67 49 60C51 53 49 45 54 40C59 35 67 36 73 32C79 28 82 22 90 22Z"
        fill="#4D8B0E"
      />
      <path
        d="M72 78L85 91L112 63"
        stroke="#FFFFFF"
        strokeWidth="10"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Simple orange padlock emblem on soft peach oval (mobile Forgot & Reset) */
export function PadlockEmblem({ className = "w-28" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 140 104"
      fill="none"
      aria-hidden="true"
      className={`mx-auto h-auto ${className}`}
    >
      <ellipse cx="70" cy="58" rx="54" ry="30" fill="#FBE8D2" />
      <path d="M108 30L116 18" stroke="#EA580C" strokeWidth="4" strokeLinecap="round" />
      <path d="M116 42L128 38" stroke="#EA580C" strokeWidth="4" strokeLinecap="round" />
      <path
        d="M52 46V35C52 25.0589 60.0589 17 70 17C79.9411 17 88 25.0589 88 35V46"
        stroke="#D95E18"
        strokeWidth="6.5"
        strokeLinecap="round"
      />
      <rect x="44" y="45" width="52" height="40" rx="10" stroke="#D95E18" strokeWidth="6" fill="#FFF7ED" />
      <circle cx="70" cy="61" r="5" fill="#D95E18" />
      <path d="M68 64H72L73.5 74H66.5L68 64Z" fill="#D95E18" />
    </svg>
  );
}

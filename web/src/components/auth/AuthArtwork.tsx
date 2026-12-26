import React from "react";
import Link from "next/link";
import Image from "next/image";

/**
 * Auth layout artwork slots and brand wordmark.
 * Generated image files were removed at the user's request — drop the
 * user-supplied full extracted assets into `web/public/images/auth/` and wire
 * them into these slots.
 */

export function MfcWordmark({
  tone = "light",
  centered = false,
  compact = false,
  showSwoosh = true,
}: {
  tone?: "light" | "dark";
  centered?: boolean;
  compact?: boolean;
  showSwoosh?: boolean;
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
        {showSwoosh && (
          <svg
            viewBox="0 0 68 8"
            fill="none"
            aria-hidden="true"
            className={`mt-0.5 ${compact ? "h-1.5 w-12" : "h-2 w-14"} ${accent}`}
          >
            <path
              d="M3 6C20 1.5 48 1.5 65 6"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </svg>
        )}
      </div>
      <span aria-hidden="true" className={`w-px ${compact ? "h-10" : "h-12"} ${divider}`} />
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
        className="block h-[42px] w-full sm:h-[58px] lg:h-[72px]"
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

/** Real user-supplied MFC building sketch (full uncropped RGBA WebP) */
export function BuildingSketch({
  className = "",
  opacityClass = "opacity-95",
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
        src="/images/auth/mfc-storefront-sketch.webp"
        alt=""
        width={600}
        height={200}
        priority
        sizes="(max-width: 640px) 92vw, 520px"
        className={`h-auto w-full max-w-[380px] object-contain sm:max-w-[460px] ${opacityClass}`}
      />
    </div>
  );
}

/** Real user-supplied 3D MFC envelope on stone pedestal (full uncropped RGBA WebP) */
export function EnvelopeArtwork({ className = "" }: { className?: string }) {
  return (
    <div className={`mx-auto flex justify-center ${className}`}>
      <Image
        src="/images/auth/verify-envelope.webp"
        alt="Orange MFC envelope with an email symbol on a stone pedestal"
        width={900}
        height={895}
        priority
        sizes="(max-width: 1023px) 240px, 420px"
        className="h-auto w-full object-contain"
      />
    </div>
  );
}

/** Slot awaiting user-supplied security shield asset */
export function ShieldPedestalArtwork({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={className} />;
}

/** Real user-supplied 3D orange ribbon check badge with golden laurels & sparkles (full uncropped RGBA WebP) */
export function RibbonCheckBadge({ className = "" }: { className?: string }) {
  return (
    <div className={`mx-auto flex justify-center ${className}`}>
      <Image
        src="/images/auth/ribbon-check-badge.webp"
        alt="Verified orange ribbon check badge"
        width={720}
        height={497}
        priority
        sizes="(max-width: 767px) 0vw, 340px"
        className="h-auto w-full object-contain drop-shadow-[0_12px_20px_rgba(184,59,11,0.16)]"
      />
    </div>
  );
}

/** Crisp green scalloped check badge on soft peach oval with orange burst rays */
export function ScallopedCheckBadge({ className = "" }: { className?: string }) {
  // Build a smooth 12-lobe scalloped circle path centered at (110, 86)
  const cx = 110;
  const cy = 86;
  const lobes = 12;
  const outerR = 52;
  const innerR = 45.5;
  const steps = lobes * 8;
  let d = "";
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * Math.PI * 2 - Math.PI / 2;
    const wave = (Math.cos(angle * lobes) + 1) / 2;
    const r = innerR + (outerR - innerR) * wave;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    d += `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`;
  }
  d += "Z";

  return (
    <div className={`mx-auto flex justify-center ${className}`}>
      <svg
        viewBox="0 0 220 160"
        fill="none"
        role="img"
        aria-label="Success checkmark badge"
        className="h-auto w-full"
      >
        <defs>
          <linearGradient id="mfcScallopGreen" x1="70" y1="34" x2="148" y2="138" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#72B000" />
            <stop offset="55%" stopColor="#529100" />
            <stop offset="100%" stopColor="#3B7200" />
          </linearGradient>
        </defs>
        {/* Soft warm peach oval backdrop */}
        <ellipse
          cx="110"
          cy="94"
          rx="86"
          ry="46"
          transform="rotate(-5 110 94)"
          fill="#FCEAD6"
        />
        {/* 6 orange celebration burst rays */}
        <g stroke="#E65100" strokeWidth="5.5" strokeLinecap="round">
          <line x1="65" y1="18" x2="70" y2="30" />
          <line x1="42" y1="30" x2="53" y2="39" />
          <line x1="30" y1="53" x2="42" y2="56" />
          <line x1="156" y1="19" x2="151" y2="31" />
          <line x1="178" y1="31" x2="167" y2="40" />
          <line x1="190" y1="54" x2="178" y2="57" />
        </g>
        {/* Green scalloped seal */}
        <path d={d} fill="url(#mfcScallopGreen)" />
        {/* Crisp white checkmark */}
        <path
          d="M87 87.5L102.5 103L135 70.5"
          stroke="#FFFFFF"
          strokeWidth="12.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

/** Slot awaiting user-supplied dark-background biryani asset */
export function BiryaniDarkArtwork({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={className} />;
}

/** Existing user-supplied copper biryani handi (full uncropped RGBA WebP) */
export function BiryaniCreamArtwork({ className = "" }: { className?: string }) {
  return (
    <div className={`flex justify-center ${className}`}>
      <Image
        src="/images/auth/verify-biryani.webp"
        alt="Hyderabadi chicken dum biryani in a copper handi with red onion rings, lemon, and fresh mint"
        width={900}
        height={602}
        priority
        sizes="(max-width: 1023px) 0vw, 400px"
        className="h-auto w-full object-contain drop-shadow-[0_14px_24px_rgba(68,32,12,0.20)]"
      />
    </div>
  );
}

/** Slot awaiting user-supplied mobile padlock asset */
export function PadlockEmblem({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={className} />;
}

import Link from "next/link";

interface BrandLogoProps {
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
  href?: string;
}

const SIZES = {
  sm: "h-8 w-8",
  md: "h-9 w-9",
  lg: "h-11 w-11",
};

export function BrandLogo({ size = "md", showWordmark = true, href = "/" }: BrandLogoProps) {
  const mark = (
    <span className="inline-flex items-center gap-2.5">
      <span
        className={`relative flex ${SIZES[size]} items-center justify-center rounded-xl border border-violet-400/35 bg-gradient-to-br from-violet-600/30 via-indigo-600/20 to-cyan-500/25 shadow-[0_0_24px_-6px_rgba(139,92,246,0.55)]`}
      >
        <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="mg-logo-grad" x1="4" y1="26" x2="28" y2="6" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#A78BFA" />
              <stop offset="50%" stopColor="#818CF8" />
              <stop offset="100%" stopColor="#22D3EE" />
            </linearGradient>
          </defs>
          <path
            d="M5 24V9.5L16 18.5L27 9.5V24"
            stroke="url(#mg-logo-grad)"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="16" cy="18.5" r="2.6" fill="#34D399" />
        </svg>
      </span>
      {showWordmark ? (
        <span className="text-base font-bold tracking-tight text-slate-50">
          Middle<span className="text-cyan-300">Ground</span>
        </span>
      ) : null}
    </span>
  );

  if (!href) return mark;
  return (
    <Link href={href} className="inline-flex items-center transition hover:opacity-95">
      {mark}
    </Link>
  );
}

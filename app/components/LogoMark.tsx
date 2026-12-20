import { useId } from "react";

/** Neukey's mark: a key whose bow is a three-node key-point graph. */
export function LogoMark({ className }: { className?: string }) {
  const gradientId = `neukey-logo-${useId().replace(/:/g, "")}`;
  return (
    <svg viewBox="0 0 128 128" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={gradientId} x1="20" y1="30" x2="115" y2="90" gradientUnits="userSpaceOnUse">
          <stop stopColor="#22d3ee" />
          <stop offset=".5" stopColor="#38bdf8" />
          <stop offset="1" stopColor="#2563eb" />
        </linearGradient>
      </defs>
      <g fill="none" stroke={`url(#${gradientId})`} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M32 42 L32 86 L76 64 Z" />
        <path d="M76 64 H106" />
      </g>
      <g fill={`url(#${gradientId})`}>
        <circle cx="32" cy="42" r="10" />
        <circle cx="32" cy="86" r="10" />
        <circle cx="76" cy="64" r="10" />
        <rect x="88" y="60" width="7" height="18" rx="3.5" />
        <rect x="99" y="60" width="7" height="24" rx="3.5" />
      </g>
    </svg>
  );
}

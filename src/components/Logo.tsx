// Redrawn from the design: a rounded octagon, split by a diagonal gap, with the diagonal line poking out past the corners.
// `color` is the octagon and the two outer ticks; `slash` is the gap and must match whatever sits behind the logo
// (white on a white modal, the page background on the dark nav). Replace with your exported SVG when you have it.
export function LogoMark({ className = "h-10 w-10", color = "currentColor", slash = "#fff" }: { className?: string; color?: string; slash?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <path d="M13 4H27L36 13V27L27 36H13L4 27V13Z" fill={color} stroke={color} strokeWidth="2" strokeLinejoin="round" />
      <path d="M7.5 32.5L32.5 7.5" stroke={slash} strokeWidth="3.4" />
      <path d="M3 37L6 34M34 6L37 3" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

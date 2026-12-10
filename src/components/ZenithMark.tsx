/** The zenith: the sky dome over a horizon, and the point straight above the observer. */
export default function ZenithMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M 4 25 A 12 12 0 0 1 28 25" fill="none" stroke="#8fa0b8" strokeWidth="2" strokeDasharray="2 3" strokeLinecap="round" />
      <line x1="2" y1="25" x2="30" y2="25" stroke="#f4eedf" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="16" y1="25" x2="16" y2="9" stroke="#f4eedf" strokeWidth="2" />
      <circle cx="16" cy="7" r="4" fill="#ffc23d" />
      <circle cx="16" cy="25" r="2.5" fill="#f4eedf" />
    </svg>
  );
}

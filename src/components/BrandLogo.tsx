import { cn } from '../utils/format';

interface BrandLogoProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
  className?: string;
}

/**
 * Original geometric mining-inspired strata & shield emblem.
 * Three stepped open-cast terrace lines enclosing a structural core diamond.
 */
export function BrandLogo({ variant = 'dark', compact = false, className }: BrandLogoProps) {
  const fg = variant === 'light' ? '#FAF9F6' : '#20221F';
  const sub = variant === 'light' ? 'rgba(250,249,246,0.6)' : 'rgba(32,34,31,0.58)';

  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <svg
        width={compact ? 28 : 34}
        height={compact ? 28 : 34}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
      >
        {/* Outer octagonal architectural frame */}
        <path d="M11 2H25L34 11V25L25 34H11L2 25V11L11 2Z" stroke={fg} strokeWidth="1.75" />
        {/* Stepped mine bench strata */}
        <path d="M7 22H14L18 16L22 22H29" stroke={fg} strokeWidth="1.75" strokeLinejoin="miter" />
        <path d="M9.5 26.5H26.5" stroke={fg} strokeWidth="1.5" strokeOpacity="0.65" />
        {/* Ember structural beacon */}
        <path d="M18 7.5L22.5 12L18 16.5L13.5 12L18 7.5Z" fill="#E65C28" />
      </svg>
      {!compact && (
        <div className="leading-none">
          <div
            className="font-display font-bold tracking-[0.06em] uppercase text-[21px]"
            style={{ color: fg }}
          >
            Mineguard
          </div>
          <div className="font-mono text-[9px] uppercase tracking-[0.2em] mt-0.5" style={{ color: sub }}>
            Mine operations
          </div>
        </div>
      )}
    </div>
  );
}

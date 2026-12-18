'use client';

// A client component on purpose: a page with hundreds of icons then carries each one's few words (icon, size, name)
// in its data, not the frame and the picture a second time beside the HTML. It keeps no state.
import { iconUrl } from '@/lib/wow';

function initials(name?: string) {
  if (!name) return '?';
  const parts = name.replace(/[^A-Za-z ]/g, ' ').trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?';
}

/**
 * A game icon in the in-game bevel. Pictures come from Blizzard's own icon server; when one fails to load,
 * the layout's error listener marks the frame and it shows the name's initials instead.
 */
export function WowIcon({
  icon,
  size = 36,
  quality,
  name,
  className = '',
  rounded,
  eager,
  decorative,
}: {
  icon?: string | null;
  size?: number;
  quality?: number;
  name?: string;
  className?: string;
  rounded?: boolean;
  eager?: boolean;
  /** Beside its own name in text: the picture then says nothing to a screen reader (the name still gives the initials). */
  decorative?: boolean;
}) {
  // 36px pictures stay sharp up to ~20 CSS px on a 2x screen; anything larger takes the 56px set.
  const src = iconUrl(icon, size <= 20 ? 'medium' : 'large');
  // No picture known for it (the data then holds the game's question mark): the name's initials, as for one that fails.
  const unknown = !!name && (!icon || icon.toLowerCase() === 'inv_misc_questionmark');
  return (
    <span
      className={className ? `wi ${className}` : 'wi'}
      data-q={quality ?? undefined}
      data-initials={initials(name)}
      data-broken={unknown ? '' : undefined}
      style={{ width: size, height: size, borderRadius: rounded ? '999px' : undefined }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {unknown ? null : <img src={src} alt={decorative ? '' : (name ?? '')} width={size} height={size} loading={eager ? 'eager' : 'lazy'} decoding="async" />}
    </span>
  );
}

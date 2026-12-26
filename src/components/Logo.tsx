import { BRAND_CONFIG } from '../config/brand';

interface LogoProps {
  size?: number;
  customDataUrl?: string | null;
  className?: string;
  rounded?: 'xl' | '2xl' | 'full';
}

export const DEFAULT_APP_LOGO_SRC = BRAND_CONFIG.logoSrc;

/**
 * Logo resmi EduSpace ID (atau logo lembaga kustom yang diunggah pengguna).
 */
export function Logo({ size = 38, customDataUrl, className = '', rounded = '2xl' }: LogoProps) {
  const isCustom = Boolean(customDataUrl && customDataUrl.startsWith('data:'));
  const src = isCustom ? customDataUrl! : DEFAULT_APP_LOGO_SRC;
  const radiusClass =
    rounded === 'full' ? 'rounded-full' : rounded === 'xl' ? 'rounded-xl' : 'rounded-2xl';
  return (
    <img
      src={src}
      width={size}
      height={size}
      alt={`Logo ${BRAND_CONFIG.appName}`}
      referrerPolicy="no-referrer"
      className={`${isCustom ? 'object-cover' : 'object-contain p-0.5'} shrink-0 shadow-sm ring-1 ring-black/10 dark:ring-white/15 bg-white ${radiusClass} ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

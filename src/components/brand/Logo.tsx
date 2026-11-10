import type { CSSProperties } from 'react';
import {
  LOGO_CLEAR_SPACE,
  LOGO_DIMENSIONS,
  LOGO_WIDTHS,
  logoAsset,
  normalizeLogoLabel,
  validateLogoClassName,
  type LogoSize,
  type LogoTone,
  type LogoVariant,
} from '@/lib/branding/presentation';

export interface LogoProps {
  variant?: LogoVariant;
  tone?: LogoTone;
  size?: LogoSize;
  className?: string;
  label?: string;
  decorative?: boolean;
}

/**
 * Canonical eCourier artwork. Static supplied SVGs preserve the trusted outlined geometry exactly;
 * tone selection never recolors or filters an asset.
 */
export function Logo({
  variant = 'horizontal',
  tone,
  size = 'md',
  className,
  label,
  decorative = false,
}: LogoProps) {
  const dimensions = LOGO_DIMENSIONS[variant];
  const width = LOGO_WIDTHS[variant][size];
  const padding = LOGO_CLEAR_SPACE[variant][size];
  const outerClassName = validateLogoClassName(className);
  const a11y = decorative
    ? { 'aria-hidden': true as const }
    : { role: 'img' as const, 'aria-label': normalizeLogoLabel(label) };

  return (
    <span
      {...a11y}
      dir="ltr"
      lang="en"
      translate="no"
      className={outerClassName ?? 'inline-block'}
    >
      <span
        className="box-content grid shrink-0 overflow-visible"
        style={{ width, padding } as CSSProperties}
      >
        {tone ? (
          <LogoImage variant={variant} tone={tone} dimensions={dimensions} width={width} />
        ) : (
          <>
            <LogoImage
              variant={variant}
              tone="color"
              dimensions={dimensions}
              width={width}
              className="ec-logo-auto-light"
            />
            <LogoImage
              variant={variant}
              tone="reversed"
              dimensions={dimensions}
              width={width}
              className="ec-logo-auto-dark"
            />
          </>
        )}
      </span>
    </span>
  );
}

function LogoImage({
  variant,
  tone,
  dimensions,
  width,
  className,
}: {
  variant: LogoVariant;
  tone: LogoTone;
  dimensions: { width: number; height: number };
  width: number;
  className?: string;
}) {
  return (
    // Local SVG files are selected directly to preserve exact source fidelity and tone mapping.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={logoAsset(variant, tone)}
      alt=""
      aria-hidden="true"
      width={dimensions.width}
      height={dimensions.height}
      draggable={false}
      className={`${className ?? ''} ec-logo-image col-start-1 row-start-1 h-auto max-w-none select-none`}
      style={{ width, transform: 'none', filter: 'none' }}
    />
  );
}

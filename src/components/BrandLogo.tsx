import React from 'react';

export type BrandLogoVariant = 'navbar' | 'footer' | 'admin' | 'badge';

interface BrandLogoProps {
  variant?: BrandLogoVariant;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ variant = 'navbar', className = '' }) => {
  const imgElement = (
    <img
      src="/images/logo.webp"
      srcSet="/images/logo.webp 1x, /images/logo@2x.webp 2x"
      alt="Joy Rides - Self drive cars, tours & travels"
      width={640}
      height={319}
      decoding="async"
      className={`brand-logo-img brand-logo-${variant} ${className}`.trim()}
    />
  );

  if (variant === 'footer' || variant === 'badge') {
    return (
      <span className={`brand-logo-white-badge brand-logo-white-badge-${variant}`}>
        {imgElement}
      </span>
    );
  }

  return imgElement;
};

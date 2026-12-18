import React from 'react';

interface BrandLogoProps {
  idSuffix?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ idSuffix = 'nav' }) => {
  const goldId = `jrGoldGrad-${idSuffix}`;
  const bgId = `jrShieldBg-${idSuffix}`;

  return (
    <svg
      width="40"
      height="46"
      viewBox="0 0 100 116"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="brand-logo-img"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={goldId} x1="50" y1="8" x2="50" y2="108" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f7e3a1" />
          <stop offset="50%" stopColor="#d4a243" />
          <stop offset="100%" stopColor="#9b6b19" />
        </linearGradient>
        <linearGradient id={bgId} x1="50" y1="4" x2="50" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0f3d32" />
          <stop offset="100%" stopColor="#071f19" />
        </linearGradient>
      </defs>
      <path
        d="M50 3C68 3 84 6.8 94 11.2V56.5C94 84.5 72.5 103.5 50 113C27.5 103.5 6 84.5 6 56.5V11.2C16 6.8 32 3 50 3Z"
        fill={`url(#${bgId})`}
      />
      <path
        d="M50 8.5C66 8.5 80 11.8 88.5 15.4V56C88.5 80.5 69.5 97.8 50 106.5C30.5 97.8 11.5 80.5 11.5 56V15.4C20 11.8 34 8.5 50 8.5Z"
        stroke={`url(#${goldId})`}
        strokeWidth="3.6"
        strokeLinejoin="round"
        fill="none"
      />
      <path
        d="M40 31V61C40 70.5 34.2 76 25.5 76C21.2 76 18 74.5 16 72.2"
        stroke={`url(#${goldId})`}
        strokeWidth="6.5"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M51 31.5H67.5C75.8 31.5 81 36.2 81 43.2C81 49.4 76.6 53.6 69.8 54.6L81.5 74.5H72.5L61.8 55.4H58.5V74.5H51V31.5ZM58.5 38V49H66.5C71 49 73.5 46.8 73.5 43.4C73.5 40 71 38 66.5 38H58.5Z"
        fill={`url(#${goldId})`}
      />
    </svg>
  );
};

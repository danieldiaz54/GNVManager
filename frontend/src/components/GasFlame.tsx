import { useId } from 'react';

interface GasFlameProps {
  className?: string;
  size?: number;
}

export default function GasFlame({ className = 'w-7 h-7', size = 28 }: GasFlameProps) {
  const uid = useId();
  const envelopeId = `${uid}-envelope`;
  const innerId = `${uid}-inner`;

  return (
    <div className={`inline-flex items-center justify-center ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id={envelopeId} x1="12" y1="22" x2="12" y2="2" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0369a1" />
            <stop offset="100%" stopColor="#0ea5e9" />
          </linearGradient>

          <linearGradient id={innerId} x1="12" y1="20" x2="12" y2="10" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0284c7" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#bae6fd" stopOpacity="0.95" />
          </linearGradient>
        </defs>

        <path
          d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"
          stroke={`url(#${envelopeId})`}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill={`url(#${envelopeId})`}
          fillOpacity="0.14"
        />

        <path
          d="M12 18.5c-1.2 0-2.2-1-2.2-2.2 0-1.2 1-2.2 2.2-3.8 1.2 1.6 2.2 2.6 2.2 3.8 0 1.2-1 2.2-2.2 2.2z"
          fill={`url(#${innerId})`}
        />
      </svg>
    </div>
  );
}

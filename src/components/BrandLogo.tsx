import React, { useId } from 'react';

interface BrandLogoMarkProps {
  className?: string;
}

/**
 * Emblema vetorial oficial do Nossos Ritmos com fundo totalmente transparente,
 * sem caixa, borda ou sombra: duas figuras em traço contínuo com preenchimentos
 * deslocados e linhas rítmicas onduladas na paleta institucional do sistema.
 */
export function BrandLogoMark({ className = 'h-10 w-10' }: BrandLogoMarkProps) {
  const uid = useId().replace(/:/g, '');
  const figWineId = `nr-fig-wine-${uid}`;
  const figGoldId = `nr-fig-gold-${uid}`;
  const rhythmLineId = `nr-rhythm-line-${uid}`;

  return (
    <svg
      viewBox="7 10 82 76"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`${className} shrink-0`}
    >
      <defs>
        <linearGradient id={figWineId} x1="16" y1="18" x2="44" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#B84A62" />
          <stop offset="100%" stopColor="#6B1D2F" />
        </linearGradient>
        <linearGradient id={figGoldId} x1="50" y1="28" x2="78" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E9B85B" />
          <stop offset="100%" stopColor="#C9872B" />
        </linearGradient>
        <linearGradient id={rhythmLineId} x1="12" y1="74" x2="84" y2="74" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6B1D2F" />
          <stop offset="50%" stopColor="#C4838A" />
          <stop offset="100%" stopColor="#3B6978" />
        </linearGradient>
      </defs>

      {/* Preenchimentos deslocados */}
      <circle cx="29.5" cy="20.5" r="5.6" fill={`url(#${figWineId})`} />
      <path
        d="M15.2 35.4C20.8 35.4 25.2 34.4 28.4 32.2C33.2 29 39.2 23.2 44.8 18.2C43.2 24.8 39.2 30.8 36.8 35.6C35.2 38.8 35.8 45.2 36.2 52.8C36.5 56.2 34.2 57.5 32.8 54.4C31.2 50.8 29.8 48.8 28.4 48.8C27 48.8 25.8 52.2 24.4 58.6C23.8 52.4 24.2 46.2 23.8 42.6C23.3 39.2 19.6 37.6 15.2 35.4Z"
        fill={`url(#${figWineId})`}
      />

      <circle cx="62.2" cy="28.6" r="5" fill={`url(#${figGoldId})`} />
      <path
        d="M48.8 38.2C54.6 40.2 59.2 41.2 63.4 40.6C67.8 40 72.4 38 77.6 35.8C75 41.2 71.8 45.4 70.6 49.6C69.6 53 70.6 57.4 71.8 61.6C68.6 58.2 66.2 53.6 63.8 53.6C61.6 53.6 59.6 57.6 57.4 62.2C56.8 56.8 57.6 51.6 56.8 48.2C55.8 44.4 52.4 41.6 48.8 38.2Z"
        fill={`url(#${figGoldId})`}
      />

      {/* Traço contínuo em nanquim */}
      <circle cx="31" cy="19.6" r="5.6" stroke="#2B141A" strokeWidth="2.9" />
      <circle cx="63.4" cy="27.8" r="5" stroke="#2B141A" strokeWidth="2.8" />

      <path
        d="M24.8 58.4C24.8 51.8 25.4 45.4 24.8 41.8C24.2 38.6 19.6 37.2 14.8 35.2C13.6 34.7 13.8 33.1 15.4 33.1C21.2 33.1 25.8 32.2 29.4 29.8C34.8 26.2 40.4 20.6 45 16.8C46.5 15.6 48.2 17 47.1 19.3C43.8 26 39.2 31.8 37.8 36.2C36.4 40.6 37.6 49.4 39.2 57.8C40.4 64 46.8 64.2 48.2 57.4C49.4 51.4 48.4 44.2 47.4 38.8C47 36.8 48.6 35.6 50.4 36.4C55.4 38.6 60.2 39.8 64.6 39.2C69.2 38.6 73.8 36.6 78.2 34.4C79.6 33.7 80.8 35.2 79.8 36.8C76.2 42.2 72.4 46.2 71.8 50.4C71.2 54.4 72.4 58.6 73.6 62"
        stroke="#2B141A"
        strokeWidth="2.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      <path
        d="M27.8 53.8C28.8 50 30.2 48.6 31.6 48.6C33.2 48.6 34.4 50.8 35.6 54.8"
        stroke="#2B141A"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path
        d="M57.8 61.8C59.4 56.6 61.6 53.2 63.8 53.2C66.2 53.2 68.4 56.2 70 60.2"
        stroke="#2B141A"
        strokeWidth="2.8"
        strokeLinecap="round"
      />

      {/* Linhas de ritmo na base */}
      <path
        d="M12 73.5C20 73.5 23 67.5 29.5 67.5C36 67.5 39 77 46 77C53 77 56.5 68 63.5 68C70.5 68 74 73.5 84 73.5"
        stroke={`url(#${rhythmLineId})`}
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M18 80.5C25 80.5 28.5 76.5 34.5 76.5C40.5 76.5 44 82.5 51 82.5C58 82.5 62 77 68.5 77C74 77 77 80 81.5 80"
        stroke="#C4838A"
        strokeOpacity="0.75"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Pontos dinâmicos de ritmo */}
      <circle cx="11.5" cy="27.5" r="2.7" fill="#6B1D2F" />
      <circle cx="52.5" cy="22.5" r="2.1" fill="#3B6978" />
      <circle cx="83" cy="26.5" r="2.6" fill="#D99B38" />
      <circle cx="19" cy="48.5" r="1.8" fill="#C4838A" />
      <circle cx="81.5" cy="51.5" r="1.9" fill="#3B6978" />
      <circle cx="62" cy="63.5" r="1.7" fill="#D99B38" />
    </svg>
  );
}

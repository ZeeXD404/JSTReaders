import React from 'react';

interface JstLogoProps {
  size?: 'sm' | 'md' | 'xl';
  showWordmark?: boolean;
  subtitle?: string;
}

export const JstLogo: React.FC<JstLogoProps> = ({
  size = 'sm',
  showWordmark = true,
  subtitle,
}) => {
  const iconDim =
    size === 'xl' ? 'w-24 h-24' : size === 'md' ? 'w-10 h-10' : 'w-8 h-8';

  return (
    <div
      className={
        size === 'xl'
          ? 'flex flex-col items-center text-center gap-4'
          : 'flex items-center gap-2.5 shrink-0'
      }
    >
      {/* Komikku-inspired geometric folded panel + JST emblem */}
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconDim} shrink-0`}
        aria-hidden="true"
      >
        <rect
          x="4"
          y="4"
          width="56"
          height="56"
          rx="16"
          className="fill-zinc-900 dark:fill-zinc-900 stroke-zinc-700/80"
          strokeWidth="2"
        />
        {/* Open comic book / panel fold */}
        <path
          d="M16 18C16 15.7909 17.7909 14 20 14H30V50H20C17.7909 50 16 48.2091 16 46V18Z"
          className="fill-zinc-800"
        />
        <path
          d="M34 14H44C46.2091 14 48 15.7909 48 18V46C48 48.2091 46.2091 50 44 50H34V14Z"
          className="fill-rose-600"
        />
        {/* Dynamic comic speed/bookmark ribbon */}
        <path
          d="M38 14H44V29L41 26.5L38 29V14Z"
          className="fill-white/95"
        />
        {/* Clean J-mark spine accent */}
        <path
          d="M25 22V37C25 39.7614 22.7614 42 20 42H19"
          stroke="#FFFFFF"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>

      {showWordmark && (
        <div className={size === 'xl' ? 'space-y-1.5' : ''}>
          <span
            className={
              size === 'xl'
                ? 'block font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-zinc-900 dark:text-white whitespace-nowrap'
                : 'block font-display text-lg font-bold tracking-tight text-zinc-900 dark:text-white whitespace-nowrap'
            }
          >
            JST Readers
          </span>
          {subtitle && (
            <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 font-medium max-w-md mx-auto">
              {subtitle}
            </p>
          )}
        </div>
      )}
    </div>
  );
};

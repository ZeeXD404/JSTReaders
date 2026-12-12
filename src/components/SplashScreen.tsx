import React, { useEffect, useState } from 'react';
import { JstLogo } from './JstLogo';

interface SplashScreenProps {
  ready: boolean;
  statusLabel: string;
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  ready,
  statusLabel,
  onFinish,
}) => {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (!ready) return;
    const t1 = setTimeout(() => setFading(true), 450);
    const t2 = setTimeout(() => onFinish(), 750);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [ready, onFinish]);

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0B0B0F] text-white px-6 transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center max-w-md w-full">
        <JstLogo
          size="xl"
          subtitle="Baca Manhwa, Manhua, Manga Berbahasa Indonesia"
        />

        <div className="mt-10 w-52 space-y-2.5 text-center">
          <div className="h-1 w-full rounded-full bg-zinc-800 overflow-hidden">
            <div
              className={`h-full bg-rose-600 rounded-full transition-all duration-500 ${
                ready ? 'w-full' : 'w-2/3 animate-pulse'
              }`}
            />
          </div>
          <p className="text-xs text-zinc-400 font-medium">{statusLabel}</p>
        </div>
      </div>
    </div>
  );
};

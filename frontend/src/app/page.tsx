"use client";

import dynamic from 'next/dynamic';
import { ThemeToggle } from "@/components/theme-toggle";

const Converter = dynamic(() => import('@/components/converter').then((mod) => mod.Converter), {
  ssr: false,
});

export default function Home() {
  return (
    <main className="h-[100dvh] w-screen overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 font-sans selection:bg-pink-200 dark:selection:bg-pink-900/50 relative flex flex-col">
      
      {/* Dynamic Animated Background - POP STYLE */}
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-[10%] -left-[10%] w-[50%] h-[50%] rounded-full bg-pink-500/30 dark:bg-pink-500/20 blur-[100px] mix-blend-multiply dark:mix-blend-screen animate-pulse" style={{ animationDuration: '8s' }} />
        <div className="absolute top-[10%] -right-[10%] w-[40%] h-[60%] rounded-full bg-cyan-400/30 dark:bg-cyan-500/20 blur-[100px] mix-blend-multiply dark:mix-blend-screen animate-pulse" style={{ animationDuration: '10s' }} />
        <div className="absolute -bottom-[10%] left-[20%] w-[50%] h-[50%] rounded-full bg-yellow-400/30 dark:bg-yellow-500/20 blur-[120px] mix-blend-multiply dark:mix-blend-screen animate-pulse" style={{ animationDuration: '12s' }} />
      </div>

      <div className="absolute top-6 right-6 z-50">
        <ThemeToggle />
      </div>

      {/* Main App Container */}
      <div className="flex-1 w-full min-h-0 relative z-10 flex flex-col items-center justify-center p-4 sm:p-6 md:p-12">
        <Converter />
      </div>

    </main>
  );
}

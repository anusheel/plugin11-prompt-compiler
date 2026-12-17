import { ArrowUpRight, Terminal } from 'lucide-react';
import { cn } from '@/lib/utils';

interface TopBarProps {
  engine: 'live-llm' | 'deterministic-fallback';
  latencyMs: number;
  isCompiling: boolean;
}

export function TopBar({ engine, latencyMs, isCompiling }: TopBarProps) {
  const isLive = engine === 'live-llm';

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200/70 bg-[#fafafa]/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-zinc-950 text-white">
            <Terminal className="h-3.5 w-3.5" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-zinc-950">
            Prompt-to-Plugin 1.1
          </span>
          <a
            href="https://x.com/vercel/status/2133313310997033451"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-0.5 text-xs text-zinc-400 transition-colors hover:text-zinc-700"
          >
            <span>@vercel 1.1</span>
            <ArrowUpRight className="h-3 w-3" />
          </a>
        </div>

        <div className="inline-flex items-center gap-2 text-xs text-zinc-500">
          <span
            className={cn(
              'h-1.5 w-1.5 rounded-full',
              isCompiling
                ? 'animate-pulse bg-amber-500'
                : 'bg-emerald-500'
            )}
          />
          <span className="font-mono text-[11px] tracking-tight">
            {isCompiling
              ? 'Compiling…'
              : isLive
                ? `Live LLM · ${latencyMs}ms`
                : 'Live'}
          </span>
        </div>
      </div>
    </header>
  );
}

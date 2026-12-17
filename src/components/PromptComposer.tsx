import * as React from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { POLICY_PRESETS, type PolicyPreset } from '@/lib/presets';
import { cn } from '@/lib/utils';

interface PromptComposerProps {
  prompt: string;
  activePresetId: string | null;
  isCompiling: boolean;
  onPromptChange: (value: string) => void;
  onSelectPreset: (preset: PolicyPreset) => void;
  onCompile: () => void;
}

const FEATURED_PILLS: Array<{ id: string; label: string }> = [
  { id: 'zero-leak', label: 'Zero-Leak Guardrail' },
  { id: 'auto-format', label: 'Auto-Format & Typecheck' },
  { id: 'finops-cap', label: 'FinOps Spend Cap' },
];

export function PromptComposer({
  prompt,
  activePresetId,
  isCompiling,
  onPromptChange,
  onSelectPreset,
  onCompile,
}: PromptComposerProps) {
  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      onCompile();
    }
  };

  const featuredPresets = React.useMemo(
    () =>
      FEATURED_PILLS.map((pill) => {
        const preset = POLICY_PRESETS.find((p) => p.id === pill.id);
        return preset ? { ...pill, preset } : null;
      }).filter((item): item is { id: string; label: string; preset: PolicyPreset } =>
        Boolean(item)
      ),
    []
  );

  return (
    <section className="space-y-8">
      {/* Centered Hero Copy */}
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-950 sm:text-4xl">
          Turn plain English into portable agent hooks.
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-zinc-500 sm:text-base">
          Write one guardrail. Run it deterministically across Claude Code, Codex,
          Cursor, and Antigravity.
        </p>
      </div>

      {/* Single Calm Composer Card */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm transition-shadow focus-within:border-zinc-300 focus-within:shadow-md">
        <textarea
          value={prompt}
          onChange={(e) => onPromptChange(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={2}
          aria-label="Describe your agent guardrail in plain English"
          placeholder="Block destructive shell commands, redact secrets in outputs, and require approval before git push..."
          className="w-full resize-none border-0 bg-transparent px-1 pt-0.5 pb-3 text-[15px] leading-relaxed text-zinc-950 placeholder:text-zinc-400 focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-3">
          {/* 3 Clean Short Preset Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {featuredPresets.map(({ id, label, preset }) => {
              const isActive = activePresetId === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectPreset(preset)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs font-medium transition-all cursor-pointer',
                    isActive
                      ? 'border-zinc-300 bg-zinc-100 text-zinc-950'
                      : 'border-zinc-200/80 bg-white text-zinc-500 hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-900'
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Primary Black CTA */}
          <Button
            onClick={onCompile}
            disabled={isCompiling || !prompt.trim()}
            size="default"
            className="rounded-xl px-4"
          >
            {isCompiling ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Compiling…
              </>
            ) : (
              <>
                Compile Plugin
                <ArrowRight className="h-3.5 w-3.5" />
              </>
            )}
          </Button>
        </div>
      </div>
    </section>
  );
}

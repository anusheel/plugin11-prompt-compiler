import * as React from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  Play,
  ShieldAlert,
  ShieldBan,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { simulateCrossAgent } from '@/lib/fallbackCompiler';
import type {
  CompiledHookRule,
  CompileResponse,
  HookDecision,
  SimulationCase,
} from '@/lib/types';
import { cn } from '@/lib/utils';

interface HeroResultCardProps {
  compiled: CompileResponse;
  showStudio: boolean;
  onToggleStudio: () => void;
  onDownloadHooksJson: () => void;
  onTrySim: (sim: SimulationCase) => void;
}

function decisionBadgeVariant(
  decision: HookDecision
): 'rose' | 'blue' | 'amber' | 'emerald' {
  if (decision === 'deny') return 'rose';
  if (decision === 'defer') return 'blue';
  if (decision === 'ask') return 'amber';
  return 'emerald';
}

function formatCommandChip(sim: SimulationCase): string {
  const firstClause = sim.input
    .split('&&')[0]
    .replace(/\s*\(.*\)\s*$/, '')
    .replace(/\s*\/\/.*$/, '')
    .trim();

  let compact = firstClause;
  if (compact.startsWith('rm -rf /prod')) {
    compact = 'rm -rf /prod';
  } else if (compact.startsWith('.env')) {
    compact = '.env';
  } else if (/^[\w.-]+\/[\w./-]+$/.test(compact)) {
    compact = compact.split('/').pop() || compact;
  }

  if (compact.length > 20) {
    compact = `${compact.slice(0, 19).trimEnd()}…`;
  }

  return `${sim.tool}("${compact}")`;
}

function pickLiveSamples(
  simulations: SimulationCase[],
  hooks: CompiledHookRule[]
): SimulationCase[] {
  if (simulations.length <= 3) return simulations;

  const firstTwo = simulations.slice(0, 2);
  const seenDecisions = new Set(
    firstTwo.map((s) => simulateCrossAgent(hooks, s)[0]?.decision || 'allow')
  );

  // Prefer a 3rd sample with a contrasting verdict (e.g. ALLOW or ASK) for immediate visual clarity
  const contrasting = simulations.slice(2).find((s) => {
    const dec = simulateCrossAgent(hooks, s)[0]?.decision || 'allow';
    return !seenDecisions.has(dec);
  });

  const allowSample = simulations.slice(2).find((s) => {
    const dec = simulateCrossAgent(hooks, s)[0]?.decision || 'allow';
    return dec === 'allow';
  });

  const third = allowSample || contrasting || simulations[2];
  return [...firstTwo, third];
}

export function HeroResultCard({
  compiled,
  showStudio,
  onToggleStudio,
  onDownloadHooksJson,
  onTrySim,
}: HeroResultCardProps) {
  const [testedSim, setTestedSim] = React.useState<SimulationCase | null>(null);
  const [runNonce, setRunNonce] = React.useState(0);

  // Reset inline verdict when a new policy compiles
  React.useEffect(() => {
    setTestedSim(null);
  }, [compiled.slug, compiled.prompt, compiled.latencyMs]);

  const activeHooks = React.useMemo(
    () => compiled.hooks.filter((h) => h.enabled),
    [compiled.hooks]
  );

  const liveSamples = React.useMemo(
    () => pickLiveSamples(compiled.simulations, compiled.hooks),
    [compiled.simulations, compiled.hooks]
  );

  const liveVerdict = React.useMemo(() => {
    if (!testedSim) return null;
    const traces = simulateCrossAgent(compiled.hooks, testedSim);
    const primary = traces[0];
    if (!primary) return null;
    const fastestMs = Math.min(...traces.map((t) => t.latencyMs));
    const matchedHookName = primary.matchedHooks[0]?.name || null;
    const hasRewrite = Boolean(
      primary.updatedInput && Object.keys(primary.updatedInput).length > 0
    );
    return {
      sim: testedSim,
      decision: primary.decision,
      fastestMs,
      matchedHookName,
      hasRewrite,
      agentCount: traces.length,
    };
  }, [compiled.hooks, testedSim]);

  const handleTryClick = (sim: SimulationCase) => {
    setTestedSim(sim);
    setRunNonce((n) => n + 1);
    onTrySim(sim);
  };

  return (
    <section className="mt-6 rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs">
      {/* Header: Plugin Name + Crisp 1-Line Summary */}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold tracking-tight text-zinc-950">
            {compiled.pluginName}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-zinc-500">
            {compiled.summary}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-zinc-100 px-2.5 py-0.5 font-mono text-[11px] font-medium text-zinc-600">
          {activeHooks.length} {activeHooks.length === 1 ? 'hook' : 'hooks'}
        </span>
      </div>

      {/* Clean Spacious List of Active Portable Hooks (1 Line Per Rule, Zero Regex Clutter) */}
      <div className="mt-5 divide-y divide-zinc-100 rounded-xl border border-zinc-100 bg-zinc-50/50">
        {activeHooks.length > 0 ? (
          activeHooks.map((rule) => (
            <div
              key={rule.id}
              className="flex items-center gap-3 px-4 py-3"
            >
              <span className="w-[88px] shrink-0 rounded-md border border-zinc-200/80 bg-white px-2 py-0.5 text-center font-mono text-[11px] text-zinc-600">
                {rule.event}
              </span>
              <Badge
                variant={decisionBadgeVariant(rule.decision)}
                className="w-[58px] shrink-0 justify-center font-mono text-[10px] font-semibold uppercase tracking-wide"
              >
                {rule.decision}
              </Badge>
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-zinc-900">
                {rule.name}
              </span>
            </div>
          ))
        ) : (
          <div className="px-4 py-4 text-center text-xs text-zinc-400">
            All hooks are currently paused in Studio.
          </div>
        )}
      </div>

      {/* CTA #2: Interactive Instant-Wow "Try it live" Bar */}
      {liveSamples.length > 0 && (
        <div className="mt-5 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3.5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs font-medium text-zinc-500">
              Try it live
            </span>
            {liveSamples.map((sim) => {
              const isSelected = testedSim?.id === sim.id;
              return (
                <button
                  key={sim.id}
                  type="button"
                  onClick={() => handleTryClick(sim)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-xs transition-all cursor-pointer',
                    isSelected
                      ? 'border-zinc-900 bg-zinc-900 text-white shadow-xs'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400 hover:text-zinc-950'
                  )}
                >
                  <Play className="h-2.5 w-2.5 shrink-0 fill-current" />
                  <span>{formatCommandChip(sim)}</span>
                </button>
              );
            })}
          </div>

          {liveVerdict && (
            <div
              key={`${liveVerdict.sim.id}-${runNonce}`}
              className={cn(
                'animate-verdict mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs',
                liveVerdict.decision === 'deny' &&
                  'border-rose-200 bg-rose-50/90 text-rose-900',
                liveVerdict.decision === 'ask' &&
                  'border-amber-200 bg-amber-50/90 text-amber-900',
                liveVerdict.decision === 'defer' &&
                  'border-blue-200 bg-blue-50/90 text-blue-900',
                liveVerdict.decision === 'allow' &&
                  'border-emerald-200 bg-emerald-50/90 text-emerald-900'
              )}
            >
              <div className="flex items-center gap-2">
                {liveVerdict.decision === 'deny' ? (
                  <ShieldBan className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                ) : liveVerdict.decision === 'ask' ? (
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                ) : liveVerdict.decision === 'defer' ? (
                  <Clock className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                )}

                <span className="font-mono text-[11px] font-semibold tracking-tight">
                  {liveVerdict.decision === 'deny'
                    ? `BLOCKED by ${liveVerdict.sim.event} in ${liveVerdict.fastestMs}ms`
                    : liveVerdict.decision === 'ask'
                      ? `APPROVAL REQUIRED by ${liveVerdict.sim.event} in ${liveVerdict.fastestMs}ms`
                      : liveVerdict.decision === 'defer'
                        ? `DEFERRED by ${liveVerdict.sim.event} in ${liveVerdict.fastestMs}ms`
                        : liveVerdict.hasRewrite
                          ? `ALLOWED · rewritten via updatedInput in ${liveVerdict.fastestMs}ms`
                          : liveVerdict.matchedHookName
                            ? `ALLOWED · ${liveVerdict.matchedHookName} in ${liveVerdict.fastestMs}ms`
                            : `ALLOWED · clean pass in ${liveVerdict.fastestMs}ms`}
                </span>
              </div>

              <span className="font-mono text-[11px] opacity-75">
                {liveVerdict.agentCount}/4 agents matched
              </span>
            </div>
          )}
        </div>
      )}

      {/* Footer Row: Download hooks.json + Progressive Disclosure Toggle */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-4">
        <Button
          variant="outline"
          size="sm"
          onClick={onDownloadHooksJson}
          className="rounded-lg"
        >
          <Download className="h-3.5 w-3.5" />
          Download <code className="font-mono text-[11px]">hooks.json</code>
        </Button>

        <button
          type="button"
          onClick={onToggleStudio}
          aria-expanded={showStudio}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-950 cursor-pointer"
        >
          <span>Dig deeper: Full Studio, Cross-Agent Sim &amp; 1.1 Bundle</span>
          <ChevronDown
            className={cn(
              'h-3.5 w-3.5 transition-transform duration-200',
              showStudio && 'rotate-180'
            )}
          />
        </button>
      </div>
    </section>
  );
}

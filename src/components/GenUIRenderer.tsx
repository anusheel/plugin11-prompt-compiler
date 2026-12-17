import * as React from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  FileJson,
  FileText,
  GitBranch,
  Layers,
  Play,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Zap,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  simulateCrossAgent,
  strictestDecision,
  validateHooksSchema,
} from '@/lib/fallbackCompiler';
import type {
  ApprovalPreviewBlock,
  BundleExplorerBlock,
  ClientCompatSimBlock,
  CompiledHookRule,
  DecisionMatrixBlock,
  GenUIBlock,
  HookDecision,
  HookPipelineBlock,
  SimulationCase,
  SummaryMetricsBlock,
} from '@/lib/types';
import { cn } from '@/lib/utils';

interface GenUIRendererProps {
  blocks: GenUIBlock[];
  hooks: CompiledHookRule[];
  files: Record<string, string>;
  pluginName: string;
  slug: string;
  selectedSimId: string;
  customSim: SimulationCase | null;
  onToggleHook: (hookId: string, enabled: boolean) => void;
  onSelectSim: (sim: SimulationCase) => void;
  onRunCustomSim: (sim: SimulationCase) => void;
  onExportBundle: () => void;
}

function decisionVariant(
  decision: HookDecision
): 'rose' | 'blue' | 'amber' | 'emerald' {
  if (decision === 'deny') return 'rose';
  if (decision === 'defer') return 'blue';
  if (decision === 'ask') return 'amber';
  return 'emerald';
}

function eventBadgeStyle(event: string): string {
  switch (event) {
    case 'PreToolUse':
      return 'border-amber-200/80 bg-amber-50/70 text-amber-800';
    case 'PostToolUse':
      return 'border-blue-200/80 bg-blue-50/70 text-blue-800';
    case 'SessionStart':
      return 'border-emerald-200/80 bg-emerald-50/70 text-emerald-800';
    default:
      return 'border-[#e4e4e7] bg-[#f4f4f5] text-[#3f3f46]';
  }
}

function BlockTag({ type }: { type: GenUIBlock['type'] }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-[#e4e4e7] bg-[#fafafa] px-1.5 py-0.5 font-mono text-[10px] text-[#71717a]">
      <Sparkles className="h-2.5 w-2.5 text-[#a1a1aa]" />
      genui/{type}
    </span>
  );
}

function SummaryMetricsView({
  block,
  hooks,
}: {
  block: SummaryMetricsBlock;
  hooks: CompiledHookRule[];
}) {
  const activeHooks = hooks.filter((h) => h.enabled);
  const strictest = strictestDecision(activeHooks.map((h) => h.decision));
  const failClosed = activeHooks.filter((h) => h.failMode === 'closed').length;

  const liveMetrics = block.metrics.map((metric, idx) => {
    if (idx === 0) {
      return {
        ...metric,
        value: `${activeHooks.length} / ${hooks.length}`,
      };
    }
    if (idx === 1) {
      return {
        ...metric,
        value: strictest.toUpperCase(),
        tone: decisionVariant(strictest),
      };
    }
    if (idx === 3) {
      return {
        ...metric,
        value: `${failClosed} guarded`,
      };
    }
    return metric;
  });

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#52525b]">
            {block.title}
          </h2>
          <p className="text-xs text-[#71717a]">{block.subtitle}</p>
        </div>
        <BlockTag type={block.type} />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {liveMetrics.map((m) => (
          <Card key={m.label} className="bg-white">
            <CardContent className="p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#71717a]">
                  {m.label}
                </span>
                <Badge
                  variant={m.tone === 'neutral' ? 'secondary' : m.tone}
                  className="font-mono text-[10px]"
                >
                  live
                </Badge>
              </div>
              <div className="mt-2 font-mono text-xl font-semibold tracking-tight text-[#09090b]">
                {m.value}
              </div>
              <p className="mt-1 text-[11px] leading-snug text-[#71717a]">
                {m.detail}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

function HookPipelineView({
  block,
  hooks,
  onToggleHook,
}: {
  block: HookPipelineBlock;
  hooks: CompiledHookRule[];
  onToggleHook: (hookId: string, enabled: boolean) => void;
}) {
  return (
    <Card className="h-full">
      <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#09090b]" />
            <CardTitle>{block.title}</CardTitle>
          </div>
          <CardDescription>{block.subtitle}</CardDescription>
        </div>
        <BlockTag type={block.type} />
      </CardHeader>
      <CardContent className="space-y-2.5">
        {hooks.map((rule) => (
          <div
            key={rule.id}
            className={cn(
              'rounded-lg border p-3 transition-all duration-150',
              rule.enabled
                ? 'border-[#e4e4e7] bg-[#fafafa]/60'
                : 'border-dashed border-[#e4e4e7] bg-[#fafafa]/30 opacity-60'
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={cn(
                      'inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium',
                      eventBadgeStyle(rule.event)
                    )}
                  >
                    {rule.event}
                  </span>
                  <Badge
                    variant={decisionVariant(rule.decision)}
                    className="font-mono text-[10px] uppercase"
                  >
                    {rule.decision}
                  </Badge>
                  <span className="truncate text-xs font-semibold text-[#09090b]">
                    {rule.name}
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-[#52525b]">
                  {rule.description}
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-0.5 font-mono text-[11px] text-[#71717a]">
                  <span className="rounded bg-white px-1.5 py-0.5 ring-1 ring-[#e4e4e7]">
                    matcher: <strong className="text-[#09090b]">{rule.matcher}</strong>
                  </span>
                  <span className="truncate rounded bg-white px-1.5 py-0.5 ring-1 ring-[#e4e4e7]">
                    {rule.command}
                  </span>
                  {rule.updatedInput && (
                    <span className="rounded bg-blue-50 px-1.5 py-0.5 text-blue-700 ring-1 ring-blue-200">
                      updatedInput ({Object.keys(rule.updatedInput).length})
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-col items-end gap-1.5">
                <Switch
                  checked={rule.enabled}
                  onCheckedChange={(checked) => onToggleHook(rule.id, checked)}
                  aria-label={`Toggle ${rule.name}`}
                />
                <span className="font-mono text-[10px] text-[#71717a]">
                  {rule.failMode === 'closed' ? 'fail-closed' : 'fail-open'}
                </span>
              </div>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function ApprovalPreviewView({
  block,
  hooks,
  activeSim,
}: {
  block: ApprovalPreviewBlock;
  hooks: CompiledHookRule[];
  activeSim: SimulationCase;
}) {
  const [previewState, setPreviewState] = React.useState<
    'pending' | 'approved' | 'blocked'
  >('pending');

  const traces = React.useMemo(
    () => simulateCrossAgent(hooks, activeSim),
    [hooks, activeSim]
  );
  const primaryTrace = traces[0];
  const liveDecision = primaryTrace?.decision || block.decision;
  const liveUpdatedInput = primaryTrace?.updatedInput || block.updatedInput;

  React.useEffect(() => {
    setPreviewState('pending');
  }, [activeSim.id, activeSim.input, liveDecision]);

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="flex-row items-start justify-between gap-2 space-y-0">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[#09090b]" />
            <CardTitle>{block.title}</CardTitle>
          </div>
          <CardDescription>{block.subtitle}</CardDescription>
        </div>
        <BlockTag type={block.type} />
      </CardHeader>
      <CardContent className="flex flex-1 flex-col justify-between gap-4">
        <div className="space-y-3 rounded-xl border border-[#e4e4e7] bg-[#fafafa] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {liveDecision === 'deny' ? (
                <Shield className="h-4 w-4 text-rose-600" />
              ) : liveDecision === 'allow' ? (
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
              ) : (
                <ShieldAlert className="h-4 w-4 text-amber-600" />
              )}
              <span className="text-xs font-semibold text-[#09090b]">
                {activeSim.event} Intercept
              </span>
            </div>
            <Badge
              variant={decisionVariant(liveDecision)}
              className="font-mono text-[10px] uppercase"
            >
              decision: {liveDecision}
            </Badge>
          </div>

          <div className="rounded-lg border border-[#e4e4e7] bg-white p-3 font-mono text-xs">
            <div className="text-[10px] uppercase tracking-wider text-[#71717a]">
              Intercepted Tool Call
            </div>
            <div className="mt-1 break-all text-[#09090b]">
              <span className="font-semibold text-blue-700">{activeSim.tool}</span>
              <span className="text-[#a1a1aa]">(</span>
              <span>{activeSim.input}</span>
              <span className="text-[#a1a1aa]">)</span>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-[#52525b]">
            {primaryTrace?.note || block.reason}
          </p>

          {liveUpdatedInput && Object.keys(liveUpdatedInput).length > 0 && (
            <div className="rounded-lg border border-blue-200/80 bg-blue-50/50 p-2.5">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-blue-800">
                Hook updatedInput Transform
              </div>
              <pre className="mt-1 overflow-x-auto font-mono text-[11px] text-blue-950">
                {JSON.stringify(liveUpdatedInput, null, 2)}
              </pre>
            </div>
          )}

          <div className="flex items-center justify-between pt-1">
            <span className="font-mono text-[10px] text-[#71717a]">
              {block.auditTag}
            </span>
            {liveDecision === 'ask' || liveDecision === 'defer' ? (
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setPreviewState('blocked')}
                  className="h-7 px-2.5 text-[11px]"
                >
                  Deny
                </Button>
                <Button
                  size="sm"
                  onClick={() => setPreviewState('approved')}
                  className="h-7 px-2.5 text-[11px]"
                >
                  Approve Once
                </Button>
              </div>
            ) : (
              <Badge variant={decisionVariant(liveDecision)} className="text-[10px]">
                {liveDecision === 'deny' ? 'Blocked automatically' : 'Passed cleanly'}
              </Badge>
            )}
          </div>

          {previewState !== 'pending' && (
            <div
              className={cn(
                'flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium',
                previewState === 'approved'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              )}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {previewState === 'approved'
                ? 'Simulated one-time sign-off recorded to audit trail.'
                : 'Simulated operator override: tool call aborted.'}
            </div>
          )}
        </div>

        <div className="rounded-lg border border-[#e4e4e7] bg-white px-3 py-2 text-[11px] text-[#71717a]">
          Click any tool call in the <strong className="text-[#09090b]">Cross-Agent Simulator</strong> below or toggle a hook to watch this live decision card update immediately.
        </div>
      </CardContent>
    </Card>
  );
}

function ClientCompatSimView({
  block,
  hooks,
  selectedSimId,
  customSim,
  onSelectSim,
  onRunCustomSim,
}: {
  block: ClientCompatSimBlock;
  hooks: CompiledHookRule[];
  selectedSimId: string;
  customSim: SimulationCase | null;
  onSelectSim: (sim: SimulationCase) => void;
  onRunCustomSim: (sim: SimulationCase) => void;
}) {
  const [customTool, setCustomTool] = React.useState('Bash');
  const [customInput, setCustomInput] = React.useState('rm -rf /prod');
  const [customEvent, setCustomEvent] = React.useState<
    'PreToolUse' | 'PostToolUse' | 'SessionStart'
  >('PreToolUse');

  const activeSim =
    (customSim && selectedSimId === customSim.id
      ? customSim
      : block.cases.find((c) => c.id === selectedSimId)) || block.cases[0];

  const traces = React.useMemo(
    () => simulateCrossAgent(hooks, activeSim),
    [hooks, activeSim]
  );

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customInput.trim()) return;
    onRunCustomSim({
      id: 'sim-custom',
      label: `${customTool}: ${customInput.trim().slice(0, 28)}`,
      tool: customTool,
      input: customInput.trim(),
      event: customEvent,
      expectedSummary: 'Custom live hook evaluation.',
    });
  };

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-3 space-y-0">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-[#09090b]" />
            <CardTitle>{block.title}</CardTitle>
          </div>
          <CardDescription>{block.subtitle}</CardDescription>
        </div>
        <BlockTag type={block.type} />
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Preset Tool Call Pills + Custom Inline Tester */}
        <div className="flex flex-col gap-3 rounded-xl border border-[#e4e4e7] bg-[#fafafa] p-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-medium text-[#71717a]">
              Simulate call:
            </span>
            {block.cases.map((sim) => {
              const isSelected = activeSim.id === sim.id;
              return (
                <button
                  key={sim.id}
                  type="button"
                  onClick={() => onSelectSim(sim)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] transition-all cursor-pointer',
                    isSelected
                      ? 'border-[#09090b] bg-[#09090b] text-white shadow-xs'
                      : 'border-[#e4e4e7] bg-white text-[#3f3f46] hover:border-[#a1a1aa] hover:text-[#09090b]'
                  )}
                >
                  <Play className="h-2.5 w-2.5" />
                  <span>{sim.label}</span>
                </button>
              );
            })}
          </div>

          <form
            onSubmit={handleCustomSubmit}
            className="flex flex-wrap items-center gap-2 border-t border-[#e4e4e7]/80 pt-2.5"
          >
            <select
              value={customEvent}
              onChange={(e) =>
                setCustomEvent(
                  e.target.value as 'PreToolUse' | 'PostToolUse' | 'SessionStart'
                )
              }
              aria-label="Lifecycle event"
              className="h-8 rounded-lg border border-[#e4e4e7] bg-white px-2 font-mono text-xs text-[#09090b] focus:border-[#09090b] focus:outline-none"
            >
              <option value="PreToolUse">PreToolUse</option>
              <option value="PostToolUse">PostToolUse</option>
              <option value="SessionStart">SessionStart</option>
            </select>
            <select
              value={customTool}
              onChange={(e) => setCustomTool(e.target.value)}
              aria-label="Tool name"
              className="h-8 rounded-lg border border-[#e4e4e7] bg-white px-2 font-mono text-xs text-[#09090b] focus:border-[#09090b] focus:outline-none"
            >
              <option value="Bash">Bash</option>
              <option value="Read">Read</option>
              <option value="Write">Write</option>
              <option value="Edit">Edit</option>
              <option value="mcp__cloud">mcp__cloud</option>
            </select>
            <input
              type="text"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder="e.g. rm -rf /prod or .env or billing.ts"
              className="h-8 min-w-[200px] flex-1 rounded-lg border border-[#e4e4e7] bg-white px-2.5 font-mono text-xs text-[#09090b] placeholder:text-[#a1a1aa] focus:border-[#09090b] focus:outline-none"
            />
            <Button type="submit" size="sm" variant="secondary">
              <Terminal className="h-3 w-3" />
              Test Across 4 Agents
            </Button>
          </form>
        </div>

        {/* 4 Cross-Agent Runtime Trace Cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {traces.map((trace) => (
            <div
              key={trace.clientId}
              className="flex flex-col justify-between rounded-xl border border-[#e4e4e7] bg-white p-3.5 transition-colors hover:border-[#d4d4d8]"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-[#09090b]">
                      {trace.clientName}
                    </div>
                    <div className="text-[10px] text-[#71717a]">
                      {trace.adapter}
                    </div>
                  </div>
                  <Badge
                    variant={decisionVariant(trace.decision)}
                    className="font-mono text-[10px] uppercase"
                  >
                    {trace.decision}
                  </Badge>
                </div>

                <p className="text-[11px] leading-relaxed text-[#52525b]">
                  {trace.note}
                </p>

                {trace.matchedHooks.length > 0 ? (
                  <div className="flex flex-wrap gap-1">
                    {trace.matchedHooks.map((mh) => (
                      <span
                        key={mh.id}
                        className="rounded bg-[#f4f4f5] px-1.5 py-0.5 font-mono text-[10px] text-[#3f3f46]"
                      >
                        {mh.id}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="inline-block rounded bg-[#fafafa] px-1.5 py-0.5 font-mono text-[10px] text-[#71717a] ring-1 ring-[#e4e4e7]">
                    no-op pass-through
                  </span>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-[#f4f4f5] pt-2 font-mono text-[10px] text-[#71717a]">
                <span>{activeSim.event}</span>
                <span className="font-medium text-[#09090b]">
                  {trace.latencyMs} ms
                </span>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function DecisionMatrixView({
  block,
  hooks,
}: {
  block: DecisionMatrixBlock;
  hooks: CompiledHookRule[];
}) {
  return (
    <Card className="h-full">
      <CardHeader className="flex-row items-start justify-between gap-2 space-y-0">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-[#09090b]" />
            <CardTitle>{block.title}</CardTitle>
          </div>
          <CardDescription>{block.subtitle}</CardDescription>
        </div>
        <BlockTag type={block.type} />
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[#e4e4e7] bg-[#fafafa] px-3 py-2">
          <span className="text-[11px] font-medium text-[#71717a]">
            Precedence:
          </span>
          {block.precedence.map((dec, idx) => (
            <React.Fragment key={dec}>
              <Badge
                variant={decisionVariant(dec)}
                className="font-mono text-[10px] uppercase"
              >
                {dec}
              </Badge>
              {idx < block.precedence.length - 1 && (
                <span className="font-mono text-[10px] text-[#a1a1aa]">&gt;</span>
              )}
            </React.Fragment>
          ))}
        </div>

        <div className="overflow-x-auto rounded-lg border border-[#e4e4e7]">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#e4e4e7] bg-[#fafafa] text-[10px] uppercase tracking-wider text-[#71717a]">
                <th className="px-3 py-2 font-medium">Matcher</th>
                <th className="px-3 py-2 font-medium">Event</th>
                <th className="px-3 py-2 font-medium">Gate</th>
                <th className="px-3 py-2 font-medium">Error Mode</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f4f4f5] bg-white">
              {hooks.map((h) => (
                <tr
                  key={h.id}
                  className={cn(!h.enabled && 'opacity-45 line-through')}
                >
                  <td className="px-3 py-2 font-mono text-[11px] font-medium text-[#09090b]">
                    {h.matcher}
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px] text-[#52525b]">
                    {h.event}
                  </td>
                  <td className="px-3 py-2">
                    <Badge
                      variant={decisionVariant(h.decision)}
                      className="font-mono text-[10px] uppercase"
                    >
                      {h.decision}
                    </Badge>
                  </td>
                  <td className="px-3 py-2 font-mono text-[10px] text-[#71717a]">
                    {h.failMode}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

function BundleExplorerView({
  block,
  files,
  slug,
  onExportBundle,
}: {
  block: BundleExplorerBlock;
  files: Record<string, string>;
  slug: string;
  onExportBundle: () => void;
}) {
  const filePaths = React.useMemo(() => Object.keys(files), [files]);
  const [activeFile, setActiveFile] = React.useState<string>('hooks/hooks.json');
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    if (!files[activeFile] && filePaths.length > 0) {
      setActiveFile(filePaths.includes('hooks/hooks.json') ? 'hooks/hooks.json' : filePaths[0]);
    }
  }, [activeFile, filePaths, files]);

  const hooksValidation = React.useMemo(
    () => validateHooksSchema(files['hooks/hooks.json'] || '{}'),
    [files]
  );

  const currentContent = files[activeFile] || '';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(currentContent);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard denial
    }
  };

  const handleDownloadFile = () => {
    const filename = activeFile.split('/').pop() || `${slug}.json`;
    const blob = new Blob([currentContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Card className="h-full">
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-2 space-y-0">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <FileCode2 className="h-4 w-4 text-[#09090b]" />
            <CardTitle>{block.title}</CardTitle>
            <Badge
              variant={hooksValidation.valid ? 'emerald' : 'rose'}
              className="font-mono text-[10px]"
            >
              {hooksValidation.valid ? '1.1 schema valid' : 'schema error'}
            </Badge>
          </div>
          <CardDescription>{block.subtitle}</CardDescription>
        </div>
        <BlockTag type={block.type} />
      </CardHeader>
      <CardContent className="space-y-3">
        <Tabs value={activeFile} onValueChange={setActiveFile}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <TabsList>
              {filePaths.map((filePath) => {
                const isMd = filePath.endsWith('.md');
                return (
                  <TabsTrigger key={filePath} value={filePath} className="font-mono text-[11px]">
                    {isMd ? (
                      <FileText className="h-3 w-3" />
                    ) : (
                      <FileJson className="h-3 w-3" />
                    )}
                    {filePath}
                  </TabsTrigger>
                );
              })}
            </TabsList>

            <div className="flex items-center gap-1.5">
              <Button size="sm" variant="outline" onClick={handleCopy}>
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy
                  </>
                )}
              </Button>
              <Button size="sm" variant="outline" onClick={handleDownloadFile}>
                <Download className="h-3 w-3" />
                File
              </Button>
              <Button size="sm" variant="secondary" onClick={onExportBundle}>
                Full Bundle
              </Button>
            </div>
          </div>

          {filePaths.map((filePath) => (
            <TabsContent key={filePath} value={filePath}>
              <div className="overflow-hidden rounded-xl border border-[#e4e4e7] bg-[#fafafa]">
                <div className="flex items-center justify-between border-b border-[#e4e4e7] bg-white px-3 py-1.5 font-mono text-[11px] text-[#71717a]">
                  <span>{slug}/{filePath}</span>
                  <span>{(files[filePath] || '').split('\n').length} lines</span>
                </div>
                <pre className="max-h-[360px] overflow-auto p-3.5 font-mono text-[11.5px] leading-relaxed text-[#18181b]">
                  <code>{files[filePath]}</code>
                </pre>
              </div>
            </TabsContent>
          ))}
        </Tabs>
      </CardContent>
    </Card>
  );
}

export function GenUIRenderer({
  blocks,
  hooks,
  files,
  slug,
  selectedSimId,
  customSim,
  onToggleHook,
  onSelectSim,
  onRunCustomSim,
  onExportBundle,
}: GenUIRendererProps) {
  const summaryBlock = blocks.find(
    (b): b is SummaryMetricsBlock => b.type === 'summary_metrics'
  );
  const pipelineBlock = blocks.find(
    (b): b is HookPipelineBlock => b.type === 'hook_pipeline'
  );
  const approvalBlock = blocks.find(
    (b): b is ApprovalPreviewBlock => b.type === 'approval_preview'
  );
  const compatBlock = blocks.find(
    (b): b is ClientCompatSimBlock => b.type === 'client_compat_sim'
  );
  const matrixBlock = blocks.find(
    (b): b is DecisionMatrixBlock => b.type === 'decision_matrix'
  );
  const bundleBlock = blocks.find(
    (b): b is BundleExplorerBlock => b.type === 'bundle_explorer'
  );

  const activeSim =
    (customSim && selectedSimId === customSim.id
      ? customSim
      : compatBlock?.cases.find((c) => c.id === selectedSimId)) ||
    compatBlock?.cases[0] || {
      id: 'fallback-sim',
      label: 'Bash: rm -rf /prod',
      tool: 'Bash',
      input: 'rm -rf /prod',
      event: 'PreToolUse' as const,
      expectedSummary: 'Simulated policy evaluation.',
    };

  return (
    <div className="space-y-5">
      {summaryBlock && <SummaryMetricsView block={summaryBlock} hooks={hooks} />}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {pipelineBlock && (
          <div className="lg:col-span-7">
            <HookPipelineView
              block={pipelineBlock}
              hooks={hooks}
              onToggleHook={onToggleHook}
            />
          </div>
        )}
        {approvalBlock && (
          <div className="lg:col-span-5">
            <ApprovalPreviewView
              block={approvalBlock}
              hooks={hooks}
              activeSim={activeSim}
            />
          </div>
        )}
      </div>

      {compatBlock && (
        <ClientCompatSimView
          block={compatBlock}
          hooks={hooks}
          selectedSimId={selectedSimId}
          customSim={customSim}
          onSelectSim={onSelectSim}
          onRunCustomSim={onRunCustomSim}
        />
      )}

      <Separator />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {matrixBlock && (
          <div className="lg:col-span-5">
            <DecisionMatrixView block={matrixBlock} hooks={hooks} />
          </div>
        )}
        {bundleBlock && (
          <div className="lg:col-span-7">
            <BundleExplorerView
              block={bundleBlock}
              files={files}
              slug={slug}
              onExportBundle={onExportBundle}
            />
          </div>
        )}
      </div>
    </div>
  );
}

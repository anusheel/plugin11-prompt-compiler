import * as React from 'react';
import { CheckCircle2, Download } from 'lucide-react';
import { GenUIRenderer } from '@/components/GenUIRenderer';
import { HeroResultCard } from '@/components/HeroResultCard';
import { PromptComposer } from '@/components/PromptComposer';
import { TopBar } from '@/components/TopBar';
import { UISDKPanel } from '@/components/UISDKPanel';
import { Button } from '@/components/ui/button';
import {
  compileDeterministic,
  rebuildHooksJson,
  simulateCrossAgent,
} from '@/lib/fallbackCompiler';
import { POLICY_PRESETS, type PolicyPreset } from '@/lib/presets';
import type { CompileResponse, SimulationCase } from '@/lib/types';
import { uiSdk } from '@/lib/ui-sdk';

export function App() {
  const initialPreset = POLICY_PRESETS[0];
  const [prompt, setPrompt] = React.useState<string>(initialPreset.prompt);
  const [activePresetId, setActivePresetId] = React.useState<string | null>(
    initialPreset.id
  );
  const [compiled, setCompiled] = React.useState<CompileResponse>(() =>
    compileDeterministic(initialPreset.prompt)
  );
  const [isCompiling, setIsCompiling] = React.useState<boolean>(false);
  const [showStudio, setShowStudio] = React.useState<boolean>(false);
  const [selectedSimId, setSelectedSimId] = React.useState<string>(
    () => compileDeterministic(initialPreset.prompt).simulations[0]?.id || 'sim-1'
  );
  const [customSim, setCustomSim] = React.useState<SimulationCase | null>(null);
  const [toast, setToast] = React.useState<string | null>(null);
  const studioRef = React.useRef<HTMLElement>(null);

  const showToast = React.useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((current) => (current === message ? null : current));
    }, 2400);
  }, []);

  const compilePolicy = React.useCallback(async (inputPrompt: string) => {
    const trimmed = inputPrompt.trim();
    if (!trimmed) return null;

    setIsCompiling(true);
    const startedAt = performance.now();

    try {
      const response = await fetch('/api/compile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: trimmed }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = (await response.json()) as CompileResponse;
      setCompiled(data);
      setCustomSim(null);
      if (data.simulations?.[0]?.id) {
        setSelectedSimId(data.simulations[0].id);
      }
      uiSdk.recordEvent(
        'compile_policy',
        { prompt: trimmed.slice(0, 64) },
        `${data.engine} (${data.latencyMs} ms)`
      );
      return data;
    } catch {
      const fallback = compileDeterministic(trimmed);
      const elapsed = Math.max(2, Math.round(performance.now() - startedAt));
      const next: CompileResponse = {
        ...fallback,
        engine: 'deterministic-fallback',
        latencyMs: elapsed,
      };
      setCompiled(next);
      setCustomSim(null);
      if (next.simulations[0]?.id) {
        setSelectedSimId(next.simulations[0].id);
      }
      uiSdk.recordEvent(
        'compile_policy',
        { prompt: trimmed.slice(0, 64) },
        `Edge fallback (${elapsed} ms)`
      );
      return next;
    } finally {
      setIsCompiling(false);
    }
  }, []);

  // Warm-compile the initial preset against /api/compile on mount so live GPU telemetry activates immediately
  React.useEffect(() => {
    void compilePolicy(initialPreset.prompt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleToggleHook = React.useCallback((hookId: string, enabled: boolean) => {
    setCompiled((prev) => {
      const nextHooks = prev.hooks.map((h) =>
        h.id === hookId ? { ...h, enabled } : h
      );
      return {
        ...prev,
        hooks: nextHooks,
        files: {
          ...prev.files,
          'hooks/hooks.json': rebuildHooksJson(nextHooks, prev.slug),
        },
      };
    });
    uiSdk.recordEvent(
      'toggle_hook',
      { hookId, enabled },
      `Hook ${hookId} -> ${enabled ? 'on' : 'off'}`
    );
  }, []);

  const handleSelectSim = React.useCallback((sim: SimulationCase) => {
    setSelectedSimId(sim.id);
    uiSdk.recordEvent(
      'run_cross_agent_sim',
      { tool: sim.tool, event: sim.event },
      `Simulated ${sim.label}`
    );
  }, []);

  const handleRunCustomSim = React.useCallback((sim: SimulationCase) => {
    setCustomSim(sim);
    setSelectedSimId(sim.id);
    uiSdk.recordEvent(
      'run_cross_agent_sim',
      { tool: sim.tool, input: sim.input, event: sim.event },
      `Custom sim: ${sim.tool}`
    );
  }, []);

  const handleDownloadHooksJson = React.useCallback(() => {
    const content = compiled.files['hooks/hooks.json'] || '{}';
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'hooks.json';
    a.click();
    URL.revokeObjectURL(url);

    uiSdk.recordEvent(
      'export_plugin_bundle',
      { slug: compiled.slug, file: 'hooks/hooks.json' },
      'Downloaded hooks.json'
    );
    showToast('Downloaded hooks.json');
  }, [compiled, showToast]);

  const handleExportBundle = React.useCallback(() => {
    const bundlePayload = {
      specVersion: '1.1',
      pluginName: compiled.pluginName,
      slug: compiled.slug,
      generatedBy: 'Prompt-to-Plugin 1.1 Studio',
      engine: compiled.engine,
      files: compiled.files,
    };
    const blob = new Blob([JSON.stringify(bundlePayload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${compiled.slug}-plugin-1.1.json`;
    a.click();
    URL.revokeObjectURL(url);

    uiSdk.recordEvent(
      'export_plugin_bundle',
      { slug: compiled.slug, fileCount: Object.keys(compiled.files).length },
      `Exported ${compiled.slug}-plugin-1.1.json`
    );
    showToast(
      `Exported ${compiled.slug}-plugin-1.1.json (${Object.keys(compiled.files).length} files)`
    );
  }, [compiled, showToast]);

  const handleSelectPreset = React.useCallback(
    (preset: PolicyPreset) => {
      setActivePresetId(preset.id);
      setPrompt(preset.prompt);
      void compilePolicy(preset.prompt);
    },
    [compilePolicy]
  );

  const handleToggleStudio = React.useCallback(() => {
    setShowStudio((prev) => {
      const next = !prev;
      if (next) {
        window.requestAnimationFrame(() => {
          studioRef.current?.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
          });
        });
      }
      return next;
    });
  }, []);

  // Keep latest state ref for UI SDK programmatic tool execution
  const stateRef = React.useRef({
    prompt,
    compiled,
    compilePolicy,
    handleToggleHook,
    handleRunCustomSim,
    handleExportBundle,
  });
  stateRef.current = {
    prompt,
    compiled,
    compilePolicy,
    handleToggleHook,
    handleRunCustomSim,
    handleExportBundle,
  };

  // Register the 4 UI SDK / navigator.modelContext tools once
  React.useEffect(() => {
    const cleanups = [
      uiSdk.registerTool({
        name: 'compile_policy',
        description:
          'Compile a plain-English guardrail or workflow prompt into an Agent Plugins 1.1 bundle and Generative UI tree.',
        inputSchema: {
          type: 'object',
          properties: {
            prompt: {
              type: 'string',
              description: 'Plain-English policy description to compile.',
            },
          },
        },
        execute: async (args) => {
          const targetPrompt =
            typeof args.prompt === 'string' && args.prompt.trim()
              ? args.prompt.trim()
              : stateRef.current.prompt;
          setPrompt(targetPrompt);
          setActivePresetId(null);
          const result = await stateRef.current.compilePolicy(targetPrompt);
          return result
            ? `Compiled ${result.pluginName} (${result.hooks.length} hooks via ${result.engine})`
            : 'No prompt supplied';
        },
      }),
      uiSdk.registerTool({
        name: 'toggle_hook',
        description:
          'Enable or disable a compiled Agent Plugins 1.1 hook by id and live-rebuild hooks/hooks.json.',
        inputSchema: {
          type: 'object',
          properties: {
            hookId: {
              type: 'string',
              description: 'Identifier of the hook rule to toggle.',
            },
            enabled: {
              type: 'boolean',
              description: 'Target enabled state for the hook.',
            },
          },
        },
        execute: (args) => {
          const currentHooks = stateRef.current.compiled.hooks;
          const target =
            typeof args.hookId === 'string'
              ? currentHooks.find((h) => h.id === args.hookId)
              : currentHooks[0];
          if (!target) return 'No hook available to toggle.';
          const nextEnabled =
            typeof args.enabled === 'boolean' ? args.enabled : !target.enabled;
          stateRef.current.handleToggleHook(target.id, nextEnabled);
          return `Hook ${target.id} set to ${nextEnabled ? 'enabled' : 'disabled'}`;
        },
      }),
      uiSdk.registerTool({
        name: 'run_cross_agent_sim',
        description:
          'Simulate a tool call against active 1.1 hooks across Claude Code, Codex CLI, Antigravity, and Cursor.',
        inputSchema: {
          type: 'object',
          properties: {
            event: {
              type: 'string',
              description: 'Hook lifecycle event.',
              enum: ['PreToolUse', 'PostToolUse', 'SessionStart'],
            },
            tool: {
              type: 'string',
              description: 'Tool name e.g. Bash, Read, Write, Edit.',
            },
            input: {
              type: 'string',
              description: 'Tool arguments or command string.',
            },
          },
        },
        execute: (args) => {
          const sim: SimulationCase = {
            id: 'sim-custom',
            label: `${String(args.tool || 'Bash')}: ${String(args.input || 'rm -rf /prod').slice(0, 24)}`,
            tool: typeof args.tool === 'string' && args.tool ? args.tool : 'Bash',
            input:
              typeof args.input === 'string' && args.input
                ? args.input
                : 'rm -rf /prod',
            event:
              args.event === 'PostToolUse' || args.event === 'SessionStart'
                ? args.event
                : 'PreToolUse',
            expectedSummary: 'Evaluated via UI SDK run_cross_agent_sim.',
          };
          stateRef.current.handleRunCustomSim(sim);
          const traces = simulateCrossAgent(stateRef.current.compiled.hooks, sim);
          return `Simulated across ${traces.length} agents -> ${traces[0]?.decision || 'allow'}`;
        },
      }),
      uiSdk.registerTool({
        name: 'export_plugin_bundle',
        description:
          'Download the complete Agent Plugins 1.1 portable bundle JSON (plugin.json, hooks/hooks.json, SKILL.md, mcp.json).',
        inputSchema: {
          type: 'object',
          properties: {
            format: {
              type: 'string',
              description: 'Export format.',
              enum: ['json'],
            },
          },
        },
        execute: () => {
          stateRef.current.handleExportBundle();
          return `Exported ${stateRef.current.compiled.slug}-plugin-1.1.json`;
        },
      }),
    ];

    return () => {
      for (const cleanup of cleanups) {
        cleanup();
      }
    };
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-[#fafafa] text-zinc-950">
      <TopBar
        engine={compiled.engine}
        latencyMs={compiled.latencyMs}
        isCompiling={isCompiling}
      />

      <main className="flex-1">
        {/* Layer 1 — Centered Serene Hero Experience */}
        <div className="mx-auto max-w-3xl px-4 pt-12 pb-14 sm:px-6 sm:pt-16">
          <PromptComposer
            prompt={prompt}
            activePresetId={activePresetId}
            isCompiling={isCompiling}
            onPromptChange={(val) => {
              setPrompt(val);
              setActivePresetId(null);
            }}
            onSelectPreset={handleSelectPreset}
            onCompile={() => {
              void compilePolicy(prompt);
            }}
          />

          <HeroResultCard
            compiled={compiled}
            showStudio={showStudio}
            onToggleStudio={handleToggleStudio}
            onDownloadHooksJson={handleDownloadHooksJson}
            onTrySim={handleSelectSim}
          />
        </div>

        {/* Layer 2 — Progressive Disclosure Studio (Collapsed by Default) */}
        {showStudio && (
          <section
            ref={studioRef}
            className="animate-verdict border-t border-zinc-200/80 bg-[#f6f6f7]/60"
          >
            <div className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold tracking-tight text-zinc-950">
                    Full Studio · Agent Plugins 1.1
                  </h3>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    Toggle individual hooks, simulate custom tool calls across 4 runtimes, and inspect all generated 1.1 files.
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExportBundle}
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Full Bundle (.json)
                </Button>
              </div>

              <GenUIRenderer
                blocks={compiled.genuiBlocks}
                hooks={compiled.hooks}
                files={compiled.files}
                pluginName={compiled.pluginName}
                slug={compiled.slug}
                selectedSimId={selectedSimId}
                customSim={customSim}
                onToggleHook={handleToggleHook}
                onSelectSim={handleSelectSim}
                onRunCustomSim={handleRunCustomSim}
                onExportBundle={handleExportBundle}
              />

              <UISDKPanel />
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-zinc-200/70 bg-[#fafafa]">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-5 text-xs text-zinc-400 sm:px-6">
          <span>Prompt-to-Plugin 1.1 · Portable Hooks Spec</span>
          <div className="flex items-center gap-4">
            <a
              href="https://x.com/vercel/status/2133313310997033451"
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-zinc-700"
            >
              @vercel 1.1
            </a>
            <a
              href="https://vercel.com/changelog/agent-plugins-1-1-brings-portable-hooks-to-agents"
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-zinc-700"
            >
              Changelog
            </a>
          </div>
        </div>
      </footer>

      {toast && (
        <div className="fixed right-5 bottom-5 z-50 flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-xs font-medium text-white shadow-lg">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

export default App;

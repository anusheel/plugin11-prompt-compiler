import * as React from 'react';
import { ChevronDown, Cpu, Play, Wrench } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { uiSdk, type UISDKInvocationLog } from '@/lib/ui-sdk';
import { cn } from '@/lib/utils';

export function UISDKPanel() {
  const [open, setOpen] = React.useState(false);
  const [tools, setTools] = React.useState(() => uiSdk.listTools());
  const [logs, setLogs] = React.useState<UISDKInvocationLog[]>(() => uiSdk.getLogs());

  React.useEffect(() => {
    const sync = () => {
      setTools(uiSdk.listTools());
      setLogs(uiSdk.getLogs());
    };
    sync();
    return uiSdk.subscribe(sync);
  }, []);

  return (
    <Card className="bg-white">
      <CardContent className="p-4">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          className="flex w-full items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-700">
              <Wrench className="h-3.5 w-3.5" />
            </div>
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-950">
                <span>UI SDK Tools ({tools.length})</span>
                <Badge
                  variant={uiSdk.isNativeModelContextAvailable() ? 'emerald' : 'secondary'}
                  className="font-mono text-[10px]"
                >
                  {uiSdk.isNativeModelContextAvailable() ? 'Native' : 'navigator.modelContext Shim'}
                </Badge>
              </div>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                Programmatic controls registered for browser agents and tool inspection.
              </p>
            </div>
          </div>
          <ChevronDown
            className={cn(
              'h-4 w-4 text-zinc-400 transition-transform duration-200',
              open && 'rotate-180'
            )}
          />
        </button>

        {open && (
          <div className="mt-4 space-y-3 border-t border-zinc-100 pt-4">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-500">
              <Cpu className="h-3.5 w-3.5" />
              <span>Registered Tools</span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {tools.map((tool) => (
                <div
                  key={tool.name}
                  className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <code className="text-xs font-semibold text-zinc-950">
                      {tool.name}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        void uiSdk.invokeTool(tool.name, {});
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-900 hover:text-zinc-950 cursor-pointer"
                    >
                      <Play className="h-2.5 w-2.5" />
                      Trigger
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">
                    {tool.description}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {Object.keys(tool.inputSchema.properties).map((prop) => (
                      <span
                        key={prop}
                        className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 ring-1 ring-zinc-200"
                      >
                        {prop}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {logs.length > 0 && (
              <>
                <Separator />
                <div>
                  <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    Recent UI SDK Calls
                  </div>
                  <div className="max-h-32 space-y-1 overflow-y-auto">
                    {logs.slice(0, 6).map((log) => (
                      <div
                        key={log.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-zinc-50 px-2.5 py-1.5 text-[11px]"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="font-mono font-medium text-zinc-900">
                            {log.toolName}
                          </span>
                          <span className="truncate text-zinc-500">
                            {log.summary}
                          </span>
                        </div>
                        <span className="shrink-0 font-mono text-[10px] text-zinc-400">
                          {log.timestamp}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

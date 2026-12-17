export interface UISDKToolSchema {
  type: 'object';
  properties: Record<
    string,
    {
      type: string;
      description: string;
      enum?: string[];
    }
  >;
  required?: string[];
}

export interface UISDKToolDefinition {
  name: string;
  description: string;
  inputSchema: UISDKToolSchema;
  execute: (args: Record<string, unknown>) => Promise<unknown> | unknown;
}

export interface UISDKInvocationLog {
  id: string;
  toolName: string;
  timestamp: string;
  args: Record<string, unknown>;
  status: 'ok' | 'error';
  summary: string;
}

interface ModelContextLike {
  registerTool?: (tool: {
    name: string;
    description: string;
    inputSchema: UISDKToolSchema;
    execute: (args: Record<string, unknown>) => Promise<unknown> | unknown;
  }) => void;
  unregisterTool?: (name: string) => void;
}

declare global {
  interface Navigator {
    modelContext?: ModelContextLike;
  }
  interface Window {
    __UI_SDK__?: {
      listTools: () => Array<Omit<UISDKToolDefinition, 'execute'>>;
      invokeTool: (name: string, args?: Record<string, unknown>) => Promise<unknown>;
    };
  }
}

type Listener = () => void;

class UISDKRegistry {
  private tools = new Map<string, UISDKToolDefinition>();
  private logs: UISDKInvocationLog[] = [];
  private listeners = new Set<Listener>();
  private nativeBridgeActive = false;

  constructor() {
    if (typeof window !== 'undefined') {
      window.__UI_SDK__ = {
        listTools: () => this.listTools(),
        invokeTool: (name, args = {}) => this.invokeTool(name, args),
      };
      this.nativeBridgeActive = Boolean(navigator?.modelContext?.registerTool);
    }
  }

  isNativeModelContextAvailable(): boolean {
    return this.nativeBridgeActive;
  }

  registerTool(definition: UISDKToolDefinition): () => void {
    this.tools.set(definition.name, definition);

    if (typeof navigator !== 'undefined' && navigator.modelContext?.registerTool) {
      try {
        navigator.modelContext.registerTool({
          name: definition.name,
          description: definition.description,
          inputSchema: definition.inputSchema,
          execute: (args) => this.invokeTool(definition.name, args),
        });
      } catch {
        // Gracefully ignore duplicate registration on hot reload
      }
    }

    this.notify();

    return () => {
      this.tools.delete(definition.name);
      if (typeof navigator !== 'undefined' && navigator.modelContext?.unregisterTool) {
        try {
          navigator.modelContext.unregisterTool(definition.name);
        } catch {
          // Ignore teardown errors
        }
      }
      this.notify();
    };
  }

  listTools(): Array<Omit<UISDKToolDefinition, 'execute'>> {
    return Array.from(this.tools.values()).map(({ execute: _exec, ...meta }) => meta);
  }

  getLogs(): UISDKInvocationLog[] {
    return this.logs;
  }

  recordEvent(toolName: string, args: Record<string, unknown>, summary: string) {
    const entry: UISDKInvocationLog = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      toolName,
      timestamp: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      args,
      status: 'ok',
      summary,
    };
    this.logs = [entry, ...this.logs].slice(0, 8);
    this.notify();
  }

  async invokeTool(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
    const tool = this.tools.get(name);
    if (!tool) {
      throw new Error(`UI SDK tool "${name}" is not registered.`);
    }
    try {
      const result = await tool.execute(args);
      this.recordEvent(
        name,
        args,
        typeof result === 'string' ? result : 'Executed successfully'
      );
      return result;
    } catch (err) {
      const errorEntry: UISDKInvocationLog = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        toolName: name,
        timestamp: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        args,
        status: 'error',
        summary: err instanceof Error ? err.message : 'Execution failed',
      };
      this.logs = [errorEntry, ...this.logs].slice(0, 8);
      this.notify();
      throw err;
    }
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    for (const listener of this.listeners) {
      listener();
    }
  }
}

export const uiSdk = new UISDKRegistry();

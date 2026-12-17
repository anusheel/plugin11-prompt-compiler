# Prompt-to-Plugin 1.1 Studio (`plugin11-prompt-compiler`)

Compile plain-English agent guardrails and workflow rules into **spec-accurate Agent Plugins 1.1 portable bundles** (`plugin.json`, `hooks/hooks.json`, `skills/<slug>/SKILL.md`, `mcp.json`) paired with a live interactive **Generative UI** workbench.

Built for [Vercel's Agent Plugins 1.1](https://vercel.com/changelog/agent-plugins-1-1-brings-portable-hooks-to-agents) ([announcement post](https://x.com/vercel/status/2133313310997033451)).

**Live Demo:** https://plugin11-prompt-compiler.vercel.app

## Highlights

- **Prompt-to-1.1 Compiler (`/api/compile`)**: Calls any OpenAI-compatible Chat Completions endpoint when `LLM_BASE_URL`, `LLM_MODEL`, and `LLM_API_KEY` are configured server-side, and falls back seamlessly to a deterministic spec-compliant compiler when unconfigured.
- **Typed Generative UI (`GenUIBlock[]`)**: Renders 6 interactive blocks (`summary_metrics`, `hook_pipeline`, `client_compat_sim`, `decision_matrix`, `approval_preview`, `bundle_explorer`) using ShadCN Geist primitives.
- **Live Cross-Agent Hook Simulator**: Toggle hooks on/off and test realistic tool calls (`PreToolUse`, `PostToolUse`, `SessionStart`) across **Claude Code, Codex CLI, Antigravity, and Cursor** with strict Agent Plugins 1.1 precedence (`deny > defer > ask > allow`) and `updatedInput` transforms.
- **UI SDK / `navigator.modelContext` Integration**: Registers 4 live interactive tools (`compile_policy`, `toggle_hook`, `run_cross_agent_sim`, `export_plugin_bundle`).
- **1-Click Portable Export**: Copy or download individual files or export the full Agent Plugins 1.1 JSON bundle.

## Environment Variables (Server-Side Only)

Copy `.env.example` to `.env.local` (or configure in Vercel Project Settings):

| Variable | Required | Description |
| --- | --- | --- |
| `LLM_BASE_URL` | Optional | OpenAI-compatible `/v1` base URL (e.g. `https://api.openai.com/v1` or local vLLM/Ollama) |
| `LLM_MODEL` | Optional | Model identifier (e.g. `gpt-4.1-mini`) |
| `LLM_API_KEY` | Optional | Server-side Bearer token (never exposed to the client) |
| `LLM_JSON_PREFILL` | Optional | Set to `1` to enable assistant `{` prefill for reasoning vLLM endpoints |

When unset, `/api/compile` runs in deterministic fallback mode with zero external API keys required.

## Development & Verification

```bash
npm install
npm run typecheck
npm run test
npm run build
npm run dev
```

## License

MIT

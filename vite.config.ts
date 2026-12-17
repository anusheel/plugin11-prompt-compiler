import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { compileDeterministic } from './src/lib/compilerCore.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function localCompileApiPlugin(): Plugin {
  return {
    name: 'local-compile-api',
    configureServer(server) {
      server.middlewares.use('/api/compile', (req, res, next) => {
        if (req.method !== 'POST') {
          next();
          return;
        }
        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
        });
        req.on('end', () => {
          const startedAt = Date.now();
          try {
            const parsed = body ? JSON.parse(body) : {};
            const prompt = typeof parsed.prompt === 'string' ? parsed.prompt.trim() : '';
            if (!prompt) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: 'Prompt is required.' }));
              return;
            }
            const compiled = compileDeterministic(prompt);
            const latencyMs = Math.max(2, Date.now() - startedAt);
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                ...compiled,
                engine: 'deterministic-fallback',
                latencyMs,
              })
            );
          } catch {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Invalid JSON request body.' }));
          }
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), localCompileApiPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});

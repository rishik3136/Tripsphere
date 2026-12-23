/**
 * Thin Port-3000 Gateway & Frontend Host for TripSphere.
 *
 * All application business logic, SQLite/MySQL database operations, JWT authentication,
 * seat-locking transactions, payment sandbox verification, provider integrations,
 * and PDF e-ticket generation execute inside the Python backend (`backend/main.py`).
 */

import { spawn, type ChildProcess } from 'child_process';
import http from 'http';
import path from 'path';
import express from 'express';
import { createServer as createViteServer } from 'vite';

const PORT = 3000;
const PYTHON_PORT = Number(process.env.PYTHON_BACKEND_PORT || 8765);
const PYTHON_HOST = '127.0.0.1';

let pythonProc: ChildProcess | null = null;

function startPythonBackend(): void {
  if (pythonProc && !pythonProc.killed) return;
  pythonProc = spawn('python3', ['-u', 'backend/main.py'], {
    cwd: process.cwd(),
    env: { ...process.env, PYTHON_BACKEND_PORT: String(PYTHON_PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  pythonProc.stdout?.on('data', (chunk) => {
    process.stdout.write(chunk);
  });
  pythonProc.stderr?.on('data', (chunk) => {
    process.stderr.write(chunk);
  });
  pythonProc.on('exit', (code) => {
    console.error(`[TripSphere] Python backend exited with code ${code}`);
    pythonProc = null;
  });
}

async function waitForPythonHealth(timeoutMs = 10000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const ok = await new Promise<boolean>((resolve) => {
      const req = http.get(
        { hostname: PYTHON_HOST, port: PYTHON_PORT, path: '/api/health', timeout: 800 },
        (res) => {
          res.resume();
          resolve(res.statusCode === 200);
        }
      );
      req.on('error', () => resolve(false));
      req.on('timeout', () => {
        req.destroy();
        resolve(false);
      });
    });
    if (ok) return;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Timed out waiting for TripSphere Python backend on port ' + PYTHON_PORT);
}

function proxyToPython(req: express.Request, res: express.Response): void {
  const headers: http.OutgoingHttpHeaders = { ...req.headers };
  delete headers.host;
  headers['x-forwarded-for'] = req.ip || '127.0.0.1';

  const proxyReq = http.request(
    {
      hostname: PYTHON_HOST,
      port: PYTHON_PORT,
      path: req.originalUrl,
      method: req.method,
      headers,
      timeout: 20000,
    },
    (proxyRes) => {
      res.status(proxyRes.statusCode || 502);
      for (const [key, val] of Object.entries(proxyRes.headers)) {
        if (val !== undefined) {
          res.setHeader(key, val);
        }
      }
      proxyRes.pipe(res);
    }
  );

  proxyReq.on('error', () => {
    if (!res.headersSent) {
      res.status(503).json({ detail: 'TripSphere Python backend is starting. Please retry.' });
    }
  });

  req.pipe(proxyReq);
}

async function startServer() {
  startPythonBackend();
  await waitForPythonHealth();

  const app = express();
  app.set('trust proxy', 1);

  // Proxy all /api/* requests directly to Python FastAPI/HTTP backend
  app.use('/api', proxyToPython);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`TripSphere running on http://0.0.0.0:${PORT} (Python API on :${PYTHON_PORT})`);
  });

  const cleanup = () => {
    if (pythonProc && !pythonProc.killed) {
      pythonProc.kill('SIGTERM');
    }
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
}

startServer().catch((err) => {
  console.error('Failed to start TripSphere:', err);
  if (pythonProc && !pythonProc.killed) pythonProc.kill('SIGTERM');
  process.exit(1);
});

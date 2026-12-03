import {GoogleGenAI} from '@google/genai';
import express, {type Request, type Response} from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

import {
  getMatchCenterSynced,
  getStandingsSynced,
  isGeminiSyncConfigured,
} from './server/belshinaSync.ts';
import {runSemanticSearch, type SearchableDocument} from './server/semanticSearch.ts';
import {
  checkForceSyncCooldown,
  checkIpRateLimit,
  readPersistedState,
  revokeAdminToken,
  verifyAdminBearer,
  verifyAdminPasscode,
  writePersistedState,
} from './server/stateStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({limit: '4mb'}));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      club: 'ФК «Белшина» (Бобруйск)',
      googleSyncConfigured: isGeminiSyncConfigured(),
    });
  });

  // Public persisted overrides (edited in Admin Panel)
  app.get('/api/state', (_req: Request, res: Response) => {
    const state = readPersistedState();
    res.json(state);
  });

  // Public store order creation
  app.post('/api/orders', (req: Request, res: Response) => {
    const rate = checkIpRateLimit(`orders:${getClientIp(req)}`, 10, 60_000);
    if (!rate.allowed) {
      res.status(429).json({error: 'Слишком много заявок. Повторите позже.'});
      return;
    }
    const body = req.body as Record<string, unknown>;
    const customerName = String(body.customerName ?? '').trim().slice(0, 100);
    const phone = String(body.phone ?? '').trim().slice(0, 40);
    const items = Array.isArray(body.items) ? body.items : [];
    if (!customerName || !phone || items.length === 0) {
      res.status(400).json({error: 'Укажите имя, телефон и выбранную позицию.'});
      return;
    }
    const state = readPersistedState();
    const orders = Array.isArray(state.orders) ? [...state.orders] : [];
    const newOrder = {
      id: `ORD-${Date.now().toString(36).toUpperCase()}`,
      customerName,
      phone,
      comment: String(body.comment ?? '').trim().slice(0, 240),
      items,
      totalByn: Number(body.totalByn) || 0,
      status: 'new',
      createdAtIso: new Date().toISOString(),
    };
    orders.unshift(newOrder);
    writePersistedState({orders});
    res.status(201).json(newOrder);
  });

  // Admin auth
  app.post('/api/admin/login', (req: Request, res: Response) => {
    const rate = checkIpRateLimit(`admin-login:${getClientIp(req)}`, 12, 60_000);
    if (!rate.allowed) {
      res.status(429).json({error: 'Слишком много попыток входа. Повторите через минуту.'});
      return;
    }
    const body = req.body as {email?: string; passcode?: string};
    const result = verifyAdminPasscode(body.email ?? '', body.passcode ?? '');
    if (!result.ok) {
      res.status(401).json({error: result.error});
      return;
    }
    res.json({token: result.token, email: result.email});
  });

  app.get('/api/admin/session', (req: Request, res: Response) => {
    const auth = verifyAdminBearer(req.headers.authorization);
    if (!auth.ok) {
      res.status(200).json({authenticated: false});
      return;
    }
    res.json({authenticated: true, email: auth.email});
  });

  app.post('/api/admin/logout', (req: Request, res: Response) => {
    revokeAdminToken(req.headers.authorization);
    res.json({ok: true});
  });

  // Admin persisted state update
  app.put('/api/admin/state', (req: Request, res: Response) => {
    const auth = verifyAdminBearer(req.headers.authorization);
    if (!auth.ok) {
      res.status(auth.status).json({error: auth.error});
      return;
    }
    const patch = req.body as Record<string, unknown>;
    const allowedKeys = new Set([
      'standings',
      'standingsMeta',
      'nextMatch',
      'fixtures',
      'players',
      'news',
      'storeKits',
      'orders',
      'contacts',
    ]);
    const safePatch: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(patch)) {
      if (allowedKeys.has(k)) safePatch[k] = v;
    }
    const saved = writePersistedState(safePatch);
    res.json({ok: true, updatedAtIso: saved.updatedAtIso});
  });

  // Public cached standings auto-sync (refreshes automatically when remote source changes)
  app.get('/api/standings/auto', async (req: Request, res: Response) => {
    const rate = checkIpRateLimit(`auto-standings:${getClientIp(req)}`, 30, 60_000);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
      res.status(429).json({error: 'Слишком много запросов. Повторите через минуту.'});
      return;
    }
    try {
      const data = await getStandingsSynced(false);
      res.json(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Ошибка синхронизации таблицы.';
      res.status(503).json({error: msg});
    }
  });

  // Protected admin forced standings sync
  app.post('/api/standings/sync', async (req: Request, res: Response) => {
    const auth = verifyAdminBearer(req.headers.authorization);
    if (!auth.ok) {
      res.status(auth.status).json({error: auth.error});
      return;
    }
    const cooldown = checkForceSyncCooldown('standings-sync', 25_000);
    if (!cooldown.allowed) {
      res.setHeader('Retry-After', String(cooldown.retryAfterSec));
      res.status(429).json({
        error: `Синхронизация уже выполнялась недавно. Повторите через ${cooldown.retryAfterSec} сек.`,
      });
      return;
    }
    try {
      const data = await getStandingsSynced(true);
      res.json(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Ошибка синхронизации таблицы.';
      res.status(503).json({error: msg});
    }
  });

  // Public cached match center auto-sync
  app.get('/api/matchcenter/auto', async (req: Request, res: Response) => {
    const rate = checkIpRateLimit(`auto-mc:${getClientIp(req)}`, 30, 60_000);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
      res.status(429).json({error: 'Слишком много запросов. Повторите через минуту.'});
      return;
    }
    try {
      const data = await getMatchCenterSynced(false);
      res.json(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Ошибка синхронизации матч-центра.';
      res.status(503).json({error: msg});
    }
  });

  // Protected admin forced match center sync
  app.post('/api/matchcenter/sync', async (req: Request, res: Response) => {
    const auth = verifyAdminBearer(req.headers.authorization);
    if (!auth.ok) {
      res.status(auth.status).json({error: auth.error});
      return;
    }
    const cooldown = checkForceSyncCooldown('matchcenter-sync', 25_000);
    if (!cooldown.allowed) {
      res.setHeader('Retry-After', String(cooldown.retryAfterSec));
      res.status(429).json({
        error: `Синхронизация матч-центра уже выполнялась. Повторите через ${cooldown.retryAfterSec} сек.`,
      });
      return;
    }
    try {
      const data = await getMatchCenterSynced(true);
      res.json(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Ошибка синхронизации матч-центра.';
      res.status(503).json({error: msg});
    }
  });

  // Semantic Smart Search via gemini-embedding-2
  app.post('/api/search/semantic', async (req: Request, res: Response) => {
    const rate = checkIpRateLimit(`semantic:${getClientIp(req)}`, 25, 60_000);
    if (!rate.allowed) {
      res.status(429).json({error: 'Слишком много поисковых запросов. Подождите минуту.'});
      return;
    }
    const body = req.body as {query?: string; documents?: SearchableDocument[]; topK?: number};
    const query = String(body.query ?? '').trim().slice(0, 200);
    const docs = Array.isArray(body.documents) ? body.documents.slice(0, 80) : [];
    if (!query || docs.length === 0) {
      res.status(400).json({error: 'Передайте текст запроса и документы для поиска.'});
      return;
    }
    try {
      const output = await runSemanticSearch(query, docs, Math.min(12, Number(body.topK) || 8));
      res.json(output);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Ошибка семантического поиска.';
      res.status(503).json({error: msg});
    }
  });

  // Genie 4 Interactive Stadium World ephemeral token minting (v1beta, server-side only)
  app.post('/api/genie/session', async (req: Request, res: Response) => {
    const rate = checkIpRateLimit(`genie:${getClientIp(req)}`, 5, 60_000);
    if (!rate.allowed) {
      res.status(429).json({error: 'Превышен лимит запуска Genie 4. Подождите минуту.'});
      return;
    }
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error:
          'Для запуска интерактивного мира Genie 4 требуется платный GEMINI_API_KEY в Settings > Secrets.',
      });
      return;
    }
    try {
      const serverAi = new GoogleGenAI({
        apiKey,
        apiVersion: 'v1beta',
        httpOptions: {
          headers: {'User-Agent': 'aistudio-build'},
        },
      });
      const interaction = await serverAi.interactions.create({
        model: 'models/genie-4',
        api_version: 'v1beta',
      });
      const tokenResp = await serverAi.interactions.authTokens.create(interaction.id, {
        api_version: 'v1beta',
      });
      res.json({
        interactionId: interaction.id,
        authToken: tokenResp.auth_token,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Не удалось создать сессию Genie 4.';
      res.status(502).json({
        error: `Genie 4 требует платный API-ключ с биллингом (${msg}).`,
      });
    }
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({error: 'API-маршрут не найден.'});
  });

  if (!isProduction) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true, hmr: false},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/.*/, (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FC Belshina portal server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();

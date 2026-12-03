import {GoogleGenAI} from '@google/genai';
import crypto from 'node:crypto';

export type StandingZone = 'champions' | 'europe' | 'mid' | 'playoff' | 'relegation';

export interface SyncedStandingRow {
  position: number;
  clubId: string;
  team: string;
  city: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  zone: StandingZone;
  isBelshina: boolean;
}

export interface GroundingSource {
  title: string;
  url: string;
}

export interface StandingsSyncPayload {
  seasonLabel: string;
  roundLabel: string;
  lastSyncedIso: string;
  sourceNote: string;
  sourceUrl: string;
  dataHash: string;
  sources: GroundingSource[];
  rows: SyncedStandingRow[];
}

export interface SyncedFixture {
  id: string;
  tournament: string;
  round: string;
  dateLabel: string;
  timeLabel: string;
  homeTeam: string;
  awayTeam: string;
  venue: string;
  status: 'upcoming' | 'finished';
  homeScore?: number;
  awayScore?: number;
  note?: string;
  sortOrder: number;
}

export interface MatchCenterSyncPayload {
  lastSyncedIso: string;
  sourceNote: string;
  sourceUrl: string;
  dataHash: string;
  sources: GroundingSource[];
  nextMatch: {
    tournament: string;
    round: string;
    homeTeam: string;
    awayTeam: string;
    venue: string;
    dateLabel: string;
    timeLabel: string;
    kickoffIso?: string;
    status: 'upcoming' | 'finished';
    homeScore?: number;
    awayScore?: number;
    summaryNote?: string;
  };
  fixtures: SyncedFixture[];
}

export const GOOGLE_STANDINGS_SHARE_URL = 'https://share.google/AVbTXGsw4iOlkbS2Q';
const CACHE_TTL_MS = 3 * 60 * 1000;

const KNOWN_CLUBS: Array<{match: RegExp; clubId: string; city: string; isBelshina?: boolean}> = [
  {match: /белшин|belshina/i, clubId: 'belshina', city: 'Бобруйск', isBelshina: true},
  {match: /мл\s*витебск|максилайн|м\.?л\.?\b/i, clubId: 'ml-vitebsk', city: 'Витебск'},
  {match: /динамо[\s-]*минск|динамо\s*\(минск\)/i, clubId: 'dinamo-minsk', city: 'Минск'},
  {match: /ислочь|isloch/i, clubId: 'isloch', city: 'Минский р-н'},
  {match: /динамо[\s-]*брест|динамо\s*\(брест\)/i, clubId: 'dinamo-brest', city: 'Брест'},
  {match: /неман|neman/i, clubId: 'neman', city: 'Гродно'},
  {match: /гомель|gomel/i, clubId: 'gomel', city: 'Гомель'},
  {match: /витебск|vitebsk/i, clubId: 'vitebsk', city: 'Витебск'},
  {match: /торпедо|белаз|torpedo/i, clubId: 'torpedo-belaz', city: 'Жодино'},
  {match: /^фк\s*минск$|^минск$/i, clubId: 'minsk', city: 'Минск'},
  {match: /славия|slavia/i, clubId: 'slavia', city: 'Мозырь'},
  {match: /баранович|baranovichi/i, clubId: 'baranovichi', city: 'Барановичи'},
  {match: /днепр|dnepr/i, clubId: 'dnepr', city: 'Могилёв'},
  {match: /арсенал|arsenal/i, clubId: 'arsenal', city: 'Дзержинск'},
  {match: /батэ|bate/i, clubId: 'bate', city: 'Борисов'},
  {match: /нафтан|naftan/i, clubId: 'naftan', city: 'Новополоцк'},
  {match: /слуцк|slutsk/i, clubId: 'slutsk', city: 'Слуцк'},
  {match: /молодечн/i, clubId: 'molodechno', city: 'Молодечно'},
  {match: /сморгон/i, clubId: 'smorgon', city: 'Сморгонь'},
  {match: /лида|lida/i, clubId: 'lida', city: 'Лида'},
  {match: /нива/i, clubId: 'niva', city: 'Долбизно'},
];

const TRANSLIT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z',
  и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
  с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh',
  щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

function slugifyTeam(name: string): string {
  let out = '';
  for (const ch of name.toLowerCase()) {
    if (TRANSLIT[ch] !== undefined) out += TRANSLIT[ch];
    else if (/[a-z0-9]/.test(ch)) out += ch;
    else out += '-';
  }
  return out.replace(/-+/g, '-').replace(/^-|-$/g, '') || 'club';
}

function clampInt(val: unknown, min: number, max: number, fallback = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function resolveZone(pos: number, totalRows: number): StandingZone {
  if (pos === 1) return 'champions';
  if (pos === 2 || pos === 3) return 'europe';
  if (totalRows >= 16 && pos === 14) return 'playoff';
  if (totalRows >= 16 && pos >= 15) return 'relegation';
  return 'mid';
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function extractJsonObject(text: string): Record<string, unknown> | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text.trim();
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function hashPayload(obj: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(obj)).digest('hex').slice(0, 16);
}

export function isGeminiSyncConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

let aiClient: GoogleGenAI | null = null;
let cachedApiKey = '';

function getAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
  if (!apiKey) return null;
  if (!aiClient || cachedApiKey !== apiKey) {
    cachedApiKey = apiKey;
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

function extractGroundingSources(response: unknown): GroundingSource[] {
  const out: GroundingSource[] = [
    {
      title: 'Чемпионат Беларуси по футболу (Google)',
      url: GOOGLE_STANDINGS_SHARE_URL,
    },
  ];
  const seen = new Set<string>([GOOGLE_STANDINGS_SHARE_URL]);
  const r = response as {
    candidates?: Array<{
      groundingMetadata?: {
        groundingChunks?: Array<{web?: {uri?: string; title?: string}}>;
      };
    }>;
  };
  const chunks = r?.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  for (const ch of chunks) {
    const uri = ch?.web?.uri;
    const title = ch?.web?.title || 'Источник статистики';
    if (uri && isSafeHttpUrl(uri) && !seen.has(uri)) {
      seen.add(uri);
      out.push({title: title.slice(0, 90), url: uri});
    }
    if (out.length >= 6) break;
  }
  return out;
}

async function generateWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < maxRetries) {
        await new Promise((res) => setTimeout(res, 700 * (attempt + 1)));
      }
    }
  }
  throw lastErr;
}

let cachedStandings: {data: StandingsSyncPayload; fetchedAt: number} | null = null;
let inflightStandings: Promise<StandingsSyncPayload> | null = null;

let cachedMatchCenter: {data: MatchCenterSyncPayload; fetchedAt: number} | null = null;
let inflightMatchCenter: Promise<MatchCenterSyncPayload> | null = null;

async function fetchStandingsFromBelshinaSite(): Promise<StandingsSyncPayload | null> {
  try {
    const res = await fetch('https://fcbelshina.by/', {
      headers: {'User-Agent': 'Mozilla/5.0 (compatible; FCBelshinaPortal/1.0)'},
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    const tableMatch = html.match(/Турнирная таблица[\s\S]*?<table[\s\S]*?<\/table>/i);
    if (!tableMatch) return null;
    const trMatches = Array.from(tableMatch[0].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi));
    const rows: SyncedStandingRow[] = [];
    for (const tr of trMatches) {
      const tds = Array.from(tr[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)).map((m) =>
        m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
      );
      if (tds.length < 4) continue;
      const pos = Number(tds[0]);
      if (!Number.isFinite(pos) || pos < 1 || pos > 20) continue;
      const rawTeam = tds[1];
      const played = clampInt(tds[2], 0, 50, 30);
      const points = clampInt(tds[3], 0, 120, 0);
      const known = KNOWN_CLUBS.find((c) => c.match.test(rawTeam));
      const cleanName = rawTeam.replace(/\s*\([^)]+\)\s*/g, '').trim();
      const cityMatch = rawTeam.match(/\(([^)]+)\)/);
      rows.push({
        position: pos,
        clubId: known?.clubId ?? slugifyTeam(cleanName),
        team: cleanName,
        city: known?.city ?? (cityMatch ? cityMatch[1].trim() : ''),
        played,
        won: Math.floor(points / 3),
        drawn: points % 3,
        lost: Math.max(0, played - Math.floor(points / 3) - (points % 3)),
        goalsFor: 0,
        goalsAgainst: 0,
        points,
        zone: resolveZone(pos, 16),
        isBelshina: Boolean(known?.isBelshina || /белшин/i.test(cleanName)),
      });
    }
    if (rows.length < 10) return null;
    rows.sort((a, b) => a.position - b.position);
    const maxPlayed = Math.max(...rows.map((r) => r.played));
    const payload: StandingsSyncPayload = {
      seasonLabel: 'Высшая лига Беларуси 2026',
      roundLabel: `Актуальная таблица · ${maxPlayed} туров`,
      lastSyncedIso: new Date().toISOString(),
      sourceNote: 'Синхронизировано с fcbelshina.by и Чемпионатом Беларуси',
      sourceUrl: GOOGLE_STANDINGS_SHARE_URL,
      dataHash: hashPayload(rows),
      sources: [
        {title: 'Чемпионат Беларуси по футболу (Google)', url: GOOGLE_STANDINGS_SHARE_URL},
        {title: 'Официальный сайт ФК «Белшина»', url: 'https://fcbelshina.by/'},
      ],
      rows,
    };
    return payload;
  } catch {
    return null;
  }
}

async function fetchStandingsInternal(): Promise<StandingsSyncPayload> {
  const ai = getAIClient();
  if (!ai) {
    const siteFallback = await fetchStandingsFromBelshinaSite();
    if (siteFallback) {
      cachedStandings = {data: siteFallback, fetchedAt: Date.now()};
      return siteFallback;
    }
    throw new Error('GEMINI_API_KEY не настроен и прямой источник временно недоступен.');
  }

  const prompt = `Найди самую актуальную турнирную таблицу Чемпионата Беларуси по футболу (Высшая лига, сезон 2026, где выступает ФК «Белшина» Бобруйск, источник Google: ${GOOGLE_STANDINGS_SHARE_URL}).
Верни строго валидный JSON без лишнего текста:
{
  "seasonLabel": "Высшая лига Беларуси 2026",
  "roundLabel": "Итоговая таблица · 30 туров",
  "rows": [
    {
      "position": 1,
      "team": "МЛ Витебск",
      "city": "Витебск",
      "played": 30,
      "won": 20,
      "drawn": 8,
      "lost": 2,
      "goalsFor": 65,
      "goalsAgainst": 20,
      "points": 68
    }
  ]
}
Включи все 16 команд Высшей лиги по порядку мест с 1 по 16 с точными показателями И, В, Н, П, МЗ, МП, О.`;

  const response = await generateWithRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        tools: [{googleSearch: {}}],
      },
    })
  );

  const parsed = extractJsonObject(response.text ?? '');
  if (!parsed || !Array.isArray(parsed.rows) || parsed.rows.length < 10) {
    const siteFallback = await fetchStandingsFromBelshinaSite();
    if (siteFallback) {
      cachedStandings = {data: siteFallback, fetchedAt: Date.now()};
      return siteFallback;
    }
    throw new Error('Не удалось распознать турнирную таблицу из Google Search.');
  }

  const rawRows = parsed.rows as Array<Record<string, unknown>>;
  const totalRows = rawRows.length;
  const rows: SyncedStandingRow[] = rawRows.slice(0, 20).map((r, idx) => {
    const team = String(r.team ?? `Команда ${idx + 1}`).trim().slice(0, 80);
    const known = KNOWN_CLUBS.find((c) => c.match.test(team));
    const position = clampInt(r.position, 1, 20, idx + 1);
    const played = clampInt(r.played, 0, 50, 0);
    const won = clampInt(r.won, 0, 50, 0);
    const drawn = clampInt(r.drawn, 0, 50, 0);
    const lost = clampInt(r.lost, 0, 50, Math.max(0, played - won - drawn));
    const goalsFor = clampInt(r.goalsFor, 0, 200, 0);
    const goalsAgainst = clampInt(r.goalsAgainst, 0, 200, 0);
    const points = clampInt(r.points, 0, 130, won * 3 + drawn);
    return {
      position,
      clubId: known?.clubId ?? slugifyTeam(team),
      team,
      city: String(r.city ?? known?.city ?? '').trim().slice(0, 60),
      played,
      won,
      drawn,
      lost,
      goalsFor,
      goalsAgainst,
      points,
      zone: resolveZone(position, totalRows),
      isBelshina: Boolean(known?.isBelshina || /белшин/i.test(team)),
    };
  });

  rows.sort((a, b) => a.position - b.position);

  const payload: StandingsSyncPayload = {
    seasonLabel: String(parsed.seasonLabel ?? 'Высшая лига Беларуси 2026').trim().slice(0, 100),
    roundLabel: String(parsed.roundLabel ?? 'Актуальная таблица').trim().slice(0, 100),
    lastSyncedIso: new Date().toISOString(),
    sourceNote: 'Автосинхронизация с Google (Чемпионат Беларуси по футболу)',
    sourceUrl: GOOGLE_STANDINGS_SHARE_URL,
    dataHash: hashPayload(rows),
    sources: extractGroundingSources(response),
    rows,
  };

  cachedStandings = {data: payload, fetchedAt: Date.now()};
  return payload;
}

export async function getStandingsSynced(forceFresh: boolean): Promise<StandingsSyncPayload> {
  if (
    !forceFresh &&
    cachedStandings &&
    Date.now() - cachedStandings.fetchedAt < CACHE_TTL_MS
  ) {
    return cachedStandings.data;
  }
  if (!inflightStandings) {
    inflightStandings = fetchStandingsInternal().finally(() => {
      inflightStandings = null;
    });
  }
  return inflightStandings;
}

async function fetchMatchCenterInternal(): Promise<MatchCenterSyncPayload> {
  const ai = getAIClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY не настроен для синхронизации матчей.');
  }

  const prompt = `Найди последние сыгранные и ближайшие предстоящие матчи футбольного клуба ФК «Белшина» (Бобруйск) в Чемпионате Беларуси по футболу (Высшая лига 2026 и Кубок Беларуси, источник Google: ${GOOGLE_STANDINGS_SHARE_URL} и fcbelshina.by).
Верни строго валидный JSON без лишнего текста:
{
  "nextMatch": {
    "tournament": "Высшая лига Беларуси 2026",
    "round": "30-й тур · Заключительный матч сезона",
    "homeTeam": "ФК «Белшина»",
    "awayTeam": "МЛ Витебск",
    "venue": "Стадион «Спартак», Бобруйск",
    "dateLabel": "28 ноября 2026",
    "timeLabel": "13:00",
    "status": "finished",
    "homeScore": 0,
    "awayScore": 2,
    "summaryNote": "«Белшина» набрала 27 очков и сохранила прописку в Высшей лиге!"
  },
  "fixtures": [
    {
      "tournament": "Высшая лига Беларуси 2026",
      "round": "30-й тур",
      "dateLabel": "28.11.2026",
      "timeLabel": "13:00",
      "homeTeam": "Белшина",
      "awayTeam": "МЛ Витебск",
      "venue": "Стадион «Спартак», Бобруйск",
      "status": "finished",
      "homeScore": 0,
      "awayScore": 2,
      "note": "Матч против чемпиона страны · Задача сохранения прописки выполнена"
    }
  ]
}
Верни до 10 самых актуальных матчей ФК «Белшина» (последние сыгранные и ближайшие предстоящие, если есть).`;

  const response = await generateWithRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        tools: [{googleSearch: {}}],
      },
    })
  );

  const parsed = extractJsonObject(response.text ?? '');
  if (!parsed || !parsed.nextMatch || !Array.isArray(parsed.fixtures)) {
    throw new Error('Не удалось распознать календарь матчей ФК «Белшина» из Google Search.');
  }

  const nm = parsed.nextMatch as Record<string, unknown>;
  const nmStatus = nm.status === 'upcoming' ? 'upcoming' : 'finished';
  const fixtures: SyncedFixture[] = (parsed.fixtures as Array<Record<string, unknown>>)
    .slice(0, 16)
    .map((f, idx) => {
      const st = f.status === 'upcoming' ? 'upcoming' : 'finished';
      const item: SyncedFixture = {
        id: `sync-fix-${idx + 1}`,
        tournament: String(f.tournament ?? 'Высшая лига Беларуси 2026').trim().slice(0, 120),
        round: String(f.round ?? `${idx + 1}-й тур`).trim().slice(0, 80),
        dateLabel: String(f.dateLabel ?? 'Дата уточняется').trim().slice(0, 60),
        timeLabel: String(f.timeLabel ?? '').trim().slice(0, 30),
        homeTeam: String(f.homeTeam ?? 'Белшина').trim().slice(0, 80),
        awayTeam: String(f.awayTeam ?? 'Соперник').trim().slice(0, 80),
        venue: String(f.venue ?? 'Стадион «Спартак», Бобруйск').trim().slice(0, 140),
        status: st,
        note: String(f.note ?? '').trim().slice(0, 240),
        sortOrder: idx + 1,
      };
      if (st === 'finished') {
        item.homeScore = clampInt(f.homeScore, 0, 50, 0);
        item.awayScore = clampInt(f.awayScore, 0, 50, 0);
      }
      return item;
    });

  const nextMatch = {
    tournament: String(nm.tournament ?? 'Высшая лига Беларуси 2026').trim().slice(0, 120),
    round: String(nm.round ?? 'Актуальный матч').trim().slice(0, 80),
    homeTeam: String(nm.homeTeam ?? 'ФК «Белшина»').trim().slice(0, 80),
    awayTeam: String(nm.awayTeam ?? 'Соперник').trim().slice(0, 80),
    venue: String(nm.venue ?? 'Стадион «Спартак», Бобруйск').trim().slice(0, 140),
    dateLabel: String(nm.dateLabel ?? 'Дата уточняется').trim().slice(0, 60),
    timeLabel: String(nm.timeLabel ?? '13:00').trim().slice(0, 40),
    kickoffIso: nm.kickoffIso ? String(nm.kickoffIso).slice(0, 40) : undefined,
    status: nmStatus as 'upcoming' | 'finished',
    homeScore: nmStatus === 'finished' ? clampInt(nm.homeScore, 0, 50, 0) : undefined,
    awayScore: nmStatus === 'finished' ? clampInt(nm.awayScore, 0, 50, 0) : undefined,
    summaryNote: String(nm.summaryNote ?? '').trim().slice(0, 240),
  };

  const payload: MatchCenterSyncPayload = {
    lastSyncedIso: new Date().toISOString(),
    sourceNote: 'Автосинхронизация матч-центра через Google (ФК «Белшина»)',
    sourceUrl: GOOGLE_STANDINGS_SHARE_URL,
    dataHash: hashPayload({nextMatch, fixtures}),
    sources: extractGroundingSources(response),
    nextMatch,
    fixtures,
  };

  cachedMatchCenter = {data: payload, fetchedAt: Date.now()};
  return payload;
}

export async function getMatchCenterSynced(forceFresh: boolean): Promise<MatchCenterSyncPayload> {
  if (
    !forceFresh &&
    cachedMatchCenter &&
    Date.now() - cachedMatchCenter.fetchedAt < CACHE_TTL_MS
  ) {
    return cachedMatchCenter.data;
  }
  if (!inflightMatchCenter) {
    inflightMatchCenter = fetchMatchCenterInternal().finally(() => {
      inflightMatchCenter = null;
    });
  }
  return inflightMatchCenter;
}

import {GoogleGenAI} from '@google/genai';

export interface SearchableDocument {
  id: string;
  kind: 'news' | 'player' | 'history' | 'store';
  title: string;
  subtitle: string;
  snippet: string;
  route: string;
  textForEmbedding: string;
}

export interface SemanticSearchResult {
  id: string;
  kind: SearchableDocument['kind'];
  title: string;
  subtitle: string;
  snippet: string;
  route: string;
  score: number;
}

let aiClient: GoogleGenAI | null = null;
let cachedKey = '';
const embeddingCache = new Map<string, number[]>();

function getClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
  if (!apiKey) return null;
  if (!aiClient || cachedKey !== apiKey) {
    cachedKey = apiKey;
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

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

async function embedTexts(ai: GoogleGenAI, texts: string[]): Promise<number[][]> {
  const result = await ai.models.embedContent({
    model: 'gemini-embedding-2',
    contents: texts,
  });
  return (result.embeddings ?? []).map((e) => e.values ?? []);
}

export async function runSemanticSearch(
  query: string,
  documents: SearchableDocument[],
  topK = 8
): Promise<{results: SemanticSearchResult[]; model: string}> {
  const trimmed = query.trim();
  if (!trimmed) {
    return {results: [], model: 'gemini-embedding-2'};
  }
  const ai = getClient();
  if (!ai) {
    throw new Error(
      'GEMINI_API_KEY не задан на сервере — семантический поиск gemini-embedding-2 недоступен.'
    );
  }

  // Embed uncached documents in batches of 20
  const uncached: Array<{key: string; text: string}> = [];
  for (const doc of documents) {
    const key = `${doc.id}:${doc.textForEmbedding.slice(0, 120)}`;
    if (!embeddingCache.has(key)) {
      uncached.push({key, text: doc.textForEmbedding});
    }
  }

  for (let i = 0; i < uncached.length; i += 20) {
    const batch = uncached.slice(i, i + 20);
    const vectors = await embedTexts(
      ai,
      batch.map((b) => b.text)
    );
    batch.forEach((b, idx) => {
      if (vectors[idx] && vectors[idx].length > 0) {
        embeddingCache.set(b.key, vectors[idx]);
      }
    });
  }

  // Embed query
  const [queryVec] = await embedTexts(ai, [trimmed]);
  if (!queryVec || queryVec.length === 0) {
    throw new Error('Не удалось вычислить вектор запроса через gemini-embedding-2.');
  }

  const scored: SemanticSearchResult[] = [];
  for (const doc of documents) {
    const key = `${doc.id}:${doc.textForEmbedding.slice(0, 120)}`;
    const vec = embeddingCache.get(key);
    if (!vec) continue;
    const score = cosineSimilarity(queryVec, vec);
    scored.push({
      id: doc.id,
      kind: doc.kind,
      title: doc.title,
      subtitle: doc.subtitle,
      snippet: doc.snippet,
      route: doc.route,
      score,
    });
  }

  scored.sort((a, b) => b.score - a.score);
  return {
    results: scored.slice(0, topK),
    model: 'gemini-embedding-2',
  };
}

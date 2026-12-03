import {
  CLUB_META,
  CLUB_SOCIALS,
  SQUAD_PLAYERS,
  type PlayerData,
  type SocialLinkItem,
} from '../data/clubData.ts';
import {
  BELSHINA_MATCH_CALENDAR,
  GOOGLE_STANDINGS_URL,
  NEXT_MATCH_PREVIEW,
  PREMIER_LEAGUE_STANDINGS,
  type LeagueStandingRow,
  type MatchFixture,
  type NextMatchPreview,
} from '../data/matchCenterData.ts';
import {INITIAL_NEWS, type NewsArticle} from '../data/pagesData.ts';
import {CLUB_SHOP_INFO, STORE_KITS, type StoreKitItem} from '../data/storeData.ts';
import {safeHttpUrl, safeImageSrc, slugifyId} from '../utils/sanitize.ts';

export interface GroundingSource {
  title: string;
  url: string;
}

export interface StandingsMeta {
  seasonLabel: string;
  roundLabel: string;
  autoSyncEnabled: boolean;
  lastSyncedIso: string;
  sourceNote: string;
  sourceUrl: string;
  dataHash: string;
  sources: GroundingSource[];
}

export interface StoreOrderLine {
  kitId: string;
  name: string;
  size: string;
  qty: number;
  priceByn: number;
}

export type OrderStatus = 'new' | 'confirmed' | 'ready' | 'completed' | 'cancelled';

export interface StoreOrder {
  id: string;
  customerName: string;
  phone: string;
  comment: string;
  items: StoreOrderLine[];
  totalByn: number;
  status: OrderStatus;
  createdAtIso: string;
}

export interface ClubContactsConfig {
  stadiumName: string;
  stadiumAddress: string;
  capacity: string;
  phone: string;
  email: string;
  shopAddress: string;
  shopSchedule: string;
}

export type StoreListener = () => void;

const ADMIN_TOKEN_STORAGE_KEY = 'fc_belshina_admin_token';
const ADMIN_EMAIL_STORAGE_KEY = 'fc_belshina_admin_email';
const AUTO_POLL_INTERVAL_MS = 90_000;

export class SiteContentStore {
  public adminEmail = '';
  public isAdmin = false;
  public authReady = false;
  public isSyncingStandings = false;
  public isSyncingMatchCenter = false;
  public autoUpdateToast = '';

  public players: PlayerData[] = [...SQUAD_PLAYERS];
  public news: NewsArticle[] = [...INITIAL_NEWS];
  public nextMatch: NextMatchPreview = {...NEXT_MATCH_PREVIEW};
  public standings: LeagueStandingRow[] = [...PREMIER_LEAGUE_STANDINGS];
  public standingsMeta: StandingsMeta = {
    seasonLabel: 'Высшая лига Беларуси 2026',
    roundLabel: 'Итоговая таблица · 30 туров',
    autoSyncEnabled: true,
    lastSyncedIso: '',
    sourceNote: 'Автообновление по данным Google (Чемпионат Беларуси по футболу)',
    sourceUrl: GOOGLE_STANDINGS_URL,
    dataHash: '',
    sources: [
      {title: 'Чемпионат Беларуси по футболу (Google)', url: GOOGLE_STANDINGS_URL},
      {title: 'Официальный сайт ФК «Белшина»', url: 'https://fcbelshina.by/'},
    ],
  };
  public fixtures: MatchFixture[] = [...BELSHINA_MATCH_CALENDAR];
  public storeKits: StoreKitItem[] = [...STORE_KITS];
  public allOrders: StoreOrder[] = [];
  public socials: SocialLinkItem[] = [...CLUB_SOCIALS];
  public contacts: ClubContactsConfig = {
    stadiumName: CLUB_META.stadiumName,
    stadiumAddress: CLUB_META.stadiumAddress,
    capacity: CLUB_META.capacity,
    phone: CLUB_META.phone,
    email: CLUB_META.email,
    shopAddress: CLUB_SHOP_INFO.address,
    shopSchedule: CLUB_SHOP_INFO.schedule,
  };

  private listeners = new Set<StoreListener>();
  private adminToken = '';
  private pollTimerId: number | null = null;
  private lastMatchHash = '';

  public subscribe(listener: StoreListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    this.listeners.forEach((fn) => fn());
  }

  public async init(): Promise<void> {
    this.adminToken = window.localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY) ?? '';
    this.adminEmail = window.localStorage.getItem(ADMIN_EMAIL_STORAGE_KEY) ?? '';

    await Promise.all([this.loadPersistedState(), this.verifySession()]);
    this.authReady = true;
    this.emit();

    // Trigger immediate live sync check & schedule periodic auto-polling for remote changes
    if (this.standingsMeta.autoSyncEnabled) {
      void this.autoRefreshStandingsAndMatches(true);
    }
    this.startAutoPolling();
  }

  private startAutoPolling(): void {
    if (this.pollTimerId !== null) window.clearInterval(this.pollTimerId);
    this.pollTimerId = window.setInterval(() => {
      if (this.standingsMeta.autoSyncEnabled && !document.hidden) {
        void this.autoRefreshStandingsAndMatches(false);
      }
    }, AUTO_POLL_INTERVAL_MS);
  }

  private async verifySession(): Promise<void> {
    if (!this.adminToken) {
      this.isAdmin = false;
      return;
    }
    try {
      const res = await fetch('/api/admin/session', {
        headers: {Authorization: `Bearer ${this.adminToken}`},
      });
      if (!res.ok) {
        this.isAdmin = false;
        return;
      }
      const data = (await res.json()) as {authenticated?: boolean; email?: string};
      this.isAdmin = Boolean(data.authenticated);
      if (data.email) this.adminEmail = data.email;
      if (!this.isAdmin) {
        this.adminToken = '';
        window.localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
      }
    } catch {
      this.isAdmin = false;
    }
  }

  private async loadPersistedState(): Promise<void> {
    try {
      const res = await fetch('/api/state');
      if (!res.ok) return;
      const data = (await res.json()) as Record<string, unknown>;
      if (Array.isArray(data.standings) && data.standings.length > 0) {
        this.standings = data.standings as LeagueStandingRow[];
      }
      if (data.standingsMeta && typeof data.standingsMeta === 'object') {
        this.standingsMeta = {
          ...this.standingsMeta,
          ...(data.standingsMeta as Partial<StandingsMeta>),
        };
      }
      if (data.nextMatch && typeof data.nextMatch === 'object') {
        this.nextMatch = {
          ...this.nextMatch,
          ...(data.nextMatch as Partial<NextMatchPreview>),
        };
      }
      if (Array.isArray(data.fixtures) && data.fixtures.length > 0) {
        this.fixtures = data.fixtures as MatchFixture[];
      }
      if (Array.isArray(data.players) && data.players.length > 0) {
        this.players = data.players as PlayerData[];
      }
      if (Array.isArray(data.news) && data.news.length > 0) {
        this.news = data.news as NewsArticle[];
      }
      if (Array.isArray(data.storeKits) && data.storeKits.length > 0) {
        this.storeKits = data.storeKits as StoreKitItem[];
      }
      if (Array.isArray(data.orders)) {
        this.allOrders = data.orders as StoreOrder[];
      }
      if (data.contacts && typeof data.contacts === 'object') {
        this.contacts = {
          ...this.contacts,
          ...(data.contacts as Partial<ClubContactsConfig>),
        };
      }
    } catch {
      // Keep default authentic data if offline
    }
  }

  public async loginAdmin(email: string, passcode: string): Promise<void> {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({email, passcode}),
    });
    const data = (await res.json()) as {token?: string; email?: string; error?: string};
    if (!res.ok || !data.token) {
      throw new Error(data.error || 'Ошибка входа в Админ-панель.');
    }
    this.adminToken = data.token;
    this.adminEmail = data.email || email;
    this.isAdmin = true;
    window.localStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, this.adminToken);
    window.localStorage.setItem(ADMIN_EMAIL_STORAGE_KEY, this.adminEmail);
    await this.loadPersistedState();
    this.emit();
  }

  public async logoutAdmin(): Promise<void> {
    if (this.adminToken) {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: {Authorization: `Bearer ${this.adminToken}`},
      }).catch(() => {});
    }
    this.adminToken = '';
    this.adminEmail = '';
    this.isAdmin = false;
    window.localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
    window.localStorage.removeItem(ADMIN_EMAIL_STORAGE_KEY);
    this.emit();
  }

  private async persistAdminPatch(patch: Record<string, unknown>): Promise<void> {
    if (!this.isAdmin || !this.adminToken) {
      throw new Error('Требуется вход в Админ-панель.');
    }
    const res = await fetch('/api/admin/state', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.adminToken}`,
      },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as {error?: string};
      throw new Error(err.error || 'Не удалось сохранить изменения.');
    }
  }

  public async autoRefreshStandingsAndMatches(includeMatches: boolean): Promise<void> {
    try {
      const res = await fetch('/api/standings/auto');
      if (res.ok) {
        const data = (await res.json()) as {
          seasonLabel: string;
          roundLabel: string;
          lastSyncedIso: string;
          sourceNote: string;
          sourceUrl: string;
          dataHash: string;
          sources: GroundingSource[];
          rows: LeagueStandingRow[];
        };
        if (Array.isArray(data.rows) && data.rows.length >= 10) {
          const changed = data.dataHash && data.dataHash !== this.standingsMeta.dataHash;
          this.standings = data.rows;
          this.standingsMeta = {
            ...this.standingsMeta,
            seasonLabel: data.seasonLabel || this.standingsMeta.seasonLabel,
            roundLabel: data.roundLabel || this.standingsMeta.roundLabel,
            lastSyncedIso: data.lastSyncedIso || new Date().toISOString(),
            sourceNote: data.sourceNote || this.standingsMeta.sourceNote,
            sourceUrl: data.sourceUrl || GOOGLE_STANDINGS_URL,
            dataHash: data.dataHash || '',
            sources: data.sources?.length ? data.sources : this.standingsMeta.sources,
          };
          if (changed) {
            this.autoUpdateToast = 'Турнирная таблица автоматически обновлена по источнику Google';
          }
          this.emit();
        }
      }
    } catch {
      // Keep current table cleanly
    }

    if (includeMatches) {
      try {
        const mRes = await fetch('/api/matchcenter/auto');
        if (mRes.ok) {
          const mData = (await mRes.json()) as {
            dataHash?: string;
            nextMatch?: NextMatchPreview;
            fixtures?: MatchFixture[];
          };
          if (mData.nextMatch && Array.isArray(mData.fixtures) && mData.fixtures.length > 0) {
            if (!this.lastMatchHash || mData.dataHash !== this.lastMatchHash) {
              this.lastMatchHash = mData.dataHash || '';
              this.nextMatch = mData.nextMatch;
              this.fixtures = mData.fixtures;
              this.emit();
            }
          }
        }
      } catch {
        // Keep current match center
      }
    }
  }

  public async forceSyncStandingsFromAdmin(): Promise<void> {
    this.isSyncingStandings = true;
    this.emit();
    try {
      const res = await fetch('/api/standings/sync', {
        method: 'POST',
        headers: {Authorization: `Bearer ${this.adminToken}`},
      });
      const data = (await res.json()) as {
        error?: string;
        seasonLabel?: string;
        roundLabel?: string;
        lastSyncedIso?: string;
        sourceNote?: string;
        sourceUrl?: string;
        dataHash?: string;
        sources?: GroundingSource[];
        rows?: LeagueStandingRow[];
      };
      if (!res.ok || !Array.isArray(data.rows)) {
        throw new Error(data.error || 'Не удалось синхронизировать таблицу.');
      }
      this.standings = data.rows;
      this.standingsMeta = {
        ...this.standingsMeta,
        seasonLabel: data.seasonLabel || this.standingsMeta.seasonLabel,
        roundLabel: data.roundLabel || this.standingsMeta.roundLabel,
        lastSyncedIso: data.lastSyncedIso || new Date().toISOString(),
        sourceNote: data.sourceNote || this.standingsMeta.sourceNote,
        sourceUrl: data.sourceUrl || GOOGLE_STANDINGS_URL,
        dataHash: data.dataHash || '',
        sources: data.sources || this.standingsMeta.sources,
      };
      await this.persistAdminPatch({
        standings: this.standings,
        standingsMeta: this.standingsMeta,
      });
    } finally {
      this.isSyncingStandings = false;
      this.emit();
    }
  }

  public async forceSyncMatchCenterFromAdmin(): Promise<void> {
    this.isSyncingMatchCenter = true;
    this.emit();
    try {
      const res = await fetch('/api/matchcenter/sync', {
        method: 'POST',
        headers: {Authorization: `Bearer ${this.adminToken}`},
      });
      const data = (await res.json()) as {
        error?: string;
        nextMatch?: NextMatchPreview;
        fixtures?: MatchFixture[];
      };
      if (!res.ok || !data.nextMatch || !Array.isArray(data.fixtures)) {
        throw new Error(data.error || 'Не удалось синхронизировать матчи.');
      }
      this.nextMatch = data.nextMatch;
      this.fixtures = data.fixtures;
      await this.persistAdminPatch({
        nextMatch: this.nextMatch,
        fixtures: this.fixtures,
      });
    } finally {
      this.isSyncingMatchCenter = false;
      this.emit();
    }
  }

  public async saveStandingsManual(
    rows: LeagueStandingRow[],
    metaPatch: Partial<StandingsMeta>
  ): Promise<void> {
    const sorted = [...rows]
      .sort((a, b) => a.position - b.position)
      .map((r, i) => ({
        ...r,
        position: i + 1,
        isBelshina: /белшин/i.test(r.team) || r.clubId === 'belshina',
      }));
    this.standings = sorted;
    this.standingsMeta = {
      ...this.standingsMeta,
      ...metaPatch,
      lastSyncedIso: new Date().toISOString(),
    };
    await this.persistAdminPatch({
      standings: this.standings,
      standingsMeta: this.standingsMeta,
    });
    this.emit();
  }

  public async saveNextMatch(match: NextMatchPreview): Promise<void> {
    this.nextMatch = {...match};
    await this.persistAdminPatch({nextMatch: this.nextMatch});
    this.emit();
  }

  public async upsertFixture(fixture: MatchFixture): Promise<void> {
    const id = fixture.id || `fix-${slugifyId(`${fixture.round}-${fixture.homeTeam}-${Date.now()}`)}`;
    const nextItem: MatchFixture = {...fixture, id};
    const idx = this.fixtures.findIndex((f) => f.id === id);
    if (idx >= 0) this.fixtures[idx] = nextItem;
    else this.fixtures.unshift(nextItem);
    await this.persistAdminPatch({fixtures: this.fixtures});
    this.emit();
  }

  public async deleteFixture(id: string): Promise<void> {
    this.fixtures = this.fixtures.filter((f) => f.id !== id);
    await this.persistAdminPatch({fixtures: this.fixtures});
    this.emit();
  }

  public async upsertPlayer(player: PlayerData): Promise<void> {
    const id = player.id || `pl-${slugifyId(player.fullName)}-${Date.now().toString(36)}`;
    const item: PlayerData = {
      ...player,
      id,
      photoSrc: safeImageSrc(player.photoSrc),
    };
    const idx = this.players.findIndex((p) => p.id === id);
    if (idx >= 0) this.players[idx] = item;
    else this.players.push(item);
    this.players.sort((a, b) => a.sortOrder - b.sortOrder);
    await this.persistAdminPatch({players: this.players});
    this.emit();
  }

  public async deletePlayer(id: string): Promise<void> {
    this.players = this.players.filter((p) => p.id !== id);
    await this.persistAdminPatch({players: this.players});
    this.emit();
  }

  public async upsertNews(article: NewsArticle): Promise<void> {
    const id = article.id || `news-${slugifyId(article.title)}-${Date.now().toString(36)}`;
    const item: NewsArticle = {
      ...article,
      id,
      photoSrc: article.photoSrc ? safeImageSrc(article.photoSrc) : undefined,
      sourceUrl: article.sourceUrl ? safeHttpUrl(article.sourceUrl) : undefined,
    };
    const idx = this.news.findIndex((n) => n.id === id);
    if (idx >= 0) this.news[idx] = item;
    else this.news.unshift(item);
    await this.persistAdminPatch({news: this.news});
    this.emit();
  }

  public async deleteNews(id: string): Promise<void> {
    this.news = this.news.filter((n) => n.id !== id);
    await this.persistAdminPatch({news: this.news});
    this.emit();
  }

  public async upsertKit(kit: StoreKitItem): Promise<void> {
    const id = kit.id || `kit-${slugifyId(kit.name)}-${Date.now().toString(36)}`;
    const item: StoreKitItem = {
      ...kit,
      id,
      imageSrc: safeImageSrc(kit.imageSrc),
    };
    const idx = this.storeKits.findIndex((k) => k.id === id);
    if (idx >= 0) this.storeKits[idx] = item;
    else this.storeKits.push(item);
    await this.persistAdminPatch({storeKits: this.storeKits});
    this.emit();
  }

  public async deleteKit(id: string): Promise<void> {
    this.storeKits = this.storeKits.filter((k) => k.id !== id);
    await this.persistAdminPatch({storeKits: this.storeKits});
    this.emit();
  }

  public async submitStoreOrder(payload: {
    customerName: string;
    phone: string;
    comment: string;
    items: StoreOrderLine[];
    totalByn: number;
  }): Promise<StoreOrder> {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as StoreOrder & {error?: string};
    if (!res.ok) {
      throw new Error(data.error || 'Не удалось оформить заявку.');
    }
    this.allOrders.unshift(data);
    this.emit();
    return data;
  }

  public async updateOrderStatus(orderId: string, status: OrderStatus): Promise<void> {
    const target = this.allOrders.find((o) => o.id === orderId);
    if (!target) return;
    target.status = status;
    await this.persistAdminPatch({orders: this.allOrders});
    this.emit();
  }

  public async saveContacts(contacts: ClubContactsConfig): Promise<void> {
    this.contacts = {...contacts};
    await this.persistAdminPatch({contacts: this.contacts});
    this.emit();
  }
}

import {COACHING_STAFF, HERO_HIGHLIGHTS} from '../data/clubData.ts';
import {
  CLUB_HONORS,
  CLUB_NAME_TIMELINE,
  HISTORY_ERAS,
  type NewsArticle,
} from '../data/pagesData.ts';
import {KitRing3D} from '../scene/KitRing3D.ts';
import type {SiteContentStore} from '../services/siteContentStore.ts';
import {resolveKitThumbnail} from '../utils/clubAssets.ts';
import {esc, safeHttpUrl, safeImageSrc} from '../utils/sanitize.ts';
import type {ModalController} from './ModalController.ts';

type NewsCategoryFilter = 'all' | NewsArticle['category'];

interface SemanticSearchResult {
  id: string;
  kind: 'news' | 'player' | 'history' | 'store';
  title: string;
  subtitle: string;
  snippet: string;
  score: number;
}

const NEWS_CATEGORY_LABELS: Record<NewsArticle['category'], string> = {
  club: 'Клуб',
  matches: 'Матчи',
  women: 'Женская команда',
};

const SEMANTIC_KIND_LABELS: Record<SemanticSearchResult['kind'], string> = {
  news: 'Новость',
  player: 'Игрок состава',
  history: 'История',
  store: 'Магазин',
};

/**
 * Renders Home supplementary sections, dedicated News page (with Gemini Embedding 2
 * semantic search), History page, Official Store page (with 3D KitRing3D showcase
 * & order reservation form), and Footer contacts.
 */
export class PagesController {
  private readonly store: SiteContentStore;
  private readonly modal: ModalController;
  private readonly navigate: (page: 'home' | 'news' | 'history' | 'store' | 'admin') => void;

  private kitRing: KitRing3D | null = null;
  private selectedKitIndex = 0;
  private selectedSize = 'L';
  private newsFilter: NewsCategoryFilter = 'all';
  private reducedMotion = false;
  private storeNotice: {ok: boolean; text: string} | null = null;

  private semanticStatus = '';
  private semanticError = false;
  private semanticResults: SemanticSearchResult[] = [];

  constructor(
    store: SiteContentStore,
    modal: ModalController,
    navigate: (page: 'home' | 'news' | 'history' | 'store' | 'admin') => void
  ) {
    this.store = store;
    this.modal = modal;
    this.navigate = navigate;
    this.bindStaticEvents();
    this.renderAll();
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    this.kitRing?.setReducedMotion(reduced);
  }

  public onStorePageVisibility(visible: boolean): void {
    const stageHost = document.getElementById('store-3d-stage');
    if (!stageHost) return;
    if (visible) {
      if (!this.kitRing) {
        this.mountKitRing(stageHost);
      }
    } else if (this.kitRing) {
      this.kitRing.dispose();
      this.kitRing = null;
    }
  }

  private mountKitRing(stageHost: HTMLElement): void {
    stageHost.innerHTML = '';
    this.kitRing = new KitRing3D(stageHost, this.store.storeKits, {
      onSelect: (_kit, idx) => {
        this.selectedKitIndex = idx;
        const kit = this.store.storeKits[idx];
        if (kit?.sizes?.length && !kit.sizes.includes(this.selectedSize)) {
          this.selectedSize = kit.sizes[Math.min(2, kit.sizes.length - 1)];
        }
        this.renderStoreInspectorAndThumbs();
      },
    });
    this.kitRing.setReducedMotion(this.reducedMotion);
    this.kitRing.selectIndex(this.selectedKitIndex, false);
  }

  private bindStaticEvents(): void {
    // News category filter buttons
    document.querySelectorAll<HTMLButtonElement>('[data-news-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = (btn.dataset.newsFilter as NewsCategoryFilter) || 'all';
        this.newsFilter = next;
        document
          .querySelectorAll<HTMLButtonElement>('[data-news-filter]')
          .forEach((b) => b.classList.toggle('is-active', b.dataset.newsFilter === next));
        this.renderNewsPage();
      });
    });

    // Semantic Search form (powered by server-side gemini-embedding-2)
    const searchForm = document.getElementById('semantic-search-form') as HTMLFormElement | null;
    const searchInput = document.getElementById('semantic-search-input') as HTMLInputElement | null;
    searchForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = (searchInput?.value ?? '').trim();
      if (q.length < 2) {
        this.semanticStatus = 'Введите минимум 2 символа для смыслового поиска.';
        this.semanticError = true;
        this.semanticResults = [];
        this.renderSemanticSearchResults();
        return;
      }
      void this.runSemanticSearch(q);
    });

    const clearSearchBtn = document.getElementById('btn-clear-semantic');
    clearSearchBtn?.addEventListener('click', () => {
      if (searchInput) searchInput.value = '';
      this.semanticStatus = '';
      this.semanticError = false;
      this.semanticResults = [];
      this.renderSemanticSearchResults();
    });

    // Click delegation for news, eras, semantic results, and store controls
    document.addEventListener('click', (e) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const newsCard = target.closest<HTMLElement>('[data-open-news-id]');
      if (newsCard) {
        const id = newsCard.dataset.openNewsId;
        const article = this.store.news.find((n) => n.id === id);
        if (article) this.modal.openNews(article);
        return;
      }

      const eraCard = target.closest<HTMLElement>('[data-open-era-id]');
      if (eraCard) {
        const id = eraCard.dataset.openEraId;
        const era = HISTORY_ERAS.find((h) => h.id === id);
        if (era) this.modal.openEra(era);
        return;
      }

      const semCard = target.closest<HTMLElement>('[data-sem-kind]');
      if (semCard) {
        const kind = semCard.dataset.semKind as SemanticSearchResult['kind'];
        const id = semCard.dataset.semId ?? '';
        if (kind === 'news') {
          const article = this.store.news.find((n) => n.id === id);
          if (article) this.modal.openNews(article);
        } else if (kind === 'history') {
          const era = HISTORY_ERAS.find((h) => h.id === id);
          if (era) this.modal.openEra(era);
        } else if (kind === 'player') {
          this.navigate('home');
          window.setTimeout(() => {
            document.getElementById('squad')?.scrollIntoView({behavior: 'smooth'});
          }, 80);
        } else if (kind === 'store') {
          const kitIdx = this.store.storeKits.findIndex((k) => k.id === id);
          if (kitIdx >= 0) this.selectedKitIndex = kitIdx;
          this.navigate('store');
        }
        return;
      }

      const kitBtn = target.closest<HTMLElement>('[data-select-kit-index]');
      if (kitBtn) {
        const idx = Number(kitBtn.dataset.selectKitIndex);
        if (!Number.isNaN(idx)) {
          this.selectedKitIndex = idx;
          this.kitRing?.selectIndex(idx, false);
          this.renderStoreInspectorAndThumbs();
        }
        return;
      }

      const orbitBtn = target.closest<HTMLElement>('[data-kit-orbit]');
      if (orbitBtn) {
        const dir = orbitBtn.dataset.kitOrbit === 'prev' ? -1 : 1;
        if (this.kitRing) {
          this.kitRing.step(dir);
        } else {
          const total = Math.max(this.store.storeKits.length, 1);
          this.selectedKitIndex = (this.selectedKitIndex + dir + total) % total;
          this.renderStoreInspectorAndThumbs();
        }
        return;
      }

      const sizeBtn = target.closest<HTMLElement>('[data-select-size]');
      if (sizeBtn) {
        const sz = sizeBtn.dataset.selectSize;
        if (sz) {
          this.selectedSize = sz;
          this.renderStoreInspectorAndThumbs();
        }
      }
    });

    // Store order reservation submit
    document.addEventListener('submit', (e) => {
      const form = (e.target as HTMLElement | null)?.closest<HTMLFormElement>('#store-order-form');
      if (!form) return;
      e.preventDefault();
      void this.handleOrderSubmit(form);
    });
  }

  private async runSemanticSearch(query: string): Promise<void> {
    this.semanticStatus = 'Ищем по смыслу через Gemini Embedding 2…';
    this.semanticError = false;
    this.renderSemanticSearchResults();

    try {
      const res = await fetch('/api/search/semantic', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({query, limit: 6}),
      });
      const data = (await res.json()) as {
        results?: SemanticSearchResult[];
        error?: string;
        model?: string;
      };
      if (!res.ok) {
        this.semanticStatus = data.error || 'Не удалось выполнить смысловой поиск.';
        this.semanticError = true;
        this.semanticResults = [];
      } else {
        this.semanticResults = data.results ?? [];
        this.semanticError = false;
        this.semanticStatus =
          this.semanticResults.length > 0
            ? `Найдено ${this.semanticResults.length} релевантных материалов (${data.model || 'gemini-embedding-2'}).`
            : 'По вашему запросу ничего не найдено.';
      }
    } catch {
      this.semanticStatus = 'Ошибка соединения с сервером смыслового поиска.';
      this.semanticError = true;
      this.semanticResults = [];
    }
    this.renderSemanticSearchResults();
  }

  private renderSemanticSearchResults(): void {
    const statusEl = document.getElementById('semantic-search-status');
    const resultsEl = document.getElementById('semantic-results-grid');
    if (statusEl) {
      statusEl.textContent = this.semanticStatus;
      statusEl.className = `semantic-status-note ${this.semanticError ? 'is-error' : ''}`;
    }
    if (!resultsEl) return;

    if (this.semanticResults.length === 0) {
      resultsEl.innerHTML = '';
      return;
    }

    resultsEl.innerHTML = this.semanticResults
      .map((item) => {
        const pct = Math.max(1, Math.min(99, Math.round(item.score * 100)));
        return `
          <button
            type="button"
            class="semantic-result-card"
            data-sem-kind="${esc(item.kind)}"
            data-sem-id="${esc(item.id)}"
          >
            <div class="semantic-result-top">
              <span>${esc(SEMANTIC_KIND_LABELS[item.kind])} · ${esc(item.subtitle)}</span>
              <span>${pct}%</span>
            </div>
            <h4 class="semantic-result-title">${esc(item.title)}</h4>
            <p class="semantic-result-snippet">${esc(item.snippet)}</p>
          </button>
        `;
      })
      .join('');
  }

  private async handleOrderSubmit(form: HTMLFormElement): Promise<void> {
    const kit = this.store.storeKits[this.selectedKitIndex] ?? this.store.storeKits[0];
    if (!kit) return;

    const fd = new FormData(form);
    const customerName = String(fd.get('customerName') ?? '').trim();
    const phone = String(fd.get('phone') ?? '').trim();
    const comment = String(fd.get('comment') ?? '').trim();

    if (customerName.length < 2 || phone.length < 7) {
      this.storeNotice = {
        ok: false,
        text: 'Укажите имя и контактный телефон для бронирования формы.',
      };
      this.renderStoreInspectorAndThumbs();
      return;
    }

    try {
      const order = await this.store.submitStoreOrder({
        customerName,
        phone,
        comment,
        items: [
          {
            kitId: kit.id,
            name: kit.name,
            size: this.selectedSize,
            qty: 1,
            priceByn: kit.priceByn,
          },
        ],
        totalByn: kit.priceByn,
      });
      this.storeNotice = {
        ok: true,
        text: `Заявка ${order.id} принята! Мы свяжемся с вами по телефону ${order.phone} для выдачи на стадионе «Спартак» или в офисе клуба.`,
      };
      form.reset();
    } catch (err) {
      this.storeNotice = {
        ok: false,
        text: err instanceof Error ? err.message : 'Ошибка оформления заявки.',
      };
    }
    this.renderStoreInspectorAndThumbs();
  }

  public renderAll(): void {
    this.renderHeroHighlights();
    this.renderCoachingStaff();
    this.renderHomeChronicle();
    this.renderHomeNews();
    this.renderNewsPage();
    this.renderHistoryPage();
    this.renderStorePage();
    this.renderFooter();
  }

  private renderHeroHighlights(): void {
    const el = document.getElementById('hero-highlights-grid');
    if (!el) return;
    el.innerHTML = HERO_HIGHLIGHTS.map(
      (item) => `
        <article class="highlight-card">
          <span class="card-index mono-num">${esc(item.index)}</span>
          <h3 class="highlight-title">${esc(item.title)}</h3>
          <p class="highlight-detail">${esc(item.detail)}</p>
        </article>
      `
    ).join('');
  }

  private renderCoachingStaff(): void {
    const el = document.getElementById('coaching-staff-grid');
    if (!el) return;
    el.innerHTML = COACHING_STAFF.map(
      (coach) => `
        <article class="staff-card">
          <div class="staff-role">${esc(coach.role)}</div>
          <div class="staff-name">${esc(coach.name)}</div>
          ${coach.birthDate ? `<div class="team-city-sub mono-num" style="margin-top:4px;">Род. ${esc(coach.birthDate)}</div>` : ''}
        </article>
      `
    ).join('');
  }

  private renderHomeChronicle(): void {
    const el = document.getElementById('home-chronicle-grid');
    if (!el) return;
    el.innerHTML = HISTORY_ERAS.map(
      (era) => `
        <article class="chronicle-fact-card" data-open-era-id="${esc(era.id)}" role="button" tabindex="0">
          <div class="chronicle-years mono-num">${esc(era.index)} · ${esc(era.years)}</div>
          <h3 class="chronicle-title">${esc(era.title)}</h3>
          <p class="chronicle-summary">${esc(era.summary)}</p>
          <span class="text-link-cta">Читать главу →</span>
        </article>
      `
    ).join('');
  }

  private buildNewsCardHtml(article: NewsArticle): string {
    const imgSrc = safeImageSrc(article.photoSrc ?? '');
    const catLabel = NEWS_CATEGORY_LABELS[article.category] ?? 'Клуб';
    const mediaHtml = imgSrc
      ? `<div class="news-card-media"><img src="${esc(imgSrc)}" alt="${esc(article.title)}" referrerpolicy="no-referrer" /></div>`
      : `<div class="empty-photo-frame news-empty-frame">
           <span class="empty-frame-code">ФК «БЕЛШИНА» · ${esc(catLabel)}</span>
           <span class="empty-frame-hint">${esc(article.date)}</span>
         </div>`;

    return `
      <article class="news-card" data-open-news-id="${esc(article.id)}" role="button" tabindex="0">
        ${mediaHtml}
        <div class="news-card-body">
          <div class="news-card-meta">
            <span>${esc(catLabel)}</span>
            <span aria-hidden="true">·</span>
            <span class="mono-num">${esc(article.date)}</span>
          </div>
          <h3 class="news-card-title">${esc(article.title)}</h3>
          <p class="news-card-lead">${esc(article.summary)}</p>
          <span class="text-link-cta">Читать полностью →</span>
        </div>
      </article>
    `;
  }

  private renderHomeNews(): void {
    const el = document.getElementById('home-news-grid');
    if (!el) return;
    el.innerHTML = this.store.news
      .slice(0, 4)
      .map((a) => this.buildNewsCardHtml(a))
      .join('');
  }

  private renderNewsPage(): void {
    const el = document.getElementById('news-page-grid');
    if (!el) return;
    const items = this.store.news.filter((a) =>
      this.newsFilter === 'all' ? true : a.category === this.newsFilter
    );
    if (items.length === 0) {
      el.innerHTML = `<div class="empty-state-box">Новостей в данной категории пока нет.</div>`;
      return;
    }
    el.innerHTML = items.map((a) => this.buildNewsCardHtml(a)).join('');
  }

  private renderHistoryPage(): void {
    const timelineEl = document.getElementById('history-name-timeline');
    if (timelineEl) {
      timelineEl.innerHTML = CLUB_NAME_TIMELINE.map(
        (step) => `
          <article class="name-step">
            <span class="name-step-years mono-num">${esc(step.years)}</span>
            <span class="name-step-title">${esc(step.name)}</span>
          </article>
        `
      ).join('');
    }

    const honorsEl = document.getElementById('history-honors-grid');
    if (honorsEl) {
      honorsEl.innerHTML = CLUB_HONORS.map(
        (h) => `
          <article class="honor-card">
            <div class="honor-years mono-num">${esc(h.years)}</div>
            <h3 class="honor-title">${esc(h.title)}</h3>
            <p class="honor-detail">${esc(h.detail)}</p>
          </article>
        `
      ).join('');
    }

    const erasEl = document.getElementById('history-eras-list');
    if (erasEl) {
      erasEl.innerHTML = HISTORY_ERAS.map(
        (era) => `
          <article class="era-chapter-card" data-open-era-id="${esc(era.id)}">
            <div>
              <div class="era-chapter-meta mono-num">
                <span>Глава ${esc(era.index)}</span>
                <span aria-hidden="true">·</span>
                <span>${esc(era.years)}</span>
              </div>
              <h3 class="era-chapter-title">${esc(era.title)}</h3>
              <p class="era-chapter-subtitle">${esc(era.subtitle)}</p>
              ${era.body.map((p) => `<p class="era-chapter-text">${esc(p)}</p>`).join('')}
            </div>
            <div class="empty-photo-frame era-empty-frame">
              <span class="empty-frame-code">${esc(era.years)}</span>
              <span class="empty-frame-initials">${esc(era.index)}</span>
              <span class="empty-frame-hint">${esc(era.keyFact)}</span>
            </div>
          </article>
        `
      ).join('');
    }
  }

  private renderStorePage(): void {
    const metaEl = document.getElementById('store-shop-meta');
    if (metaEl) {
      const c = this.store.contacts;
      metaEl.innerHTML = `
        <div>
          <span class="contact-label">Точка продаж</span>
          <div>${esc(c.shopAddress)}</div>
        </div>
        <div>
          <span class="contact-label">График работы</span>
          <div>${esc(c.shopSchedule)}</div>
        </div>
        <div>
          <span class="contact-label">Телефон / E-mail</span>
          <div class="mono-num">${esc(c.phone)}</div>
          <div>${esc(c.email)}</div>
        </div>
      `;
    }
    this.renderStoreInspectorAndThumbs();
  }

  private renderStoreInspectorAndThumbs(): void {
    const kits = this.store.storeKits;
    if (kits.length === 0) return;
    if (this.selectedKitIndex >= kits.length) this.selectedKitIndex = 0;
    const kit = kits[this.selectedKitIndex];

    const inspectorEl = document.getElementById('kit-inspector');
    if (inspectorEl) {
      const sizesHtml = kit.sizes
        .map(
          (sz) => `
            <button
              type="button"
              class="size-chip ${sz === this.selectedSize ? 'is-selected' : ''}"
              data-select-size="${esc(sz)}"
            >
              ${esc(sz)}
            </button>
          `
        )
        .join('');

      const noticeHtml = this.storeNotice
        ? `<div class="inline-notice ${this.storeNotice.ok ? 'is-ok' : 'is-err'}">${esc(this.storeNotice.text)}</div>`
        : '';

      inspectorEl.innerHTML = `
        <div class="kit-kicker">
          <span>ФК «Белшина» · Пример коллекции</span>
          <span aria-hidden="true">·</span>
          <span>${kit.inStock ? 'В наличии' : 'Под заказ'}</span>
        </div>
        <h2 class="kit-name">${esc(kit.name)}</h2>
        <div class="kit-price mono-num">${kit.priceByn} BYN</div>
        <p class="kit-desc">${esc(kit.description)}</p>
        <div class="kit-sizes-label">Выберите размер</div>
        <div class="kit-sizes-row">${sizesHtml}</div>
        <div class="kit-actions-row">
          <div class="kit-orbit-arrows">
            <button type="button" class="btn-outline" data-kit-orbit="prev">← Предыдущая</button>
            <button type="button" class="btn-outline" data-kit-orbit="next">Следующая →</button>
          </div>
        </div>
        <div class="store-order-box">
          <h3>Забронировать размер (${esc(this.selectedSize)})</h3>
          ${noticeHtml}
          <form id="store-order-form" class="checkout-form">
            <div class="admin-grid-2">
              <div class="form-row">
                <label for="order-name">Ваше имя</label>
                <input id="order-name" name="customerName" type="text" required placeholder="Александр" />
              </div>
              <div class="form-row">
                <label for="order-phone">Телефон</label>
                <input id="order-phone" name="phone" type="tel" required placeholder="+375 (29) 000-00-00" />
              </div>
            </div>
            <div class="form-row">
              <label for="order-comment">Комментарий (самовывоз на «Спартаке» или в офисе)</label>
              <input id="order-comment" name="comment" type="text" placeholder="Заберу перед матчем" />
            </div>
            <button type="submit" class="btn-primary">Оформить заявку · ${kit.priceByn} BYN</button>
          </form>
        </div>
      `;
    }

    const selectorEl = document.getElementById('store-kit-selector');
    if (selectorEl) {
      selectorEl.innerHTML = kits
        .map((k, idx) => {
          const thumb = resolveKitThumbnail(k.kitType, k.imageSrc);
          return `
            <button
              type="button"
              class="kit-thumb-btn ${idx === this.selectedKitIndex ? 'is-active' : ''}"
              data-select-kit-index="${idx}"
            >
              <img src="${esc(thumb)}" alt="${esc(k.name)}" referrerpolicy="no-referrer" />
              <span class="kit-thumb-caption">${esc(k.shortTitle || k.name)}</span>
              <span class="kit-thumb-price mono-num">${k.priceByn} BYN</span>
            </button>
          `;
        })
        .join('');
    }
  }

  private renderFooter(): void {
    const contactsEl = document.getElementById('footer-contacts');
    if (contactsEl) {
      const c = this.store.contacts;
      contactsEl.innerHTML = `
        <p><strong>${esc(c.stadiumName)}</strong> · ${esc(c.capacity)}</p>
        <p>${esc(c.stadiumAddress)}</p>
        <p>Атрибутика: ${esc(c.shopAddress)}</p>
        <p class="mono-num">Тел.: ${esc(c.phone)} · ${esc(c.email)}</p>
      `;
    }

    const socialsEl = document.getElementById('footer-socials');
    if (socialsEl) {
      socialsEl.innerHTML = this.store.socials
        .map((s) => {
          const href = safeHttpUrl(s.url);
          if (!href) return '';
          return `<a class="footer-social-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(s.label)} →</a>`;
        })
        .join('');
    }
  }

  public dispose(): void {
    this.kitRing?.dispose();
    this.kitRing = null;
  }
}

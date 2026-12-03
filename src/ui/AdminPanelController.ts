import type {PlayerData, PlayerRole} from '../data/clubData.ts';
import type {LeagueStandingRow, MatchFixture, StandingZone} from '../data/matchCenterData.ts';
import type {NewsArticle} from '../data/pagesData.ts';
import type {KitType, StoreKitItem} from '../data/storeData.ts';
import {processImageFileForUpload} from '../services/imageUpload.ts';
import type {OrderStatus, SiteContentStore} from '../services/siteContentStore.ts';
import {esc} from '../utils/sanitize.ts';

type AdminTab = 'standings' | 'matches' | 'squad' | 'news' | 'store' | 'club';

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  new: 'Новая заявка',
  confirmed: 'Подтверждена',
  ready: 'Готова к выдаче',
  completed: 'Выдана',
  cancelled: 'Отменена',
};

/**
 * Full 6-tab Admin Panel matching the reference hansh1k/lidafc architecture:
 * Standings (+ live Google auto-sync), Match Center, Squad (+ photo upload),
 * News (+ photo upload), Store (+ order status management), and Club Contacts.
 */
export class AdminPanelController {
  private readonly store: SiteContentStore;
  private readonly rootEl: HTMLElement;

  private activeTab: AdminTab = 'standings';
  private notice: {ok: boolean; text: string} | null = null;
  private editingPlayerId: string | null = null;
  private editingNewsId: string | null = null;
  private editingKitId: string | null = null;
  private editingFixtureId: string | null = null;

  constructor(store: SiteContentStore) {
    this.store = store;
    this.rootEl = document.getElementById('admin-root')!;
    this.bindDelegatedEvents();
    this.render();
  }

  private setNotice(ok: boolean, text: string): void {
    this.notice = {ok, text};
    this.render();
  }

  private bindDelegatedEvents(): void {
    this.rootEl.addEventListener('click', (e) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const tabBtn = target.closest<HTMLButtonElement>('[data-admin-tab]');
      if (tabBtn) {
        this.activeTab = (tabBtn.dataset.adminTab as AdminTab) || 'standings';
        this.notice = null;
        this.render();
        return;
      }

      const actionBtn = target.closest<HTMLButtonElement>('[data-admin-action]');
      if (!actionBtn) return;
      const action = actionBtn.dataset.adminAction;
      const id = actionBtn.dataset.id ?? '';

      if (action === 'logout') {
        void this.store.logoutAdmin().then(() => this.render());
      } else if (action === 'sync-standings') {
        void this.store
          .forceSyncStandingsFromAdmin()
          .then(() =>
            this.setNotice(true, 'Турнирная таблица синхронизирована с источником Google.')
          )
          .catch((err) =>
            this.setNotice(false, err instanceof Error ? err.message : 'Ошибка синхронизации.')
          );
      } else if (action === 'sync-matches') {
        void this.store
          .forceSyncMatchCenterFromAdmin()
          .then(() => this.setNotice(true, 'Матч-центр синхронизирован с источником Google.'))
          .catch((err) =>
            this.setNotice(false, err instanceof Error ? err.message : 'Ошибка синхронизации.')
          );
      } else if (action === 'edit-player') {
        this.editingPlayerId = id;
        this.render();
      } else if (action === 'delete-player') {
        void this.store
          .deletePlayer(id)
          .then(() => this.setNotice(true, 'Игрок удалён из состава.'))
          .catch((err) => this.setNotice(false, String(err)));
      } else if (action === 'cancel-player') {
        this.editingPlayerId = null;
        this.render();
      } else if (action === 'edit-news') {
        this.editingNewsId = id;
        this.render();
      } else if (action === 'delete-news') {
        void this.store
          .deleteNews(id)
          .then(() => this.setNotice(true, 'Новость удалена.'))
          .catch((err) => this.setNotice(false, String(err)));
      } else if (action === 'cancel-news') {
        this.editingNewsId = null;
        this.render();
      } else if (action === 'edit-fixture') {
        this.editingFixtureId = id;
        this.render();
      } else if (action === 'delete-fixture') {
        void this.store
          .deleteFixture(id)
          .then(() => this.setNotice(true, 'Матч удалён из календаря.'))
          .catch((err) => this.setNotice(false, String(err)));
      } else if (action === 'cancel-fixture') {
        this.editingFixtureId = null;
        this.render();
      } else if (action === 'edit-kit') {
        this.editingKitId = id;
        this.render();
      } else if (action === 'delete-kit') {
        void this.store
          .deleteKit(id)
          .then(() => this.setNotice(true, 'Товар удалён из магазина.'))
          .catch((err) => this.setNotice(false, String(err)));
      } else if (action === 'cancel-kit') {
        this.editingKitId = null;
        this.render();
      }
    });

    this.rootEl.addEventListener('change', (e) => {
      const target = e.target as HTMLSelectElement | HTMLInputElement | null;
      if (!target) return;

      if (target.dataset.orderStatusId) {
        const orderId = target.dataset.orderStatusId;
        const status = target.value as OrderStatus;
        void this.store
          .updateOrderStatus(orderId, status)
          .then(() => this.setNotice(true, `Статус заявки ${orderId} обновлён.`))
          .catch((err) => this.setNotice(false, String(err)));
        return;
      }

      if (target instanceof HTMLInputElement && target.type === 'file' && target.dataset.uploadTarget) {
        const file = target.files?.[0];
        if (!file) return;
        const destInput = this.rootEl.querySelector<HTMLInputElement>(
          `input[name="${target.dataset.uploadTarget}"]`
        );
        void processImageFileForUpload(file)
          .then((dataUrl) => {
            if (destInput) destInput.value = dataUrl;
            this.setNotice(true, 'Изображение сжато и готово к сохранению.');
          })
          .catch((err) =>
            this.setNotice(false, err instanceof Error ? err.message : 'Ошибка загрузки фото.')
          );
      }
    });

    this.rootEl.addEventListener('submit', (e) => {
      const form = e.target as HTMLFormElement | null;
      if (!form) return;
      e.preventDefault();
      const kind = form.dataset.adminForm;
      if (kind === 'login') void this.handleLogin(form);
      else if (kind === 'standings') void this.handleSaveStandings(form);
      else if (kind === 'next-match') void this.handleSaveNextMatch(form);
      else if (kind === 'fixture') void this.handleSaveFixture(form);
      else if (kind === 'player') void this.handleSavePlayer(form);
      else if (kind === 'news') void this.handleSaveNews(form);
      else if (kind === 'kit') void this.handleSaveKit(form);
      else if (kind === 'contacts') void this.handleSaveContacts(form);
    });
  }

  private async handleLogin(form: HTMLFormElement): Promise<void> {
    const fd = new FormData(form);
    const email = String(fd.get('email') ?? '').trim();
    const passcode = String(fd.get('passcode') ?? '').trim();
    try {
      await this.store.loginAdmin(email, passcode);
      this.notice = {ok: true, text: 'Добро пожаловать в Админ-панель ФК «Белшина».'};
      this.render();
    } catch (err) {
      this.setNotice(false, err instanceof Error ? err.message : 'Ошибка входа.');
    }
  }

  private async handleSaveStandings(form: HTMLFormElement): Promise<void> {
    const fd = new FormData(form);
    const seasonLabel = String(fd.get('seasonLabel') ?? '').trim();
    const roundLabel = String(fd.get('roundLabel') ?? '').trim();
    const autoSyncEnabled = fd.get('autoSyncEnabled') === 'on';

    const rows: LeagueStandingRow[] = [];
    const trList = form.querySelectorAll<HTMLTableRowElement>('tbody tr[data-row-idx]');
    trList.forEach((tr) => {
      const idx = Number(tr.dataset.rowIdx);
      const base = this.store.standings[idx];
      if (!base) return;
      const getVal = (name: string) =>
        tr.querySelector<HTMLInputElement | HTMLSelectElement>(`[data-col="${name}"]`)?.value ?? '';
      rows.push({
        ...base,
        position: Number(getVal('position')) || idx + 1,
        team: getVal('team').trim() || base.team,
        city: getVal('city').trim() || base.city,
        played: Number(getVal('played')) || 0,
        won: Number(getVal('won')) || 0,
        drawn: Number(getVal('drawn')) || 0,
        lost: Number(getVal('lost')) || 0,
        goalsFor: Number(getVal('goalsFor')) || 0,
        goalsAgainst: Number(getVal('goalsAgainst')) || 0,
        points: Number(getVal('points')) || 0,
        zone: (getVal('zone') as StandingZone) || base.zone,
        isBelshina: /белшин/i.test(getVal('team')) || base.clubId === 'belshina',
      });
    });

    try {
      await this.store.saveStandingsManual(rows, {seasonLabel, roundLabel, autoSyncEnabled});
      this.setNotice(true, 'Турнирная таблица сохранена.');
    } catch (err) {
      this.setNotice(false, err instanceof Error ? err.message : 'Ошибка сохранения.');
    }
  }

  private async handleSaveNextMatch(form: HTMLFormElement): Promise<void> {
    const fd = new FormData(form);
    const status = String(fd.get('status') ?? 'finished') === 'upcoming' ? 'upcoming' : 'finished';
    const homeScoreRaw = String(fd.get('homeScore') ?? '').trim();
    const awayScoreRaw = String(fd.get('awayScore') ?? '').trim();
    try {
      await this.store.saveNextMatch({
        tournament: String(fd.get('tournament') ?? '').trim(),
        round: String(fd.get('round') ?? '').trim(),
        homeTeam: String(fd.get('homeTeam') ?? '').trim(),
        awayTeam: String(fd.get('awayTeam') ?? '').trim(),
        venue: String(fd.get('venue') ?? '').trim(),
        dateLabel: String(fd.get('dateLabel') ?? '').trim(),
        timeLabel: String(fd.get('timeLabel') ?? '').trim(),
        status,
        homeScore: status === 'finished' && homeScoreRaw !== '' ? Number(homeScoreRaw) : undefined,
        awayScore: status === 'finished' && awayScoreRaw !== '' ? Number(awayScoreRaw) : undefined,
        summaryNote: String(fd.get('summaryNote') ?? '').trim(),
      });
      this.setNotice(true, 'Главный матч обновлён.');
    } catch (err) {
      this.setNotice(false, err instanceof Error ? err.message : 'Ошибка сохранения.');
    }
  }

  private async handleSaveFixture(form: HTMLFormElement): Promise<void> {
    const fd = new FormData(form);
    const status = String(fd.get('status') ?? 'finished') === 'upcoming' ? 'upcoming' : 'finished';
    const homeScoreRaw = String(fd.get('homeScore') ?? '').trim();
    const awayScoreRaw = String(fd.get('awayScore') ?? '').trim();
    const fixture: MatchFixture = {
      id: this.editingFixtureId ?? '',
      tournament: String(fd.get('tournament') ?? 'Высшая лига Беларуси 2026').trim(),
      round: String(fd.get('round') ?? '').trim(),
      dateLabel: String(fd.get('dateLabel') ?? '').trim(),
      timeLabel: String(fd.get('timeLabel') ?? '14:00').trim(),
      homeTeam: String(fd.get('homeTeam') ?? '').trim(),
      awayTeam: String(fd.get('awayTeam') ?? '').trim(),
      venue: String(fd.get('venue') ?? '').trim(),
      status,
      homeScore: status === 'finished' && homeScoreRaw !== '' ? Number(homeScoreRaw) : undefined,
      awayScore: status === 'finished' && awayScoreRaw !== '' ? Number(awayScoreRaw) : undefined,
      note: String(fd.get('note') ?? '').trim(),
      sortOrder: Number(fd.get('sortOrder')) || 1,
    };
    try {
      await this.store.upsertFixture(fixture);
      this.editingFixtureId = null;
      this.setNotice(true, 'Матч сохранён в календаре.');
    } catch (err) {
      this.setNotice(false, err instanceof Error ? err.message : 'Ошибка сохранения матча.');
    }
  }

  private async handleSavePlayer(form: HTMLFormElement): Promise<void> {
    const fd = new FormData(form);
    const lastName = String(fd.get('lastName') ?? '').trim();
    const firstName = String(fd.get('firstName') ?? '').trim();
    const player: PlayerData = {
      id: this.editingPlayerId ?? '',
      lastName,
      firstName,
      fullName: `${lastName} ${firstName}`.trim(),
      number: String(fd.get('number') ?? '00').trim(),
      role: (String(fd.get('role') ?? 'Защитник') as PlayerRole) || 'Защитник',
      birthDate: String(fd.get('birthDate') ?? '').trim(),
      nationality: String(fd.get('nationality') ?? 'Беларусь').trim(),
      photoSrc: String(fd.get('photoSrc') ?? '').trim(),
      sortOrder: Number(fd.get('sortOrder')) || this.store.players.length + 1,
    };
    try {
      await this.store.upsertPlayer(player);
      this.editingPlayerId = null;
      this.setNotice(true, `Игрок ${player.fullName} сохранён.`);
    } catch (err) {
      this.setNotice(false, err instanceof Error ? err.message : 'Ошибка сохранения игрока.');
    }
  }

  private async handleSaveNews(form: HTMLFormElement): Promise<void> {
    const fd = new FormData(form);
    const bodyText = String(fd.get('body') ?? '').trim();
    const article: NewsArticle = {
      id: this.editingNewsId ?? '',
      category: (String(fd.get('category') ?? 'club') as NewsArticle['category']) || 'club',
      date: String(fd.get('date') ?? '').trim(),
      title: String(fd.get('title') ?? '').trim(),
      summary: String(fd.get('summary') ?? '').trim(),
      body: bodyText
        .split(/\n+/)
        .map((s) => s.trim())
        .filter(Boolean),
      photoSrc: String(fd.get('photoSrc') ?? '').trim() || undefined,
      sourceUrl: String(fd.get('sourceUrl') ?? '').trim() || undefined,
      sortOrder: Number(fd.get('sortOrder')) || 1,
    };
    try {
      await this.store.upsertNews(article);
      this.editingNewsId = null;
      this.setNotice(true, 'Новость опубликована.');
    } catch (err) {
      this.setNotice(false, err instanceof Error ? err.message : 'Ошибка публикации новости.');
    }
  }

  private async handleSaveKit(form: HTMLFormElement): Promise<void> {
    const fd = new FormData(form);
    const sizesStr = String(fd.get('sizes') ?? 'S, M, L, XL').trim();
    const kit: StoreKitItem = {
      id: this.editingKitId ?? '',
      name: String(fd.get('name') ?? '').trim(),
      shortTitle: String(fd.get('shortTitle') ?? '').trim(),
      kitType: (String(fd.get('kitType') ?? 'home') as KitType) || 'home',
      priceByn: Number(fd.get('priceByn')) || 125,
      description: String(fd.get('description') ?? '').trim(),
      sizes: sizesStr
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      imageSrc: String(fd.get('imageSrc') ?? '').trim(),
      inStock: fd.get('inStock') === 'on',
      sortOrder: Number(fd.get('sortOrder')) || 1,
    };
    try {
      await this.store.upsertKit(kit);
      this.editingKitId = null;
      this.setNotice(true, 'Товар магазина сохранён.');
    } catch (err) {
      this.setNotice(false, err instanceof Error ? err.message : 'Ошибка сохранения товара.');
    }
  }

  private async handleSaveContacts(form: HTMLFormElement): Promise<void> {
    const fd = new FormData(form);
    try {
      await this.store.saveContacts({
        stadiumName: String(fd.get('stadiumName') ?? '').trim(),
        stadiumAddress: String(fd.get('stadiumAddress') ?? '').trim(),
        capacity: String(fd.get('capacity') ?? '').trim(),
        phone: String(fd.get('phone') ?? '').trim(),
        email: String(fd.get('email') ?? '').trim(),
        shopAddress: String(fd.get('shopAddress') ?? '').trim(),
        shopSchedule: String(fd.get('shopSchedule') ?? '').trim(),
      });
      this.setNotice(true, 'Контакты клуба сохранены.');
    } catch (err) {
      this.setNotice(false, err instanceof Error ? err.message : 'Ошибка сохранения контактов.');
    }
  }

  public render(): void {
    const noticeHtml = this.notice
      ? `<div class="inline-notice ${this.notice.ok ? 'is-ok' : 'is-err'}">${esc(this.notice.text)}</div>`
      : '';

    if (!this.store.isAdmin) {
      this.rootEl.innerHTML = `
        <div class="admin-auth-box">
          <div class="section-kicker">Закрытый раздел управления</div>
          <h2>Админ-панель ФК «Белшина»</h2>
          <p>Войдите для редактирования турнирной таблицы, матч-центра, состава с фото, новостей и заявок клубного магазина.</p>
          ${noticeHtml}
          <form class="admin-form" data-admin-form="login">
            <div class="form-row">
              <label for="admin-login-email">E-mail администратора</label>
              <input id="admin-login-email" name="email" type="email" required value="feschaaa@gmail.com" />
            </div>
            <div class="form-row">
              <label for="admin-login-pass">Код доступа (по умолчанию: belshina1976)</label>
              <input id="admin-login-pass" name="passcode" type="text" required placeholder="belshina1976" />
            </div>
            <button type="submit" class="btn-primary">Войти в Админ-панель</button>
          </form>
        </div>
      `;
      return;
    }

    const tabs: Array<{id: AdminTab; label: string}> = [
      {id: 'standings', label: 'Турнирная таблица'},
      {id: 'matches', label: 'Матч-центр'},
      {id: 'squad', label: 'Состав'},
      {id: 'news', label: 'Новости'},
      {id: 'store', label: 'Магазин'},
      {id: 'club', label: 'Клуб'},
    ];

    this.rootEl.innerHTML = `
      <div class="admin-shell">
        <div class="admin-header-bar">
          <div>
            <div class="admin-user-meta">Администратор · ${esc(this.store.adminEmail || 'fcbelshina')}</div>
            <h2 class="admin-heading">Управление порталом ФК «Белшина»</h2>
          </div>
          <div class="admin-actions-inline">
            <button type="button" class="btn-outline" data-admin-action="logout">Выйти</button>
          </div>
        </div>

        <div class="admin-tabs">
          ${tabs
            .map(
              (t) => `
                <button
                  type="button"
                  class="admin-tab-btn ${this.activeTab === t.id ? 'is-active' : ''}"
                  data-admin-tab="${t.id}"
                >
                  ${esc(t.label)}
                </button>
              `
            )
            .join('')}
        </div>

        ${noticeHtml}
        ${this.renderActiveTabContent()}
      </div>
    `;
  }

  private renderActiveTabContent(): string {
    switch (this.activeTab) {
      case 'standings':
        return this.renderStandingsTab();
      case 'matches':
        return this.renderMatchesTab();
      case 'squad':
        return this.renderSquadTab();
      case 'news':
        return this.renderNewsTab();
      case 'store':
        return this.renderStoreTab();
      case 'club':
        return this.renderClubTab();
    }
  }

  private renderStandingsTab(): string {
    const meta = this.store.standingsMeta;
    const rowsHtml = this.store.standings
      .map(
        (r, i) => `
          <tr data-row-idx="${i}" class="${r.isBelshina ? 'is-belshina-row' : ''}">
            <td><input class="num-input" data-col="position" type="number" value="${r.position}" /></td>
            <td><input class="text-input" data-col="team" type="text" value="${esc(r.team)}" /></td>
            <td><input class="text-input city-input" data-col="city" type="text" value="${esc(r.city)}" /></td>
            <td><input class="num-input" data-col="played" type="number" value="${r.played}" /></td>
            <td><input class="num-input" data-col="won" type="number" value="${r.won}" /></td>
            <td><input class="num-input" data-col="drawn" type="number" value="${r.drawn}" /></td>
            <td><input class="num-input" data-col="lost" type="number" value="${r.lost}" /></td>
            <td><input class="num-input" data-col="goalsFor" type="number" value="${r.goalsFor}" /></td>
            <td><input class="num-input" data-col="goalsAgainst" type="number" value="${r.goalsAgainst}" /></td>
            <td><input class="num-input pts-input" data-col="points" type="number" value="${r.points}" /></td>
            <td>
              <select class="order-status-select" data-col="zone">
                <option value="champions" ${r.zone === 'champions' ? 'selected' : ''}>ЛЧ (1)</option>
                <option value="europe" ${r.zone === 'europe' ? 'selected' : ''}>Евро (2-3)</option>
                <option value="mid" ${r.zone === 'mid' ? 'selected' : ''}>Лига</option>
                <option value="playoff" ${r.zone === 'playoff' ? 'selected' : ''}>Стыки (14)</option>
                <option value="relegation" ${r.zone === 'relegation' ? 'selected' : ''}>Вылет (15-16)</option>
              </select>
            </td>
          </tr>
        `
      )
      .join('');

    return `
      <div class="admin-card">
        <div class="admin-card-head">
          <div>
            <h3>Турнирная таблица Высшей лиги</h3>
            <p class="admin-sub">Автоматическое обновление с Google (${esc(meta.sourceUrl)}) + ручная корректировка.</p>
          </div>
          <div class="admin-actions-inline">
            <button
              type="button"
              class="btn-primary"
              data-admin-action="sync-standings"
              ${this.store.isSyncingStandings ? 'disabled' : ''}
            >
              ${this.store.isSyncingStandings ? 'Синхронизация…' : 'Синхронизировать с Google'}
            </button>
          </div>
        </div>
        <form class="admin-form" data-admin-form="standings">
          <div class="admin-grid-3">
            <div class="form-row">
              <label>Сезон</label>
              <input name="seasonLabel" type="text" value="${esc(meta.seasonLabel)}" />
            </div>
            <div class="form-row">
              <label>Подпись тура</label>
              <input name="roundLabel" type="text" value="${esc(meta.roundLabel)}" />
            </div>
            <div class="form-row form-checkbox-row">
              <label>
                <input name="autoSyncEnabled" type="checkbox" ${meta.autoSyncEnabled ? 'checked' : ''} />
                Автообновление при изменениях
              </label>
            </div>
          </div>
          <div class="admin-table-wrap">
            <table class="admin-edit-table">
              <thead>
                <tr>
                  <th>М</th><th>Команда</th><th>Город</th><th>И</th><th>В</th><th>Н</th><th>П</th><th>З</th><th>Пр</th><th>О</th><th>Зона</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
          <div class="admin-form-footer">
            <button type="submit" class="btn-primary">Сохранить таблицу</button>
          </div>
        </form>
      </div>
    `;
  }

  private renderMatchesTab(): string {
    const m = this.store.nextMatch;
    const editingFix = this.editingFixtureId
      ? this.store.fixtures.find((f) => f.id === this.editingFixtureId)
      : null;

    const listHtml = this.store.fixtures
      .map(
        (f) => `
          <div class="admin-item-row">
            <div>
              <strong>${esc(f.round)} · ${esc(f.homeTeam)} — ${esc(f.awayTeam)}</strong>
              <div class="admin-item-meta">${esc(f.dateLabel)} ${esc(f.timeLabel)} · ${esc(f.venue)} · ${f.status === 'finished' ? `Счёт ${f.homeScore ?? 0}:${f.awayScore ?? 0}` : 'Ожидается'}</div>
            </div>
            <div class="admin-actions-inline">
              <button type="button" class="btn-outline" data-admin-action="edit-fixture" data-id="${esc(f.id)}">Изменить</button>
              <button type="button" class="btn-text-danger" data-admin-action="delete-fixture" data-id="${esc(f.id)}">Удалить</button>
            </div>
          </div>
        `
      )
      .join('');

    return `
      <div class="admin-card">
        <div class="admin-card-head">
          <div>
            <h3>Главный матч (карточка матч-центра)</h3>
            <p class="admin-sub">Отображается в верхней части блока «Матч-центр».</p>
          </div>
          <button
            type="button"
            class="btn-primary"
            data-admin-action="sync-matches"
            ${this.store.isSyncingMatchCenter ? 'disabled' : ''}
          >
            ${this.store.isSyncingMatchCenter ? 'Загрузка…' : 'Синхронизировать матчи с Google'}
          </button>
        </div>
        <form class="admin-form" data-admin-form="next-match">
          <div class="admin-grid-3">
            <div class="form-row"><label>Турнир</label><input name="tournament" type="text" value="${esc(m.tournament)}" /></div>
            <div class="form-row"><label>Тур</label><input name="round" type="text" value="${esc(m.round)}" /></div>
            <div class="form-row">
              <label>Статус</label>
              <select name="status">
                <option value="finished" ${m.status === 'finished' ? 'selected' : ''}>Завершён</option>
                <option value="upcoming" ${m.status === 'upcoming' ? 'selected' : ''}>Ближайший</option>
              </select>
            </div>
          </div>
          <div class="admin-grid-3">
            <div class="form-row"><label>Хозяева</label><input name="homeTeam" type="text" value="${esc(m.homeTeam)}" /></div>
            <div class="form-row"><label>Гости</label><input name="awayTeam" type="text" value="${esc(m.awayTeam)}" /></div>
            <div class="form-row">
              <label>Счёт (Хозяева : Гости)</label>
              <div class="admin-score-pair">
                <input name="homeScore" type="number" value="${m.homeScore ?? ''}" placeholder="0" />
                <input name="awayScore" type="number" value="${m.awayScore ?? ''}" placeholder="0" />
              </div>
            </div>
          </div>
          <div class="admin-grid-3">
            <div class="form-row"><label>Дата</label><input name="dateLabel" type="text" value="${esc(m.dateLabel)}" /></div>
            <div class="form-row"><label>Время</label><input name="timeLabel" type="text" value="${esc(m.timeLabel)}" /></div>
            <div class="form-row"><label>Стадион</label><input name="venue" type="text" value="${esc(m.venue)}" /></div>
          </div>
          <div class="form-row"><label>Примечание</label><input name="summaryNote" type="text" value="${esc(m.summaryNote ?? '')}" /></div>
          <button type="submit" class="btn-primary">Сохранить главный матч</button>
        </form>
      </div>

      <div class="admin-card">
        <h3>${editingFix ? 'Редактировать матч календаря' : 'Добавить матч в календарь'}</h3>
        <form class="admin-form" data-admin-form="fixture">
          <div class="admin-grid-3">
            <div class="form-row"><label>Тур</label><input name="round" type="text" required value="${esc(editingFix?.round ?? '')}" placeholder="30-й тур" /></div>
            <div class="form-row"><label>Дата</label><input name="dateLabel" type="text" required value="${esc(editingFix?.dateLabel ?? '')}" placeholder="28.11.2026" /></div>
            <div class="form-row"><label>Время</label><input name="timeLabel" type="text" value="${esc(editingFix?.timeLabel ?? '14:00')}" /></div>
          </div>
          <div class="admin-grid-3">
            <div class="form-row"><label>Хозяева</label><input name="homeTeam" type="text" required value="${esc(editingFix?.homeTeam ?? 'Белшина')}" /></div>
            <div class="form-row"><label>Гости</label><input name="awayTeam" type="text" required value="${esc(editingFix?.awayTeam ?? '')}" /></div>
            <div class="form-row">
              <label>Статус</label>
              <select name="status">
                <option value="finished" ${(editingFix?.status ?? 'finished') === 'finished' ? 'selected' : ''}>Сыгран</option>
                <option value="upcoming" ${editingFix?.status === 'upcoming' ? 'selected' : ''}>Ближайший</option>
              </select>
            </div>
          </div>
          <div class="admin-grid-3">
            <div class="form-row"><label>Стадион</label><input name="venue" type="text" value="${esc(editingFix?.venue ?? 'Стадион «Спартак», Бобруйск')}" /></div>
            <div class="form-row">
              <label>Счёт</label>
              <div class="admin-score-pair">
                <input name="homeScore" type="number" value="${editingFix?.homeScore ?? ''}" placeholder="0" />
                <input name="awayScore" type="number" value="${editingFix?.awayScore ?? ''}" placeholder="0" />
              </div>
            </div>
            <div class="form-row"><label>Порядок</label><input name="sortOrder" type="number" value="${editingFix?.sortOrder ?? 1}" /></div>
          </div>
          <div class="form-row"><label>Заметка</label><input name="note" type="text" value="${esc(editingFix?.note ?? '')}" /></div>
          <div class="admin-actions-inline">
            <button type="submit" class="btn-primary">${editingFix ? 'Обновить матч' : 'Добавить матч'}</button>
            ${editingFix ? `<button type="button" class="btn-outline" data-admin-action="cancel-fixture">Отмена</button>` : ''}
          </div>
        </form>
        <div class="admin-items-list">${listHtml}</div>
      </div>
    `;
  }

  private renderSquadTab(): string {
    const p = this.editingPlayerId
      ? this.store.players.find((pl) => pl.id === this.editingPlayerId)
      : null;

    const listHtml = this.store.players
      .map(
        (pl) => `
          <div class="admin-item-row">
            <div>
              <strong>№ ${esc(pl.number)} · ${esc(pl.fullName)}</strong>
              <div class="admin-item-meta">${esc(pl.role)} · Род. ${esc(pl.birthDate)} · ${esc(pl.nationality || 'Беларусь')} · ${pl.photoSrc ? 'Фото загружено' : 'Без фото'}</div>
            </div>
            <div class="admin-actions-inline">
              <button type="button" class="btn-outline" data-admin-action="edit-player" data-id="${esc(pl.id)}">Изменить</button>
              <button type="button" class="btn-text-danger" data-admin-action="delete-player" data-id="${esc(pl.id)}">Удалить</button>
            </div>
          </div>
        `
      )
      .join('');

    return `
      <div class="admin-card">
        <h3>${p ? `Редактировать игрока: ${esc(p.fullName)}` : 'Добавить игрока в состав'}</h3>
        <form class="admin-form" data-admin-form="player">
          <div class="admin-grid-3">
            <div class="form-row"><label>Фамилия</label><input name="lastName" type="text" required value="${esc(p?.lastName ?? '')}" /></div>
            <div class="form-row"><label>Имя</label><input name="firstName" type="text" required value="${esc(p?.firstName ?? '')}" /></div>
            <div class="form-row"><label>Номер</label><input name="number" type="text" required value="${esc(p?.number ?? '')}" placeholder="17" /></div>
          </div>
          <div class="admin-grid-3">
            <div class="form-row">
              <label>Амплуа</label>
              <select name="role">
                ${(['Вратарь', 'Защитник', 'Полузащитник', 'Нападающий'] as PlayerRole[])
                  .map((r) => `<option value="${r}" ${p?.role === r ? 'selected' : ''}>${r}</option>`)
                  .join('')}
              </select>
            </div>
            <div class="form-row"><label>Дата рождения</label><input name="birthDate" type="text" required value="${esc(p?.birthDate ?? '')}" placeholder="11.06.2008" /></div>
            <div class="form-row"><label>Гражданство</label><input name="nationality" type="text" value="${esc(p?.nationality ?? 'Беларусь')}" /></div>
          </div>
          <div class="admin-grid-2">
            <div class="form-row"><label>URL фото или Data URL</label><input name="photoSrc" type="text" value="${esc(p?.photoSrc ?? '')}" /></div>
            <div class="form-row"><label>Загрузить файл фото</label><input type="file" accept="image/*" data-upload-target="photoSrc" /></div>
          </div>
          <div class="form-row"><label>Порядок в карусели</label><input name="sortOrder" type="number" value="${p?.sortOrder ?? this.store.players.length + 1}" /></div>
          <div class="admin-actions-inline">
            <button type="submit" class="btn-primary">${p ? 'Сохранить изменения' : 'Добавить игрока'}</button>
            ${p ? `<button type="button" class="btn-outline" data-admin-action="cancel-player">Отмена</button>` : ''}
          </div>
        </form>
        <div class="admin-items-list">${listHtml}</div>
      </div>
    `;
  }

  private renderNewsTab(): string {
    const n = this.editingNewsId
      ? this.store.news.find((item) => item.id === this.editingNewsId)
      : null;

    const listHtml = this.store.news
      .map(
        (item) => `
          <div class="admin-item-row">
            <div>
              <strong>${esc(item.title)}</strong>
              <div class="admin-item-meta">${esc(item.date)} · ${esc(item.category)}</div>
            </div>
            <div class="admin-actions-inline">
              <button type="button" class="btn-outline" data-admin-action="edit-news" data-id="${esc(item.id)}">Изменить</button>
              <button type="button" class="btn-text-danger" data-admin-action="delete-news" data-id="${esc(item.id)}">Удалить</button>
            </div>
          </div>
        `
      )
      .join('');

    return `
      <div class="admin-card">
        <h3>${n ? 'Редактировать новость' : 'Добавить новость'}</h3>
        <form class="admin-form" data-admin-form="news">
          <div class="admin-grid-3">
            <div class="form-row">
              <label>Категория</label>
              <select name="category">
                <option value="club" ${(n?.category ?? 'club') === 'club' ? 'selected' : ''}>Клуб</option>
                <option value="matches" ${n?.category === 'matches' ? 'selected' : ''}>Матчи</option>
                <option value="women" ${n?.category === 'women' ? 'selected' : ''}>Женская команда</option>
              </select>
            </div>
            <div class="form-row"><label>Дата</label><input name="date" type="text" required value="${esc(n?.date ?? new Date().toLocaleDateString('ru-RU'))}" /></div>
            <div class="form-row"><label>Порядок</label><input name="sortOrder" type="number" value="${n?.sortOrder ?? 1}" /></div>
          </div>
          <div class="form-row"><label>Заголовок</label><input name="title" type="text" required value="${esc(n?.title ?? '')}" /></div>
          <div class="form-row"><label>Краткий лид</label><input name="summary" type="text" required value="${esc(n?.summary ?? '')}" /></div>
          <div class="form-row"><label>Текст новости (абзацы через Enter)</label><textarea name="body" rows="5" required>${esc((n?.body ?? []).join('\n\n'))}</textarea></div>
          <div class="admin-grid-2">
            <div class="form-row"><label>URL изображения</label><input name="photoSrc" type="text" value="${esc(n?.photoSrc ?? '')}" /></div>
            <div class="form-row"><label>Загрузить фото</label><input type="file" accept="image/*" data-upload-target="photoSrc" /></div>
          </div>
          <div class="form-row"><label>Ссылка на первоисточник (fcbelshina.by)</label><input name="sourceUrl" type="text" value="${esc(n?.sourceUrl ?? '')}" /></div>
          <div class="admin-actions-inline">
            <button type="submit" class="btn-primary">${n ? 'Сохранить новость' : 'Опубликовать новость'}</button>
            ${n ? `<button type="button" class="btn-outline" data-admin-action="cancel-news">Отмена</button>` : ''}
          </div>
        </form>
        <div class="admin-items-list">${listHtml}</div>
      </div>
    `;
  }

  private renderStoreTab(): string {
    const k = this.editingKitId
      ? this.store.storeKits.find((item) => item.id === this.editingKitId)
      : null;

    const kitsHtml = this.store.storeKits
      .map(
        (item) => `
          <div class="admin-item-row">
            <div>
              <strong>${esc(item.name)}</strong>
              <div class="admin-item-meta">${item.priceByn} BYN · Размеры: ${esc(item.sizes.join(', '))}</div>
            </div>
            <div class="admin-actions-inline">
              <button type="button" class="btn-outline" data-admin-action="edit-kit" data-id="${esc(item.id)}">Изменить</button>
              <button type="button" class="btn-text-danger" data-admin-action="delete-kit" data-id="${esc(item.id)}">Удалить</button>
            </div>
          </div>
        `
      )
      .join('');

    const ordersHtml =
      this.store.allOrders.length === 0
        ? `<div class="empty-state-box">Заявок из магазина пока нет.</div>`
        : this.store.allOrders
            .map(
              (o) => `
                <div class="admin-item-row">
                  <div>
                    <strong>${esc(o.id)} · ${esc(o.customerName)} (${esc(o.phone)})</strong>
                    <div class="admin-item-meta">
                      ${o.items.map((it) => `${esc(it.name)} [${esc(it.size)}] × ${it.qty}`).join(', ')} · <strong>${o.totalByn} BYN</strong>
                      ${o.comment ? ` · ${esc(o.comment)}` : ''}
                    </div>
                  </div>
                  <select class="order-status-select" data-order-status-id="${esc(o.id)}">
                    ${(Object.keys(ORDER_STATUS_LABELS) as OrderStatus[])
                      .map(
                        (st) =>
                          `<option value="${st}" ${o.status === st ? 'selected' : ''}>${esc(ORDER_STATUS_LABELS[st])}</option>`
                      )
                      .join('')}
                  </select>
                </div>
              `
            )
            .join('');

    return `
      <div class="admin-card">
        <h3>${k ? 'Редактировать комплект формы' : 'Добавить товар в магазин'}</h3>
        <form class="admin-form" data-admin-form="kit">
          <div class="admin-grid-3">
            <div class="form-row"><label>Название</label><input name="name" type="text" required value="${esc(k?.name ?? '')}" /></div>
            <div class="form-row"><label>Короткое название</label><input name="shortTitle" type="text" value="${esc(k?.shortTitle ?? '')}" /></div>
            <div class="form-row"><label>Цена (BYN)</label><input name="priceByn" type="number" required value="${k?.priceByn ?? 125}" /></div>
          </div>
          <div class="admin-grid-3">
            <div class="form-row">
              <label>Тип комплекта</label>
              <select name="kitType">
                <option value="home" ${(k?.kitType ?? 'home') === 'home' ? 'selected' : ''}>Домашняя</option>
                <option value="away" ${k?.kitType === 'away' ? 'selected' : ''}>Выездная</option>
                <option value="third" ${k?.kitType === 'third' ? 'selected' : ''}>Третья</option>
                <option value="merch" ${k?.kitType === 'merch' ? 'selected' : ''}>Атрибутика</option>
              </select>
            </div>
            <div class="form-row"><label>Размеры (через запятую)</label><input name="sizes" type="text" value="${esc((k?.sizes ?? ['S', 'M', 'L', 'XL']).join(', '))}" /></div>
            <div class="form-row form-checkbox-row">
              <label><input name="inStock" type="checkbox" ${k?.inStock ?? true ? 'checked' : ''} /> В наличии</label>
            </div>
          </div>
          <div class="form-row"><label>Описание</label><textarea name="description" rows="2">${esc(k?.description ?? '')}</textarea></div>
          <div class="admin-grid-2">
            <div class="form-row"><label>URL изображения</label><input name="imageSrc" type="text" value="${esc(k?.imageSrc ?? '')}" /></div>
            <div class="form-row"><label>Загрузить изображение</label><input type="file" accept="image/*" data-upload-target="imageSrc" /></div>
          </div>
          <div class="admin-actions-inline">
            <button type="submit" class="btn-primary">${k ? 'Сохранить товар' : 'Добавить товар'}</button>
            ${k ? `<button type="button" class="btn-outline" data-admin-action="cancel-kit">Отмена</button>` : ''}
          </div>
        </form>
        <div class="admin-items-list">${kitsHtml}</div>
      </div>

      <div class="admin-card">
        <h3>Заявки магазина (${this.store.allOrders.length})</h3>
        <div class="admin-items-list">${ordersHtml}</div>
      </div>
    `;
  }

  private renderClubTab(): string {
    const c = this.store.contacts;
    return `
      <div class="admin-card">
        <h3>Контакты клуба и точки продаж</h3>
        <form class="admin-form" data-admin-form="contacts">
          <div class="admin-grid-3">
            <div class="form-row"><label>Стадион</label><input name="stadiumName" type="text" value="${esc(c.stadiumName)}" /></div>
            <div class="form-row"><label>Адрес стадиона</label><input name="stadiumAddress" type="text" value="${esc(c.stadiumAddress)}" /></div>
            <div class="form-row"><label>Вместимость</label><input name="capacity" type="text" value="${esc(c.capacity)}" /></div>
          </div>
          <div class="admin-grid-2">
            <div class="form-row"><label>Телефон</label><input name="phone" type="text" value="${esc(c.phone)}" /></div>
            <div class="form-row"><label>E-mail</label><input name="email" type="email" value="${esc(c.email)}" /></div>
          </div>
          <div class="admin-grid-2">
            <div class="form-row"><label>Адрес магазина атрибутики</label><input name="shopAddress" type="text" value="${esc(c.shopAddress)}" /></div>
            <div class="form-row"><label>График работы</label><input name="shopSchedule" type="text" value="${esc(c.shopSchedule)}" /></div>
          </div>
          <button type="submit" class="btn-primary">Сохранить контакты</button>
        </form>
      </div>
    `;
  }
}

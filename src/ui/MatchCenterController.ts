import {GOOGLE_STANDINGS_URL} from '../data/matchCenterData.ts';
import type {SiteContentStore} from '../services/siteContentStore.ts';
import {getClubCrestSvg} from '../utils/clubAssets.ts';
import {esc, safeHttpUrl} from '../utils/sanitize.ts';

type CalendarFilter = 'all' | 'finished' | 'upcoming';

/**
 * Renders the Match Center section:
 * - Hero Match Card (Next or Final Match)
 * - Auto-Updating 16-Team Belarus Premier League Standings Table synced with Google link
 * - Belshina Match Calendar with filter tabs
 */
export class MatchCenterController {
  private readonly store: SiteContentStore;
  private readonly nextMatchEl: HTMLElement;
  private readonly standingsSubmetaEl: HTMLElement;
  private readonly standingsSyncBarEl: HTMLElement;
  private readonly standingsTbodyEl: HTMLElement;
  private readonly standingsSourcesEl: HTMLElement;
  private readonly calendarListEl: HTMLElement;
  private readonly calendarFilterBtns: NodeListOf<HTMLButtonElement>;

  private belshinaCrestUrl = '';
  private calendarFilter: CalendarFilter = 'all';
  private manualChecking = false;

  constructor(store: SiteContentStore, belshinaCrestUrl: string) {
    this.store = store;
    this.belshinaCrestUrl = belshinaCrestUrl;

    this.nextMatchEl = document.getElementById('next-match-card')!;
    this.standingsSubmetaEl = document.getElementById('standings-submeta')!;
    this.standingsSyncBarEl = document.getElementById('standings-sync-bar')!;
    this.standingsTbodyEl = document.getElementById('standings-tbody')!;
    this.standingsSourcesEl = document.getElementById('standings-sources')!;
    this.calendarListEl = document.getElementById('calendar-list')!;
    this.calendarFilterBtns = document.querySelectorAll<HTMLButtonElement>('[data-calendar-filter]');

    this.bindEvents();
    this.renderAll();
  }

  public setBelshinaCrestUrl(url: string): void {
    this.belshinaCrestUrl = url;
    this.renderStandings();
  }

  private bindEvents(): void {
    this.calendarFilterBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextFilter = (btn.dataset.calendarFilter as CalendarFilter) || 'all';
        this.calendarFilter = nextFilter;
        this.calendarFilterBtns.forEach((b) =>
          b.classList.toggle('is-active', b.dataset.calendarFilter === nextFilter)
        );
        this.renderCalendar();
      });
    });

    this.standingsSyncBarEl.addEventListener('click', (e) => {
      const target = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>(
        '[data-action="check-live-sync"]'
      );
      if (!target || this.manualChecking) return;
      this.manualChecking = true;
      this.renderStandings();
      void this.store
        .autoRefreshStandingsAndMatches(true)
        .finally(() => {
          this.manualChecking = false;
          this.renderAll();
        });
    });
  }

  public renderAll(): void {
    this.renderNextMatch();
    this.renderStandings();
    this.renderCalendar();
  }

  private renderNextMatch(): void {
    const m = this.store.nextMatch;
    const homeIsBelshina = /белшин/i.test(m.homeTeam);
    const awayIsBelshina = /белшин/i.test(m.awayTeam);
    const scoreMarkup =
      m.status === 'finished' && typeof m.homeScore === 'number' && typeof m.awayScore === 'number'
        ? `${m.homeScore} : ${m.awayScore}`
        : 'VS';
    const statusText =
      m.status === 'finished' ? 'Матч завершён · Итоговый счёт' : 'Ближайший официальный матч';

    this.nextMatchEl.innerHTML = `
      <div class="match-announce-head">
        <span>${esc(m.tournament)}</span>
        <span aria-hidden="true">·</span>
        <span>${esc(m.round)}</span>
      </div>
      <div class="match-announce-grid">
        <div class="match-team-side ${homeIsBelshina ? 'is-belshina' : ''}">
          <span class="team-role">Хозяева</span>
          <h3 class="team-title">${esc(m.homeTeam)}</h3>
        </div>
        <div class="match-center-col">
          <div class="match-score-display">${esc(scoreMarkup)}</div>
          <div class="match-status-caption">${esc(statusText)}</div>
        </div>
        <div class="match-team-side ${awayIsBelshina ? 'is-belshina' : ''}">
          <span class="team-role">Гости</span>
          <h3 class="team-title">${esc(m.awayTeam)}</h3>
        </div>
      </div>
      <div class="match-announce-foot">
        <span class="mono-num">${esc(m.dateLabel)} · ${esc(m.timeLabel)}</span>
        <span aria-hidden="true">·</span>
        <span>${esc(m.venue)}</span>
      </div>
      ${m.summaryNote ? `<p class="match-summary-note">${esc(m.summaryNote)}</p>` : ''}
    `;
  }

  private renderStandings(): void {
    const meta = this.store.standingsMeta;
    const syncedTime = meta.lastSyncedIso
      ? new Date(meta.lastSyncedIso).toLocaleString('ru-RU', {
          day: '2-digit',
          month: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        })
      : 'актуальные данные';

    this.standingsSubmetaEl.textContent = `${meta.seasonLabel} · ${meta.roundLabel}`;

    const sourceHref = safeHttpUrl(meta.sourceUrl || GOOGLE_STANDINGS_URL) || GOOGLE_STANDINGS_URL;
    const liveStatus = this.manualChecking
      ? 'Проверка обновлений по источнику Google…'
      : this.store.autoUpdateToast || `Автообновление активно · Проверено: ${syncedTime}`;

    this.standingsSyncBarEl.innerHTML = `
      <span>
        <strong>Автосинхронизация:</strong> ${esc(liveStatus)} ·
        <a href="${esc(sourceHref)}" target="_blank" rel="noopener noreferrer">Источник таблицы Google</a>
      </span>
      <button type="button" class="btn-outline" data-action="check-live-sync" ${this.manualChecking ? 'disabled' : ''}>
        ${this.manualChecking ? 'Обновляем…' : 'Проверить обновления'}
      </button>
    `;

    this.standingsTbodyEl.innerHTML = this.store.standings
      .map((row) => {
        const zoneClass = `zone-${row.zone}`;
        const belshinaClass = row.isBelshina ? 'is-belshina-row' : '';
        const diff = row.goalsFor - row.goalsAgainst;
        const diffStr = diff > 0 ? `+${diff}` : String(diff);
        const crestHtml = getClubCrestSvg(row.clubId, this.belshinaCrestUrl);

        return `
          <tr class="standings-row ${esc(zoneClass)} ${esc(belshinaClass)}">
            <td class="col-pos mono-num">${row.position}</td>
            <td>
              <div style="display:flex;align-items:center;gap:10px;">
                ${crestHtml}
                <div>
                  <span class="team-name-cell">${esc(row.team)}</span>
                  <span class="team-city-sub">${esc(row.city)}</span>
                </div>
              </div>
            </td>
            <td class="mono-num">${row.played}</td>
            <td class="mono-num">${row.won}</td>
            <td class="mono-num">${row.drawn}</td>
            <td class="mono-num">${row.lost}</td>
            <td class="mono-num">${row.goalsFor}-${row.goalsAgainst} <small style="color:var(--ink-muted)">(${esc(diffStr)})</small></td>
            <td class="col-pts mono-num">${row.points}</td>
          </tr>
        `;
      })
      .join('');

    const links = (meta.sources || [])
      .map((s) => {
        const href = safeHttpUrl(s.url);
        if (!href) return '';
        return `<a class="source-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a>`;
      })
      .filter(Boolean)
      .join(' · ');

    this.standingsSourcesEl.innerHTML = `${esc(meta.sourceNote)}${links ? ` · ${links}` : ''}`;
  }

  private renderCalendar(): void {
    const items = this.store.fixtures.filter((f) => {
      if (this.calendarFilter === 'all') return true;
      return f.status === this.calendarFilter;
    });

    if (items.length === 0) {
      this.calendarListEl.innerHTML = `<div class="empty-state-box">Нет матчей по выбранному фильтру.</div>`;
      return;
    }

    this.calendarListEl.innerHTML = items
      .map((fix) => {
        const homeBel = /белшин/i.test(fix.homeTeam);
        const awayBel = /белшин/i.test(fix.awayTeam);
        const isFinished =
          fix.status === 'finished' &&
          typeof fix.homeScore === 'number' &&
          typeof fix.awayScore === 'number';
        const scoreStr = isFinished ? `${fix.homeScore} : ${fix.awayScore}` : fix.timeLabel || 'VS';

        return `
          <article class="fixture-row">
            <div class="fixture-meta mono-num">
              <span>${esc(fix.round)}</span>
              <span aria-hidden="true">·</span>
              <span>${esc(fix.dateLabel)}</span>
            </div>
            <div class="fixture-matchup">
              <span class="fixture-team ${homeBel ? 'is-belshina' : ''}">${esc(fix.homeTeam)}</span>
              <span class="fixture-score ${isFinished ? '' : 'is-upcoming'}">${esc(scoreStr)}</span>
              <span class="fixture-team ${awayBel ? 'is-belshina' : ''}">${esc(fix.awayTeam)}</span>
            </div>
            <div class="fixture-venue">${esc(fix.venue)}${fix.note ? ` · ${esc(fix.note)}` : ''}</div>
          </article>
        `;
      })
      .join('');
  }
}

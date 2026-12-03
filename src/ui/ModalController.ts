import type {HistoryEra, NewsArticle} from '../data/pagesData.ts';
import {esc, safeHttpUrl, safeImageSrc} from '../utils/sanitize.ts';

const NEWS_CATEGORY_LABELS: Record<NewsArticle['category'], string> = {
  club: 'Новости клуба',
  matches: 'Отчёты о матчах',
  women: 'Женская команда',
};

/**
 * Accessible XSS-safe modal viewer for FC Belshina news articles and historical chapters.
 */
export class ModalController {
  private readonly modalEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private readonly closeBtn: HTMLButtonElement;

  constructor() {
    this.modalEl = document.getElementById('editorial-modal')!;
    this.bodyEl = document.getElementById('editorial-modal-body')!;
    this.closeBtn = document.getElementById('btn-modal-close') as HTMLButtonElement;

    this.closeBtn.addEventListener('click', () => this.close());
    this.modalEl.addEventListener('click', (e) => {
      if (e.target === this.modalEl) this.close();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.modalEl.hidden) this.close();
    });
  }

  public openNews(article: NewsArticle): void {
    const imgSrc = safeImageSrc(article.photoSrc ?? '');
    const catLabel = NEWS_CATEGORY_LABELS[article.category] ?? 'Новости клуба';
    const mediaHtml = imgSrc
      ? `<div class="modal-media"><img src="${esc(imgSrc)}" alt="${esc(article.title)}" referrerpolicy="no-referrer" /></div>`
      : `<div class="empty-photo-frame modal-empty-frame" aria-label="Рамка для фотографии">
           <span class="empty-frame-code">ФОТО · ФК «БЕЛШИНА»</span>
           <span class="empty-frame-hint">${esc(catLabel)} · Фотография загружается через админ-панель</span>
         </div>`;

    const paragraphsHtml = (article.body || [])
      .map((p) => `<p class="modal-paragraph">${esc(p)}</p>`)
      .join('');

    const sourceHref = safeHttpUrl(article.sourceUrl ?? '');
    const sourceHtml = sourceHref
      ? `<p class="modal-paragraph"><a href="${esc(sourceHref)}" target="_blank" rel="noopener noreferrer" class="source-link">Открыть первоисточник на fcbelshina.by →</a></p>`
      : '';

    this.bodyEl.innerHTML = `
      <div class="modal-meta">
        <span>${esc(catLabel)}</span>
        <span aria-hidden="true">·</span>
        <span>${esc(article.date)}</span>
      </div>
      <h2 class="modal-title">${esc(article.title)}</h2>
      <p class="modal-lead">${esc(article.summary)}</p>
      ${mediaHtml}
      <div class="modal-prose">${paragraphsHtml}${sourceHtml}</div>
    `;
    this.show();
  }

  public openEra(era: HistoryEra): void {
    const paragraphsHtml = (era.body || [])
      .map((p) => `<p class="modal-paragraph">${esc(p)}</p>`)
      .join('');

    this.bodyEl.innerHTML = `
      <div class="modal-meta">
        <span>История ФК «Белшина»</span>
        <span aria-hidden="true">·</span>
        <span>${esc(era.years)}</span>
      </div>
      <h2 class="modal-title">${esc(era.title)} — ${esc(era.subtitle)}</h2>
      <p class="modal-lead">${esc(era.summary)}</p>
      <div class="empty-photo-frame modal-empty-frame">
        <span class="empty-frame-code">${esc(era.years)}</span>
        <span class="empty-frame-hint">${esc(era.keyFact)}</span>
      </div>
      <div class="modal-prose">${paragraphsHtml}</div>
    `;
    this.show();
  }

  private show(): void {
    this.modalEl.hidden = false;
    document.body.classList.add('modal-open');
    this.closeBtn.focus();
  }

  public close(): void {
    this.modalEl.hidden = true;
    document.body.classList.remove('modal-open');
  }
}

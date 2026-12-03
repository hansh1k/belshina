import {AmbientStage3D} from './scene/AmbientStage3D.ts';
import {TopLeftEmblem3D} from './scene/TopLeftEmblem3D.ts';
import {SiteContentStore} from './services/siteContentStore.ts';
import {AdminPanelController} from './ui/AdminPanelController.ts';
import {CustomCursor} from './ui/CustomCursor.ts';
import {IntroSplashController} from './ui/IntroSplashController.ts';
import {MatchCenterController} from './ui/MatchCenterController.ts';
import {ModalController} from './ui/ModalController.ts';
import {PagesController} from './ui/PagesController.ts';
import {PlayerCarousel} from './ui/PlayerCarousel.ts';
import {
  bindEditorialHoverEffects,
  initHeroHeadlineLetterFX,
  observeSectionMaskReveals,
  playIntroChoreography,
  setupScrollProgressBar,
} from './ui/animations.ts';
import {
  CUSTOM_BELSHINA_CREST_HD_PATH,
  CUSTOM_STADIUM_BG_PATH,
  FALLBACK_STADIUM_BG_URL,
  resolveImageWithFallback,
  resolveTransparentHdCrest,
} from './utils/clubAssets.ts';

type PageId = 'home' | 'news' | 'history' | 'store' | 'admin';

const VALID_PAGES: PageId[] = ['home', 'news', 'history', 'store', 'admin'];

function parseHashPage(): PageId {
  const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0].toLowerCase();
  if (VALID_PAGES.includes(raw as PageId)) {
    return raw as PageId;
  }
  return 'home';
}

async function bootstrap(): Promise<void> {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  initHeroHeadlineLetterFX();

  // Resolve full-bleed Spartak Bobruisk stadium backdrop with guaranteed fallback
  const stadiumImg = document.getElementById('stadium-backdrop-img') as HTMLImageElement | null;
  if (stadiumImg) {
    void resolveImageWithFallback(CUSTOM_STADIUM_BG_PATH, FALLBACK_STADIUM_BG_URL).then((url) => {
      stadiumImg.src = url;
    });
  }

  // Start ambient 3D particles & top-left 3D Belshina crest
  const stageHost = document.getElementById('stage')!;
  const ambientStage = new AmbientStage3D(stageHost);
  ambientStage.setReducedMotion(prefersReducedMotion);
  stageHost.classList.add('is-live');

  const emblemHost = document.getElementById('brand-emblem-3d')!;
  const topLeftEmblem = new TopLeftEmblem3D(emblemHost, CUSTOM_BELSHINA_CREST_HD_PATH);
  topLeftEmblem.setReducedMotion(prefersReducedMotion);

  // Core state store & UI controllers
  const store = new SiteContentStore();
  const modal = new ModalController();
  const matchCenter = new MatchCenterController(store, CUSTOM_BELSHINA_CREST_HD_PATH);
  const playerCarousel = new PlayerCarousel(store);
  playerCarousel.setReducedMotion(prefersReducedMotion);

  let activePage: PageId = parseHashPage();
  let pagesController!: PagesController;
  let adminController!: AdminPanelController;

  const navigate = (page: PageId, updateHash = true): void => {
    activePage = page;
    if (updateHash) {
      const targetHash = `#/${page}`;
      if (window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }
    }

    document.querySelectorAll<HTMLElement>('.page-view').forEach((view) => {
      view.hidden = view.dataset.page !== page;
    });

    document.querySelectorAll<HTMLElement>('[data-nav-page]').forEach((link) => {
      if (link.classList.contains('nav-link')) {
        link.classList.toggle('is-active', link.dataset.navPage === page);
      }
    });

    // Close mobile drawer on navigation
    const drawer = document.getElementById('mobile-drawer');
    const menuBtn = document.getElementById('btn-mobile-menu');
    if (drawer) drawer.hidden = true;
    menuBtn?.setAttribute('aria-expanded', 'false');

    pagesController?.onStorePageVisibility(page === 'store');
    if (page === 'admin') {
      adminController?.render();
    }
    window.scrollTo({top: 0, behavior: 'auto'});
  };

  pagesController = new PagesController(store, modal, (p) => navigate(p));
  pagesController.setReducedMotion(prefersReducedMotion);
  adminController = new AdminPanelController(store);

  // Clean Cinematic FC Belshina Startup Splash
  const introSplash = new IntroSplashController(CUSTOM_BELSHINA_CREST_HD_PATH, () => {
    playIntroChoreography(prefersReducedMotion);
  });
  introSplash.setReducedMotion(prefersReducedMotion);

  // Verify HD transparent crest asset availability (falls back cleanly if missing)
  void resolveTransparentHdCrest().then((hdUrl) => {
    if (hdUrl !== CUSTOM_BELSHINA_CREST_HD_PATH) {
      topLeftEmblem.setCrestTexture(hdUrl);
      matchCenter.setBelshinaCrestUrl(hdUrl);
      introSplash.setCrestUrl(hdUrl);
    }
  });

  // Subscribe all controllers to store updates (including automatic Google standings updates)
  store.subscribe(() => {
    matchCenter.renderAll();
    playerCarousel.renderAll();
    pagesController.renderAll();
    adminController.render();
  });

  document.getElementById('btn-replay-intro')?.addEventListener('click', () => {
    introSplash.replay();
  });

  // Navigation link click interception
  document.querySelectorAll<HTMLElement>('[data-nav-page]').forEach((el) => {
    el.addEventListener('click', (e) => {
      const targetPage = el.dataset.navPage as PageId | undefined;
      if (!targetPage) return;
      e.preventDefault();
      navigate(targetPage);
    });
  });

  document.getElementById('btn-scroll-matchcenter')?.addEventListener('click', (e) => {
    e.preventDefault();
    if (activePage !== 'home') navigate('home');
    window.setTimeout(() => {
      document.getElementById('match-center')?.scrollIntoView({behavior: 'smooth'});
    }, 60);
  });

  // Mobile menu toggle
  const menuBtn = document.getElementById('btn-mobile-menu');
  const drawer = document.getElementById('mobile-drawer');
  menuBtn?.addEventListener('click', () => {
    if (!drawer) return;
    const willOpen = drawer.hidden;
    drawer.hidden = !willOpen;
    menuBtn.setAttribute('aria-expanded', String(willOpen));
  });

  // Hash routing
  window.addEventListener('hashchange', () => {
    const next = parseHashPage();
    if (next !== activePage) {
      navigate(next, false);
    }
  });

  // Hidden Admin Panel triggers (Ctrl+Alt+B / Ctrl+Alt+L / Alt+Shift+A / 5 clicks on footer copyright)
  window.addEventListener('keydown', (e) => {
    if (
      (e.ctrlKey && e.altKey && (e.key.toLowerCase() === 'b' || e.key.toLowerCase() === 'l')) ||
      (e.altKey && e.shiftKey && e.key.toLowerCase() === 'a')
    ) {
      e.preventDefault();
      navigate('admin');
    }
  });

  let footerClicks = 0;
  let footerClickReset: number | null = null;
  document.getElementById('footer-secret-admin-trigger')?.addEventListener('click', () => {
    footerClicks += 1;
    if (footerClickReset !== null) window.clearTimeout(footerClickReset);
    footerClickReset = window.setTimeout(() => {
      footerClicks = 0;
    }, 2400);
    if (footerClicks >= 5) {
      footerClicks = 0;
      navigate('admin');
    }
  });

  // Micro-interactions, scroll bar & custom cursor
  new CustomCursor();
  setupScrollProgressBar();
  bindEditorialHoverEffects();
  observeSectionMaskReveals(prefersReducedMotion);

  // Mount initial page & start splash + store hydration
  navigate(activePage, false);
  if (activePage === 'admin') {
    document.getElementById('intro-splash')?.setAttribute('hidden', 'true');
    playIntroChoreography(true);
  } else {
    introSplash.start();
  }

  await store.init();
}

document.addEventListener('DOMContentLoaded', () => {
  void bootstrap();
});

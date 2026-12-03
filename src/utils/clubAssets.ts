import type {KitType} from '../data/storeData.ts';

export const CUSTOM_BELSHINA_CREST_HD_PATH = '/assets/belshina/belshina_crest_hd.png';
export const CUSTOM_BELSHINA_CREST_ORIG_PATH = '/assets/aistudio/logo_5e46f956.png';
export const CUSTOM_STADIUM_BG_PATH = '/assets/aistudio/fon_38a11cdf.jpg';

// Two user-attached player portraits (verified 100% against fcbelshina.by/komanda/osnovnoy-sostav/)
export const CUSTOM_PLAYER_BOLOTNIKOV_PATH = '/assets/aistudio/__________________ee54b162.png';
export const CUSTOM_PLAYER_VIKHROV_PATH = '/assets/aistudio/____________b7de6735.png';

// Example kits preserved from the previous project as requested
export const STORE_KIT_IMAGES: Record<KitType, string> = {
  home: '/assets/kits/lida_kit_home_cutout.png',
  away: '/assets/kits/lida_kit_away_cutout.png',
  third: '/assets/kits/lida_kit_third_cutout.png',
  merch: '/assets/kits/lida_kit_home_cutout.png',
};

export const STORE_KIT_THUMBS: Record<KitType, string> = {
  home: '/assets/kits/lida_kit_home_red_1795984826817.jpg',
  away: '/assets/kits/lida_kit_away_white_1795984827582.jpg',
  third: '/assets/kits/lida_kit_third_violet_1795984830046.jpg',
  merch: '/assets/kits/lida_kit_home_red_1795984826817.jpg',
};

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg.trim())}`;
}

export const FALLBACK_BELSHINA_CREST_URL = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 300">
  <defs>
    <linearGradient id="bgold" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f3d482"/>
      <stop offset="50%" stop-color="#c99f3f"/>
      <stop offset="100%" stop-color="#f5df9c"/>
    </linearGradient>
    <clipPath id="bshield">
      <path d="M44 18 Q87 48 130 16 Q173 48 216 18 C246 72 252 152 214 216 C188 260 154 278 130 288 C106 278 72 260 46 216 C8 152 14 72 44 18 Z"/>
    </clipPath>
  </defs>
  <g clip-path="url(#bshield)">
    <rect x="0" y="0" width="260" height="300" fill="#ffffff"/>
    <rect x="0" y="0" width="260" height="86" fill="#c8102e"/>
    <polygon points="36,268 258,86 260,300 0,300" fill="#0d0d0f"/>
    <line x1="0" y1="86" x2="260" y2="86" stroke="url(#bgold)" stroke-width="5"/>
    <line x1="36" y1="268" x2="258" y2="86" stroke="url(#bgold)" stroke-width="5"/>
    <text x="130" y="64" fill="#ffffff" font-family="Arial,sans-serif" font-weight="800" font-size="31" text-anchor="middle" letter-spacing="1.5">БЕЛШИНА</text>
    <text x="176" y="132" fill="#0d0d0f" font-family="Arial,sans-serif" font-weight="800" font-size="30" text-anchor="middle">ФК</text>
    <circle cx="88" cy="148" r="40" fill="#ffffff" stroke="#111111" stroke-width="3"/>
    <polygon points="88,128 103,140 97,158 79,158 73,140" fill="#111111"/>
    <text x="164" y="218" fill="#ffffff" font-family="Arial,sans-serif" font-weight="800" font-size="25" text-anchor="middle" transform="rotate(-38 164 218)" letter-spacing="1.5">БОБРУЙСК</text>
  </g>
  <path d="M44 18 Q87 48 130 16 Q173 48 216 18 C246 72 252 152 214 216 C188 260 154 278 130 288 C106 278 72 260 46 216 C8 152 14 72 44 18 Z" fill="none" stroke="url(#bgold)" stroke-width="7"/>
</svg>
`);

export const FALLBACK_STADIUM_BG_URL = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900">
  <defs>
    <radialGradient id="g1" cx="50%" cy="22%" r="70%">
      <stop offset="0%" stop-color="#4e0b16"/>
      <stop offset="55%" stop-color="#140c10"/>
      <stop offset="100%" stop-color="#09080a"/>
    </radialGradient>
  </defs>
  <rect width="1600" height="900" fill="url(#g1)"/>
</svg>
`);

/**
 * Resolves the pre-cut 1024x1024 transparent HD Belshina crest PNG with instant fallback.
 */
export async function resolveTransparentHdCrest(): Promise<string> {
  const hd = await resolveImageWithFallback(
    CUSTOM_BELSHINA_CREST_HD_PATH,
    CUSTOM_BELSHINA_CREST_ORIG_PATH
  );
  if (hd === CUSTOM_BELSHINA_CREST_HD_PATH) return hd;
  return resolveImageWithFallback(CUSTOM_BELSHINA_CREST_ORIG_PATH, FALLBACK_BELSHINA_CREST_URL);
}

export async function resolveImageWithFallback(
  primaryUrl: string,
  fallbackUrl: string
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(primaryUrl);
    img.onerror = () => resolve(fallbackUrl);
    img.src = primaryUrl;
  });
}

export function resolveKitThumbnail(kitType: KitType, customSrc?: string): string {
  if (customSrc && customSrc.trim()) return customSrc;
  return STORE_KIT_THUMBS[kitType] || STORE_KIT_IMAGES.home;
}

const CLUB_BADGE_COLORS: Record<string, [string, string, string]> = {
  belshina: ['#c8102e', '#111113', 'БШ'],
  'ml-vitebsk': ['#142850', '#f4b41a', 'МЛ'],
  'dinamo-minsk': ['#0054a6', '#ffffff', 'ДМ'],
  isloch: ['#0b3c78', '#2bb0ed', 'ИС'],
  'dinamo-brest': ['#0c4da2', '#e5f0ff', 'ДБ'],
  neman: ['#0d7a3e', '#f4c430', 'НЕ'],
  gomel: ['#007a3d', '#ffffff', 'ГО'],
  vitebsk: ['#0f4c81', '#ffffff', 'ВИ'],
  'torpedo-belaz': ['#141414', '#f28c28', 'ТБ'],
  minsk: ['#c8102e', '#1e3a8a', 'МИ'],
  slavia: ['#b91c1c', '#18181b', 'СЛ'],
  baranovichi: ['#c8102e', '#1d4ed8', 'БА'],
  dnepr: ['#1d4ed8', '#ffffff', 'ДН'],
  arsenal: ['#b91c1c', '#ffffff', 'АР'],
  bate: ['#facc15', '#1d4ed8', 'БАТ'],
  naftan: ['#15803d', '#facc15', 'НА'],
};

export function getClubCrestSvg(clubId: string, customBelshinaCrestUrl?: string): string {
  if (clubId === 'belshina') {
    const src = customBelshinaCrestUrl || CUSTOM_BELSHINA_CREST_HD_PATH;
    return `<img src="${src}" alt="ФК Белшина" class="table-club-crest-img" />`;
  }
  const [c1, c2, code] = CLUB_BADGE_COLORS[clubId] ?? ['#3a3a42', '#e5e7eb', clubId.slice(0, 2).toUpperCase()];
  return `
    <svg class="table-club-crest-svg" viewBox="0 0 28 30" aria-hidden="true">
      <path d="M14 1.5L25.5 5.5V15.2C25.5 21.8 20.6 26.7 14 28.8C7.4 26.7 2.5 21.8 2.5 15.2V5.5L14 1.5Z" fill="${c1}" stroke="${c2}" stroke-width="1.6"/>
      <text x="14" y="18.2" fill="${c2 === '#111113' ? '#ffffff' : c2}" font-family="Oswald,Arial,sans-serif" font-weight="700" font-size="8.6" text-anchor="middle">${code}</text>
    </svg>
  `;
}

import type {KitType} from '../data/storeData.ts';

export const CUSTOM_BELSHINA_CREST_HD_PATH = '/assets/belshina/belshina_crest_hd.jpg';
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
 * Loads the HD Belshina crest JPEG and removes ONLY the outer dark obsidian pixels
 * connected to the 4 image corners (stopping cleanly at the metallic gold shield border)
 * so the crest floats on a 100% transparent silhouette in 3D, splash screen, and badges.
 */
export async function resolveTransparentHdCrest(): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = Math.min(img.naturalWidth || 768, 1024);
        const h = Math.min(img.naturalHeight || 768, 1024);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(CUSTOM_BELSHINA_CREST_ORIG_PATH);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;
        const visited = new Uint8Array(w * h);
        const queue = new Int32Array(w * h);
        let qHead = 0;
        let qTail = 0;

        const isOuterDark = (idx: number): boolean => {
          const o = idx * 4;
          const r = d[o];
          const g = d[o + 1];
          const b = d[o + 2];
          // Outer obsidian background has very low brightness and low gold/crimson saturation
          const maxC = Math.max(r, g, b);
          const minC = Math.min(r, g, b);
          return maxC < 58 && maxC - minC < 28;
        };

        const enqueue = (x: number, y: number) => {
          if (x < 0 || y < 0 || x >= w || y >= h) return;
          const idx = y * w + x;
          if (visited[idx]) return;
          if (!isOuterDark(idx)) return;
          visited[idx] = 1;
          queue[qTail++] = idx;
        };

        // Seed all 4 border edges
        for (let x = 0; x < w; x++) {
          enqueue(x, 0);
          enqueue(x, h - 1);
        }
        for (let y = 0; y < h; y++) {
          enqueue(0, y);
          enqueue(w - 1, y);
        }

        while (qHead < qTail) {
          const idx = queue[qHead++];
          d[idx * 4 + 3] = 0;
          const x = idx % w;
          const y = (idx - x) / w;
          enqueue(x + 1, y);
          enqueue(x - 1, y);
          enqueue(x, y + 1);
          enqueue(x, y - 1);
        }

        // 1px soft anti-alias feather on pixels bordering transparent background
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const idx = y * w + x;
            if (visited[idx]) continue;
            const touchesClear =
              visited[idx - 1] ||
              visited[idx + 1] ||
              visited[idx - w] ||
              visited[idx + w];
            if (touchesClear) {
              const o = idx * 4;
              const lum = (d[o] + d[o + 1] + d[o + 2]) / 3;
              if (lum < 72) {
                d[o + 3] = Math.round(Math.max(0, Math.min(255, ((lum - 24) / 48) * 255)));
              }
            }
          }
        }

        ctx.putImageData(imgData, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(CUSTOM_BELSHINA_CREST_ORIG_PATH);
      }
    };
    img.onerror = () => {
      void resolveImageWithFallback(CUSTOM_BELSHINA_CREST_ORIG_PATH, FALLBACK_BELSHINA_CREST_URL).then(
        resolve
      );
    };
    img.src = CUSTOM_BELSHINA_CREST_HD_PATH;
  });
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
    const src = customBelshinaCrestUrl || CUSTOM_BELSHINA_CREST_ORIG_PATH;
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

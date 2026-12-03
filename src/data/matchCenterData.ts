export type StandingZone = 'champions' | 'europe' | 'mid' | 'playoff' | 'relegation';

export interface LeagueStandingRow {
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

export interface MatchFixture {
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

export interface NextMatchPreview {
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
}

export const GOOGLE_STANDINGS_URL = 'https://share.google/AVbTXGsw4iOlkbS2Q';

export const NEXT_MATCH_PREVIEW: NextMatchPreview = {
  tournament: 'Высшая лига Беларуси 2026',
  round: '30-й тур · Заключительный матч сезона',
  homeTeam: 'ФК «Белшина»',
  awayTeam: 'МЛ Витебск',
  venue: 'Стадион «Спартак», г. Бобруйск',
  dateLabel: '28 ноября 2026',
  timeLabel: '13:00',
  status: 'finished',
  homeScore: 0,
  awayScore: 2,
  summaryNote:
    'Задача выполнена! ФК «Белшина» набрала 27 очков, заняла 13-е место и сохранила прописку в Высшей лиге!',
};

/**
 * Итоговая таблица Высшей лиги Беларуси 2026 (16 команд).
 * Автоматически синхронизируется с Google (https://share.google/AVbTXGsw4iOlkbS2Q)
 * при каждом изменении данных и доступна для ручного редактирования в Админ-панели.
 */
export const PREMIER_LEAGUE_STANDINGS: LeagueStandingRow[] = [
  {position: 1, clubId: 'ml-vitebsk', team: 'МЛ Витебск', city: 'Витебск', played: 30, won: 20, drawn: 8, lost: 2, goalsFor: 65, goalsAgainst: 20, points: 68, zone: 'champions', isBelshina: false},
  {position: 2, clubId: 'dinamo-minsk', team: 'Динамо-Минск', city: 'Минск', played: 30, won: 21, drawn: 4, lost: 5, goalsFor: 57, goalsAgainst: 24, points: 67, zone: 'europe', isBelshina: false},
  {position: 3, clubId: 'isloch', team: 'Ислочь', city: 'Минский р-н', played: 30, won: 19, drawn: 8, lost: 3, goalsFor: 59, goalsAgainst: 27, points: 65, zone: 'europe', isBelshina: false},
  {position: 4, clubId: 'dinamo-brest', team: 'Динамо-Брест', city: 'Брест', played: 30, won: 17, drawn: 6, lost: 7, goalsFor: 55, goalsAgainst: 30, points: 57, zone: 'mid', isBelshina: false},
  {position: 5, clubId: 'neman', team: 'Неман', city: 'Гродно', played: 30, won: 16, drawn: 4, lost: 10, goalsFor: 40, goalsAgainst: 31, points: 52, zone: 'mid', isBelshina: false},
  {position: 6, clubId: 'gomel', team: 'Гомель', city: 'Гомель', played: 30, won: 14, drawn: 7, lost: 9, goalsFor: 46, goalsAgainst: 32, points: 49, zone: 'mid', isBelshina: false},
  {position: 7, clubId: 'vitebsk', team: 'Витебск', city: 'Витебск', played: 30, won: 12, drawn: 7, lost: 11, goalsFor: 34, goalsAgainst: 30, points: 43, zone: 'mid', isBelshina: false},
  {position: 8, clubId: 'torpedo-belaz', team: 'Торпедо-БелАЗ', city: 'Жодино', played: 30, won: 10, drawn: 6, lost: 14, goalsFor: 39, goalsAgainst: 42, points: 36, zone: 'mid', isBelshina: false},
  {position: 9, clubId: 'minsk', team: 'Минск', city: 'Минск', played: 30, won: 10, drawn: 5, lost: 15, goalsFor: 35, goalsAgainst: 48, points: 35, zone: 'mid', isBelshina: false},
  {position: 10, clubId: 'slavia', team: 'Славия-Мозырь', city: 'Мозырь', played: 30, won: 9, drawn: 7, lost: 14, goalsFor: 37, goalsAgainst: 41, points: 34, zone: 'mid', isBelshina: false},
  {position: 11, clubId: 'baranovichi', team: 'Барановичи', city: 'Барановичи', played: 30, won: 9, drawn: 7, lost: 14, goalsFor: 32, goalsAgainst: 47, points: 34, zone: 'mid', isBelshina: false},
  {position: 12, clubId: 'dnepr', team: 'Днепр-Могилёв', city: 'Могилёв', played: 30, won: 6, drawn: 11, lost: 13, goalsFor: 31, goalsAgainst: 43, points: 29, zone: 'mid', isBelshina: false},
  {position: 13, clubId: 'belshina', team: 'Белшина', city: 'Бобруйск', played: 30, won: 7, drawn: 6, lost: 17, goalsFor: 31, goalsAgainst: 55, points: 27, zone: 'mid', isBelshina: true},
  {position: 14, clubId: 'arsenal', team: 'Арсенал', city: 'Дзержинск', played: 30, won: 6, drawn: 9, lost: 15, goalsFor: 28, goalsAgainst: 53, points: 27, zone: 'playoff', isBelshina: false},
  {position: 15, clubId: 'bate', team: 'БАТЭ', city: 'Борисов', played: 30, won: 5, drawn: 10, lost: 15, goalsFor: 22, goalsAgainst: 38, points: 25, zone: 'relegation', isBelshina: false},
  {position: 16, clubId: 'naftan', team: 'Нафтан', city: 'Новополоцк', played: 30, won: 4, drawn: 5, lost: 21, goalsFor: 26, goalsAgainst: 76, points: 17, zone: 'relegation', isBelshina: false},
];

export const BELSHINA_MATCH_CALENDAR: MatchFixture[] = [
  {
    id: 'fix-30',
    tournament: 'Высшая лига Беларуси 2026',
    round: '30-й тур',
    dateLabel: '28.11.2026',
    timeLabel: '13:00',
    homeTeam: 'Белшина',
    awayTeam: 'МЛ Витебск',
    venue: 'Стадион «Спартак», Бобруйск',
    status: 'finished',
    homeScore: 0,
    awayScore: 2,
    note: 'Финальный тур чемпионата · «Белшина» сохранила место в Высшей лиге',
    sortOrder: 1,
  },
  {
    id: 'fix-29',
    tournament: 'Высшая лига Беларуси 2026',
    round: '29-й тур',
    dateLabel: '21.11.2026',
    timeLabel: '14:00',
    homeTeam: 'Барановичи',
    awayTeam: 'Белшина',
    venue: 'Стадион «Локомотив», Барановичи',
    status: 'finished',
    homeScore: 0,
    awayScore: 1,
    note: 'Ключевая выездная победа красно-чёрных в борьбе за выживание',
    sortOrder: 2,
  },
  {
    id: 'fix-28',
    tournament: 'Высшая лига Беларуси 2026',
    round: '28-й тур',
    dateLabel: '07.11.2026',
    timeLabel: '14:00',
    homeTeam: 'Белшина',
    awayTeam: 'Ислочь',
    venue: 'Стадион «Спартак», Бобруйск',
    status: 'finished',
    homeScore: 2,
    awayScore: 3,
    note: 'Результативный домашний поединок против бронзового призёра',
    sortOrder: 3,
  },
  {
    id: 'fix-27',
    tournament: 'Высшая лига Беларуси 2026',
    round: '27-й тур',
    dateLabel: '01.11.2026',
    timeLabel: '16:00',
    homeTeam: 'Торпедо-БелАЗ',
    awayTeam: 'Белшина',
    venue: 'Стадион «Торпедо», Жодино',
    status: 'finished',
    homeScore: 3,
    awayScore: 0,
    note: 'Выездной матч в Жодино',
    sortOrder: 4,
  },
  {
    id: 'fix-dinamo',
    tournament: 'Высшая лига Беларуси 2026',
    round: 'Перенесённый матч',
    dateLabel: '28.10.2026',
    timeLabel: '15:00',
    homeTeam: 'Белшина',
    awayTeam: 'Динамо-Минск',
    venue: 'Стадион «Спартак», Бобруйск',
    status: 'finished',
    homeScore: 2,
    awayScore: 3,
    note: 'Драматичная битва на «Спартаке» против минского «Динамо»',
    sortOrder: 5,
  },
  {
    id: 'fix-26',
    tournament: 'Высшая лига Беларуси 2026',
    round: '26-й тур',
    dateLabel: '24.10.2026',
    timeLabel: '16:00',
    homeTeam: 'БАТЭ',
    awayTeam: 'Белшина',
    venue: '«Борисов-Арена», Борисов',
    status: 'finished',
    homeScore: 0,
    awayScore: 1,
    note: 'Принципиальная гостевая победа над борисовским БАТЭ',
    sortOrder: 6,
  },
];

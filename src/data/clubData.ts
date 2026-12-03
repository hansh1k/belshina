import {
  CUSTOM_PLAYER_BOLOTNIKOV_PATH,
  CUSTOM_PLAYER_VIKHROV_PATH,
} from '../utils/clubAssets.ts';

export type PlayerRole = 'Вратарь' | 'Защитник' | 'Полузащитник' | 'Нападающий';

export interface PlayerData {
  id: string;
  fullName: string;
  firstName: string;
  lastName: string;
  number: string;
  role: PlayerRole;
  birthDate: string;
  nationality?: string;
  /**
   * Кирилл Болотников и Илья Вихров используют прикреплённые фото игроков.
   * Остальные игроки готовы к загрузке фото через Админ-панель.
   */
  photoSrc: string;
  sortOrder: number;
}

export interface CoachItem {
  name: string;
  role: string;
  birthDate?: string;
}

export interface SocialLinkItem {
  id: string;
  label: string;
  shortLabel: string;
  url: string;
}

export interface StadiumFact {
  index: string;
  title: string;
  detail: string;
}

export const CLUB_META = {
  name: 'ФК «Белшина»',
  shortName: 'Белшина',
  foundedYear: 1976,
  city: 'Бобруйск, Могилёвская область',
  stadiumName: 'Стадион «Спартак»',
  stadiumAddress: 'г. Бобруйск, ул. Октябрьская, 119',
  secondaryArena: 'Стадион им. А. Прокопенко (ул. Интернациональная, 47б)',
  capacity: '3 709 зрителей',
  colors: 'Красно-чёрные · Красно-белые',
  phone: '+375 (44) 717-37-48',
  email: 'fcbelshina@mail.ru',
  officialSite: 'https://fcbelshina.by/',
};

export const HERO_HIGHLIGHTS: StadiumFact[] = [
  {
    index: '01',
    title: '50 лет клубу · 1976–2026',
    detail:
      'Основан в 1976 году как бобруйский «Шинник», с 1996 года носит имя ФК «Белшина».',
  },
  {
    index: '02',
    title: 'Золотой дубль 2001',
    detail:
      'Чемпион Беларуси 2001 года и трёхкратный обладатель Кубка Беларуси (1997, 1999, 2001).',
  },
  {
    index: '03',
    title: 'Высшая лига 2026',
    detail:
      'Итоговое 13-е место (27 очков) — задача сохранения прописки в элитном дивизионе выполнена.',
  },
  {
    index: '04',
    title: 'Стадион «Спартак»',
    detail:
      'Главная арена Бобруйска на 3 709 мест, ОСП ДЮСШ «Белшина» и женская команда клуба.',
  },
];

// Real coaching staff from https://fcbelshina.by/komanda/trenery/
export const COACHING_STAFF: CoachItem[] = [
  {name: 'Володько Александр Павлович', role: 'Главный тренер', birthDate: '18.06.1986'},
  {name: 'Хрипач Андрей Михайлович', role: 'Тренер', birthDate: '28.05.1972'},
  {name: 'Стадольник Юрий', role: 'Старший тренер — начальник команды', birthDate: '01.07.1983'},
  {name: 'Самотошенко Артём', role: 'Тренер вратарей', birthDate: '19.09.1991'},
  {name: 'Воликов Глеб', role: 'Тренер', birthDate: '14.04.1996'},
  {name: 'Михалап Игорь', role: 'Тренер', birthDate: '04.04.1996'},
];

export const CLUB_SOCIALS: SocialLinkItem[] = [
  {id: 'official', label: 'Официальный сайт fcbelshina.by', shortLabel: 'Сайт', url: 'https://fcbelshina.by/'},
  {id: 'vk', label: 'ВКонтакте · ФК «Белшина»', shortLabel: 'VK', url: 'https://vk.com/fcbelshina'},
  {id: 'tg', label: 'Telegram · ФК «Белшина»', shortLabel: 'TG', url: 'https://t.me/fcbelshina'},
  {id: 'ig', label: 'Instagram · @fcbelshina', shortLabel: 'IG', url: 'https://instagram.com/fcbelshina'},
  {id: 'google-table', label: 'Турнирная таблица (Google)', shortLabel: 'Таблица', url: 'https://share.google/AVbTXGsw4iOlkbS2Q'},
];

// Complete real 24-player squad from https://fcbelshina.by/komanda/osnovnoy-sostav/
// First two showcase the attached cutouts: Кирилл Болотников and Илья Вихров.
export const SQUAD_PLAYERS: PlayerData[] = [
  {
    id: 'bolotnikov-kirill',
    fullName: 'Болотников Кирилл',
    firstName: 'Кирилл',
    lastName: 'Болотников',
    number: '17',
    role: 'Защитник',
    birthDate: '11.06.2008',
    nationality: 'Беларусь',
    photoSrc: CUSTOM_PLAYER_BOLOTNIKOV_PATH,
    sortOrder: 1,
  },
  {
    id: 'vikhrov-ilya',
    fullName: 'Вихров Илья',
    firstName: 'Илья',
    lastName: 'Вихров',
    number: '04',
    role: 'Защитник',
    birthDate: '25.12.2002',
    nationality: 'Беларусь',
    photoSrc: CUSTOM_PLAYER_VIKHROV_PATH,
    sortOrder: 2,
  },
  {
    id: 'patsenko-nikita',
    fullName: 'Паценко Никита',
    firstName: 'Никита',
    lastName: 'Паценко',
    number: '01',
    role: 'Вратарь',
    birthDate: '28.12.2002',
    nationality: 'Беларусь',
    photoSrc: '',
    sortOrder: 3,
  },
  {
    id: 'prishivalko-pavel',
    fullName: 'Пришивалко Павел',
    firstName: 'Павел',
    lastName: 'Пришивалко',
    number: '16',
    role: 'Вратарь',
    birthDate: '25.07.1999',
    nationality: 'Беларусь',
    photoSrc: '',
    sortOrder: 4,
  },
  {
    id: 'makhmudov-abdukhalil',
    fullName: 'Махмудов Абдухалил',
    firstName: 'Абдухалил',
    lastName: 'Махмудов',
    number: '31',
    role: 'Вратарь',
    birthDate: '02.02.2003',
    nationality: 'Казахстан',
    photoSrc: '',
    sortOrder: 5,
  },
  {
    id: 'kashuy-nikita',
    fullName: 'Кашуй Никита',
    firstName: 'Никита',
    lastName: 'Кашуй',
    number: '35',
    role: 'Вратарь',
    birthDate: '07.04.2009',
    nationality: 'Беларусь',
    photoSrc: '',
    sortOrder: 6,
  },
  {
    id: 'kuchinskiy-aleksandr',
    fullName: 'Кучинский Александр',
    firstName: 'Александр',
    lastName: 'Кучинский',
    number: '05',
    role: 'Защитник',
    birthDate: '15.07.1996',
    nationality: 'Беларусь',
    photoSrc: '',
    sortOrder: 7,
  },
  {
    id: 'lazarev-daniil',
    fullName: 'Лазарев Даниил',
    firstName: 'Даниил',
    lastName: 'Лазарев',
    number: '03',
    role: 'Защитник',
    birthDate: '27.06.2006',
    nationality: 'Россия',
    photoSrc: '',
    sortOrder: 8,
  },
  {
    id: 'malashkevich-dmitriy',
    fullName: 'Малашкевич Дмитрий',
    firstName: 'Дмитрий',
    lastName: 'Малашкевич',
    number: '22',
    role: 'Защитник',
    birthDate: '30.01.2009',
    nationality: 'Беларусь',
    photoSrc: '',
    sortOrder: 9,
  },
  {
    id: 'sokolovskiy-nikita',
    fullName: 'Соколовский Никита',
    firstName: 'Никита',
    lastName: 'Соколовский',
    number: '14',
    role: 'Защитник',
    birthDate: '14.02.2002',
    nationality: 'Беларусь',
    photoSrc: '',
    sortOrder: 10,
  },
  {
    id: 'solanovich-vladislav',
    fullName: 'Соланович Владислав',
    firstName: 'Владислав',
    lastName: 'Соланович',
    number: '11',
    role: 'Защитник',
    birthDate: '26.05.1999',
    nationality: 'Беларусь',
    photoSrc: '',
    sortOrder: 11,
  },
  {
    id: 'yakushevich-gleb',
    fullName: 'Якушевич Глеб',
    firstName: 'Глеб',
    lastName: 'Якушевич',
    number: '02',
    role: 'Защитник',
    birthDate: '31.07.2002',
    nationality: 'Беларусь',
    photoSrc: '',
    sortOrder: 12,
  },
  {
    id: 'davydov-vladislav',
    fullName: 'Давыдов Владислав',
    firstName: 'Владислав',
    lastName: 'Давыдов',
    number: '08',
    role: 'Полузащитник',
    birthDate: '18.06.1999',
    nationality: 'Россия',
    photoSrc: '',
    sortOrder: 13,
  },
  {
    id: 'kovalev-vladislav',
    fullName: 'Ковалёв Владислав',
    firstName: 'Владислав',
    lastName: 'Ковалёв',
    number: '19',
    role: 'Полузащитник',
    birthDate: '02.04.2005',
    nationality: 'Беларусь',
    photoSrc: '',
    sortOrder: 14,
  },
  {
    id: 'kozlov-yuriy',
    fullName: 'Козлов Юрий',
    firstName: 'Юрий',
    lastName: 'Козлов',
    number: '07',
    role: 'Полузащитник',
    birthDate: '21.05.1991',
    nationality: 'Беларусь',
    photoSrc: '',
    sortOrder: 15,
  },
  {
    id: 'malykh-kirill',
    fullName: 'Малых Кирилл',
    firstName: 'Кирилл',
    lastName: 'Малых',
    number: '21',
    role: 'Полузащитник',
    birthDate: '23.07.2006',
    nationality: 'Беларусь',
    photoSrc: '',
    sortOrder: 16,
  },
  {
    id: 'maturin-shorla',
    fullName: 'Матюрен Шорла',
    firstName: 'Шорла',
    lastName: 'Матюрен',
    number: '23',
    role: 'Полузащитник',
    birthDate: '20.05.2005',
    nationality: 'Габон',
    photoSrc: '',
    sortOrder: 17,
  },
  {
    id: 'nekrasov-nikita',
    fullName: 'Некрасов Никита',
    firstName: 'Никита',
    lastName: 'Некрасов',
    number: '10',
    role: 'Полузащитник',
    birthDate: '13.10.2000',
    nationality: 'Беларусь',
    photoSrc: '',
    sortOrder: 18,
  },
  {
    id: 'rusenchik-vladislav',
    fullName: 'Русенчик Владислав',
    firstName: 'Владислав',
    lastName: 'Русенчик',
    number: '15',
    role: 'Полузащитник',
    birthDate: '03.07.2001',
    nationality: 'Беларусь',
    photoSrc: '',
    sortOrder: 19,
  },
  {
    id: 'seleznev-pavel',
    fullName: 'Селезнев Павел',
    firstName: 'Павел',
    lastName: 'Селезнев',
    number: '18',
    role: 'Полузащитник',
    birthDate: '14.06.2000',
    nationality: 'Беларусь',
    photoSrc: '',
    sortOrder: 20,
  },
  {
    id: 'achapovskiy-arseniy',
    fullName: 'Ачаповский Арсений',
    firstName: 'Арсений',
    lastName: 'Ачаповский',
    number: '09',
    role: 'Нападающий',
    birthDate: '17.12.2002',
    nationality: 'Беларусь',
    photoSrc: '',
    sortOrder: 21,
  },
  {
    id: 'golub-nikita',
    fullName: 'Голуб Никита',
    firstName: 'Никита',
    lastName: 'Голуб',
    number: '77',
    role: 'Нападающий',
    birthDate: '14.02.1997',
    nationality: 'Россия',
    photoSrc: '',
    sortOrder: 22,
  },
  {
    id: 'zgurskiy-luka',
    fullName: 'Згурский Лука',
    firstName: 'Лука',
    lastName: 'Згурский',
    number: '27',
    role: 'Нападающий',
    birthDate: '05.12.2005',
    nationality: 'Россия',
    photoSrc: '',
    sortOrder: 23,
  },
  {
    id: 'shvedchikov-aleksandr',
    fullName: 'Шведчиков Александр',
    firstName: 'Александр',
    lastName: 'Шведчиков',
    number: '99',
    role: 'Нападающий',
    birthDate: '20.07.2003',
    nationality: 'Беларусь',
    photoSrc: '',
    sortOrder: 24,
  },
];

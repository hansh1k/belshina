import {STORE_KIT_IMAGES} from '../utils/clubAssets.ts';

export type KitType = 'home' | 'away' | 'third' | 'merch';

export interface StoreKitItem {
  id: string;
  name: string;
  shortTitle: string;
  kitType: KitType;
  priceByn: number;
  description: string;
  sizes: string[];
  imageSrc: string;
  inStock: boolean;
  sortOrder: number;
}

export const CLUB_SHOP_INFO = {
  address: 'г. Бобруйск, гостиница «Юбилейная», 4 этаж, каб. 404 · Стадион «Спартак»',
  schedule: 'Пн–Пт 09:00–17:30 · В дни домашних матчей на стадионе «Спартак» за 2 часа до игры',
  phone: '+375 (44) 717-37-48',
  email: 'fcbelshina@mail.ru',
};

/**
 * По запросу пользователя в магазине для примера сохранены 3 игровых комплекта
 * из предыдущего проекта в интерактивной 3D-витрине.
 */
export const STORE_KITS: StoreKitItem[] = [
  {
    id: 'belshina-home-red-2026',
    name: 'Игровая футболка Домашняя 2026 (Пример)',
    shortTitle: 'Домашняя · Красная',
    kitType: 'home',
    priceByn: 125,
    description:
      'Образец игровой футболки в фирменных красно-белых тонах. Дышащий жаккардовый трикотаж, V-образный ворот и манжеты (демонстрационная форма из коллекции).',
    sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    imageSrc: STORE_KIT_IMAGES.home,
    inStock: true,
    sortOrder: 1,
  },
  {
    id: 'belshina-away-white-2026',
    name: 'Игровая футболка Бело-красная 2026 (Пример)',
    shortTitle: 'Бело-красная',
    kitType: 'away',
    priceByn: 125,
    description:
      'Белоснежный игровой комплект с яркими алыми плечевыми вставками и воротом. Лёгкая влагоотводящая ткань с геометрическим плетением.',
    sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    imageSrc: STORE_KIT_IMAGES.away,
    inStock: true,
    sortOrder: 2,
  },
  {
    id: 'belshina-third-violet-2026',
    name: 'Игровая футболка Гостевая 2026 (Пример)',
    shortTitle: 'Гостевая · Третья',
    kitType: 'third',
    priceByn: 130,
    description:
      'Гостевой комплект формы с контрастным воротом и тонким алым кантом по бокам. Доступна к ознакомлению и заказу в клубной точке продаж.',
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    imageSrc: STORE_KIT_IMAGES.third,
    inStock: true,
    sortOrder: 3,
  },
];

import koreaChinaPhotoCredits from '../../public/images/gifts/credits-korea-china.json';
import chinaHongkongPhotoCredits from '../../public/images/gifts/credits-china-hk.json';

export interface GiftPhotoCredit {
  id: string;
  title: string;
  author: string;
  sourceUrl: string;
  license: string;
  licenseUrl: string;
  alt: string;
  changes: string;
  generated?: boolean;
  width?: number;
  height?: number;
}

export const giftPhotoCredits: GiftPhotoCredit[] = [
  ...koreaChinaPhotoCredits,
  ...chinaHongkongPhotoCredits,
];

export const giftPhotoCreditsById = new Map(giftPhotoCredits.map((credit) => [credit.id, credit]));

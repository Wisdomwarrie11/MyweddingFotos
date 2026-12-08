import type { Timestamp } from 'firebase/firestore';

export type WeddingMoment =
  | 'Ceremony'
  | 'Cocktail Hour'
  | 'Dinner & Toasts'
  | 'Dance Floor'
  | 'Candid & Portraits';

export const WEDDING_MOMENTS: WeddingMoment[] = [
  'Ceremony',
  'Cocktail Hour',
  'Dinner & Toasts',
  'Dance Floor',
  'Candid & Portraits',
];

export interface WeddingConfig {
  coupleNames: string;
  weddingDate: string;
  venue: string;
  welcomeNote: string;
  publicTag: 'main-wedding';
  updatedBy: string;
  updatedAt?: Timestamp;
}

export const DEFAULT_WEDDING_CONFIG: Omit<WeddingConfig, 'updatedBy' | 'updatedAt'> = {
  coupleNames: 'Our Wedding Album',
  weddingDate: '',
  venue: '',
  welcomeNote:
    'Share the photos you took today and browse memories from everyone celebrating with us.',
  publicTag: 'main-wedding',
};

export interface WeddingPhoto {
  id: string;
  weddingId: 'main-wedding';
  cloudinaryUrl: string;
  cloudinaryPublicId: string;
  uploaderUid: string;
  guestName: string;
  guestRelation: string;
  caption: string;
  moment: WeddingMoment;
  featured: boolean;
  width: number;
  height: number;
  takenVia: 'camera' | 'upload';
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface WeddingGuest {
  id: string;
  uid: string;
  weddingId: 'main-wedding';
  displayName: string;
  relation: string;
  wish: string;
  photoCount: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface CloudinaryStatus {
  configured: boolean;
  cloudName: string | null;
}

export interface CloudinarySignatureResponse {
  signature: string;
  timestamp: number;
  cloudName: string;
  apiKey: string;
  folder: string;
  publicId: string;
}

export const FIELD_LIMITS = {
  coupleNames: { min: 2, max: 80 },
  weddingDate: { min: 2, max: 60 },
  venue: { min: 2, max: 120 },
  welcomeNote: { min: 0, max: 600 },
  guestName: { min: 1, max: 80 },
  guestRelation: { min: 0, max: 80 },
  caption: { min: 0, max: 300 },
  wish: { min: 0, max: 400 },
} as const;

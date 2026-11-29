import 'server-only';
import { cache } from 'react';
import { LastGood } from '@kit/platform/last-good.ts';
import { call } from './db';

// Public settings and the brand list: one read per request, with the last good copy when the database is slow.
export interface Brand { id: string; name: string; url: string | null; summary: string | null; description: string | null; what: string[]; since_year: number | null }
export interface PublicSettings { company_name: string; company_location: string; legal_entity: string; mailing_address: string; contact_phone: string; contact_email: string; careers_apply_open: boolean }

const FALLBACK: PublicSettings = { company_name: 'Almash', company_location: 'Toronto, Canada', legal_entity: '', mailing_address: '', contact_phone: '', contact_email: '', careers_apply_open: true };
const lastSettings = new LastGood<PublicSettings>();
const lastBrands = new LastGood<Brand[]>();

export const publicSettings = cache(async (): Promise<PublicSettings> => {
  const r = await lastSettings.get('s', async () => ({ ...FALLBACK, ...(await call<Partial<PublicSettings>>('public_settings')) }));
  return r?.data ?? FALLBACK;
});
export const brands = cache(async (): Promise<Brand[]> => (await lastBrands.get('b', () => call<Brand[]>('brands_public')))?.data ?? []);

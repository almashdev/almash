import type { Brand } from '../../../../packages/kit/src/comms/brand.ts';
import type { BrandScripts, LiveCall } from '../../../../packages/kit/src/comms/calls.ts';

/** What GET /api/calls/[id] returns to the pop-up (types only, safe for the browser). */
export interface PopupData { call: LiveCall; brands: Brand[]; scripts: Record<string, BrandScripts>; staff: string; links: Record<string, string> }

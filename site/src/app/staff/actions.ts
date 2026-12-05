'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireStaff, tryDoor } from '@/server/session';

// Staff writes. Each goes through the door: the database checks the person and the role and audits the change. A refusal
// comes back as a plain sentence in the page address, so the page can show it.
const back = (path: string, r: { ok: boolean; message?: string }) => redirect(r.ok ? path : `${path}${path.includes('?') ? '&' : '?'}problem=${encodeURIComponent(r.message ?? 'That did not work.')}`);
const id = (form: FormData) => String(form.get('id') ?? '');

export async function setStatus(form: FormData) {
  const s = await requireStaff();
  const r = await tryDoor(s, 'staff_do', 'enquiry_status', { id: id(form), status: String(form.get('status') ?? '') });
  revalidatePath('/staff', 'layout');
  back(`/staff/enquiries/${id(form)}`, r);
}
export async function addNote(form: FormData) {
  const s = await requireStaff();
  const r = await tryDoor(s, 'staff_do', 'enquiry_note', { id: id(form), body: String(form.get('body') ?? '') });
  back(`/staff/enquiries/${id(form)}`, r);
}
export async function assign(form: FormData) {
  const s = await requireStaff();
  const r = await tryDoor(s, 'staff_do', 'enquiry_assign', { id: id(form), to: String(form.get('to') ?? '') });
  back(`/staff/enquiries/${id(form)}`, r);
}
export async function saveSetting(form: FormData) {
  const s = await requireStaff();
  const kind = String(form.get('kind') ?? 'string'), raw = String(form.get('value') ?? '');
  let value: unknown = raw;
  if (kind === 'number') value = Number(raw);
  else if (kind === 'boolean') value = form.get('value') === 'on';
  else if (kind === 'array') value = raw.split(/[\n,]/).map((x) => x.trim()).filter(Boolean);
  const r = kind === 'number' && !Number.isFinite(value as number) ? { ok: false as const, message: 'Enter a number.' } : await tryDoor(s, 'admin_do', 'setting_save', { key: String(form.get('key') ?? ''), value });
  revalidatePath('/', 'layout');
  back('/staff/settings', r);
}
export async function disconnectGsc() {
  const s = await requireStaff();
  const r = await tryDoor(s, 'admin_do', 'gsc_disconnect', {});
  revalidatePath('/staff/seo');
  back('/staff/seo', r);
}

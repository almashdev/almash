import { phoneText } from '@/lib/ui/format';
import { Act } from './Act';
import { Badge, Card } from './ui';

// WhatsApp on the shared line (0060): the owner's number, the two templates Meta approved, and the switch.
export type WhatsappSettings = { on: boolean; number: string | null; staff_template: string | null; open_template: string | null; week: { whatsapp: number; after: number } };
export function WhatsappCard({ w, keys }: { w: WhatsappSettings; keys: boolean }) {
  return (
    <Card title="WhatsApp" id="whatsapp" testId="whatsapp-card">
      <div className="row">
        <span className="small"><Badge s={w.on ? 'open' : 'ended'}>{w.on ? 'On' : 'Off'}</Badge> {w.number ? phoneText(w.number) : 'No number yet.'}
          {!keys && ' The keys are not on the server yet.'}{w.on && ` Last 7 days: ${w.week.whatsapp} sent on WhatsApp, ${w.week.after} by text instead.`}</span>
        <Act action="whatsapp.set" label={w.number ? 'Change' : 'Set up WhatsApp'} submitLabel="Save" fields={[
          { name: 'number', label: 'WhatsApp number', type: 'tel', value: w.number ?? '' },
          { name: 'staff_template', label: 'Template for staff alerts', value: w.staff_template ?? '', hint: 'Its name in Meta. Without it, staff get WhatsApp only within 24 hours of writing there, and a text otherwise.' },
          { name: 'open_template', label: 'Template for a first message', value: w.open_template ?? '', hint: 'Its name in Meta. Without it, we answer on WhatsApp and never write first.' },
          { name: 'on', label: 'On', type: 'bool', value: w.on }
        ]} done="Saved." />
      </div>
    </Card>
  );
}

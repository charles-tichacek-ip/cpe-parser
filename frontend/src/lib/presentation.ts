// CPE hours for delivering a presentation, per each body's own policy. These are suggestions the user can override.
//
//  ISACA (CPE Policy 2026, p.6): 5x the presentation time for the first AND second delivery
//        (a 2-hour talk earns 10); nothing for later repeats. Reported in quarter hours.
//  IIA (Annual Certification Renewal Policy 4.2.4): 1 CPE per 50 min of presentation time, plus prep credit
//        equal to 3x the presentation time (first delivery only) => 4x. Repeats: presentation time only.
//        CIA caps: 25 hrs/yr for original presentations, 5 hrs/yr for repeats.
//  CPA Ontario (Reg 7-2): no multiplier; speaking is verifiable, hours must be quantifiable time.
//  CITP / BABL: no multiplier found in the provided documents, so actual time is the default.

export type Delivery = 'first' | 'second' | 'later';

export const DELIVERY_LABEL: Record<Delivery, string> = {
  first: 'First delivery of this material',
  second: 'Second delivery of the same material',
  later: 'Third or later delivery',
};

const quarter = (h: number) => Math.round(h * 4) / 4;
const cents = (h: number) => Math.round(h * 100) / 100;

export function presentationHours(minutes: number, delivery: Delivery): Record<string, number> {
  if (!Number.isFinite(minutes) || minutes <= 0) return {};
  const clockHours = minutes / 60;
  return {
    CISA: delivery === 'later' ? 0 : quarter(5 * clockHours),
    CIA: cents((minutes / 50) * (delivery === 'first' ? 4 : 1)),
    CPA: cents(clockHours),
    CITP: cents(clockHours),
    BABL: cents(clockHours),
  };
}

export function presentationNote(minutes: number, delivery: Delivery, hours: Record<string, number>): string {
  const parts = Object.entries(hours).map(([d, h]) => `${d} ${h}`).join(', ');
  return `Presentation: ${minutes} min, ${DELIVERY_LABEL[delivery].toLowerCase()}. Hours claimed per designation: ${parts}.`;
}

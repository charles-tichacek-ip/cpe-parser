// Hours shown for a record on the main list: the LOWEST hours across its designations, flagged with * when the
// designations differ (e.g. a presentation that earns 7.5 for CISA but 1.5 for CPA).
export function displayHours(r: any): { value: number | null; flex: boolean; breakdown: string } {
  const per: { d: string; h: number }[] = (r.designations ?? [])
    .map((x: any) => ({ d: x.designation as string, h: x.hours_claimed === null || x.hours_claimed === undefined || x.hours_claimed === '' ? NaN : Number(x.hours_claimed) }))
    .filter((x: { d: string; h: number }) => Number.isFinite(x.h));

  if (per.length === 0) {
    const h = r.credit_hours === null || r.credit_hours === undefined ? NaN : Number(r.credit_hours);
    return { value: Number.isFinite(h) ? h : null, flex: false, breakdown: '' };
  }
  const min = Math.min(...per.map(x => x.h));
  const max = Math.max(...per.map(x => x.h));
  return { value: min, flex: max > min, breakdown: per.map(x => `${x.d} ${x.h}`).join(' · ') };
}

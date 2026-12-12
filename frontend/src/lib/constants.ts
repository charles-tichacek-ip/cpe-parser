export const DESIGNATIONS = ['CIA', 'CISA', 'CPA', 'CITP', 'BABL'];

export const DESIG_CATEGORIES: Record<string, string[]> = {
  CIA:  ['Technical', 'Ethics', 'Other'],
  CISA: ['IS Audit Process', 'IT Governance', 'Systems Acquisition', 'IT Operations', 'Protection of Information Assets'],
  CPA:  ['Verifiable', 'Ethics', 'Other'],
  CITP: ['Technical', 'Management', 'Other'],
  BABL: ['Technical', 'Other'],
};

export const DELIVERY_METHODS = [
  'Live Webinar', 'On-Demand / Self-Study', 'In-Person',
  'Conference', 'University Course', 'Other',
];

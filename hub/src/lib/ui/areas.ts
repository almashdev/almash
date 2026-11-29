// The areas of the business admin console (the bridge catalogue's area column), in the order the work is done.
export const AREAS: Array<[string, string]> = [['approvals', 'Approvals'], ['leads', 'Leads'], ['visitors', 'Visitors'], ['inbox', 'Messages and calls'], ['customers', 'Customers'],
  ['work', 'Orders and work'], ['money', 'Money'], ['content', 'Content and marketing'], ['people', 'People'], ['running', 'Running the business']];
export const areaLabel = (a: string) => AREAS.find(([k]) => k === a)?.[1] ?? a;


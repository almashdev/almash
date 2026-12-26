import { ApiFailure, type Route } from '../internal/handler.ts';

// A text STOP also stops marketing email (REQ-132). The hub posts the whole list of numbers on STOP; the business keeps it with
// app.text_stops_set (sql/text-stop.sql.tmpl). In the business's internal handler:
//   'POST /comms/stops': textStopsRoute((numbers) => rpc('text_stops_set', { p_numbers: numbers })),
export const TEXT_STOPS_PATH = '/comms/stops';
const E164 = /^\+[0-9]{7,15}$/;

/** The numbers of the body, or a refusal: a list that is not whole and clean changes nothing. */
export function readTextStops(body: unknown): string[] {
  const n = (body as { numbers?: unknown } | null)?.numbers;
  if (!Array.isArray(n) || !n.every((x) => typeof x === 'string' && E164.test(x))) throw new ApiFailure(400, 'bad_request', 'The list of numbers is missing or not valid.');
  return [...new Set(n as string[])];
}

export function textStopsRoute(save: (numbers: string[]) => Promise<unknown>): Route {
  return { async handle(c) { const numbers = readTextStops(c.body); await save(numbers); return { data: { kept: numbers.length } }; } };
}

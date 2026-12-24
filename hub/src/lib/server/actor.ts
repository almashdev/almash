import { call } from '../db/repo.ts';
import { issueActor } from '../sso/issue.ts';
import { signer } from './keys.ts';
import { env } from './env.ts';

/** The 60-second actor token for one business (7.1), or null when this session has no access there. */
export async function actorFor(sid: string, business: string): Promise<string | null> {
  const c = await actorClaims(sid, business);
  return c && actorToken(c);
}
export interface ActorClaims { sub: string; sid: string; aud: string; role: string; aal: string }
export const actorClaims = (sid: string, business: string) => call<ActorClaims | null>('actor_claims', sid, business);
export async function actorToken(c: ActorClaims): Promise<string> {
  return issueActor(c, await signer(), { iss: env.issuer() });
}

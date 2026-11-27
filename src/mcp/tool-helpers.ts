// Shared plumbing for the MCP tool modules in ./tools.

import { getMcpAuthContext } from 'agents/mcp';
import { type Props } from '@/auth/oauth-handler.ts';
import { type EventsCache } from '@/cache.ts';
import { type DataResult, type OpResult } from '@/events/results.ts';

function ok(text: string) {
  return { content: [{ type: 'text' as const, text }] };
}

function fail(text: string) {
  return { content: [{ type: 'text' as const, text }], isError: true };
}

/**
 * Map a service result to an MCP response: JSON data or a message on success,
 * the error text on failure. Pass `cache` for write tools to purge /events first.
 */
export async function respond(r: OpResult | DataResult<unknown>, cache?: EventsCache) {
  if (!r.ok) return fail(r.error);
  if (cache) await cache.purge();
  return 'data' in r ? ok(JSON.stringify(r.data, null, 2)) : ok(r.message);
}

/** The caller's verified email from the OAuth props, or null if absent. */
export function callerEmail(): string | null {
  const auth = getMcpAuthContext();
  const props = auth?.props as Props | undefined;
  return typeof props?.email === 'string' ? props.email : null;
}

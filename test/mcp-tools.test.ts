import { describe, it, expect, vi } from 'vitest';
import { env } from 'cloudflare:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '@/mcp/mcp.ts';
import { respond } from '@/mcp/tools/helpers.ts';

/** Run `fn` against a connected client with no OAuth context, so the caller is anonymous. */
async function withAnonymousClient<T>(fn: (client: Client) => Promise<T>): Promise<T> {
  const server = createServer(env, 'https://example.com/mcp');
  const client = new Client({ name: 'test', version: '0.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  try {
    return await fn(client);
  } finally {
    await client.close();
    await server.close();
  }
}

describe('the MCP server', () => {
  it('exposes every organizer action', async () => {
    const names = await withAnonymousClient(async (client) => {
      const { tools } = await client.listTools();
      return tools.map((tool) => tool.name).sort();
    });
    expect(names).toEqual([
      'add_event',
      'add_organizer',
      'cancel_event',
      'delete_event',
      'get_event',
      'list_events',
      'list_organizers',
      'list_rsvps',
      'list_subscribers',
      'remove_organizer',
      'remove_subscriber',
      'update_event',
    ]);
  });

  it('declares hints on every tool, so clients can confirm the destructive ones', async () => {
    const hints = await withAnonymousClient(async (client) => {
      const { tools } = await client.listTools();
      return Object.fromEntries(tools.map((tool) => [tool.name, tool.annotations]));
    });
    const readOnly = { readOnlyHint: true };
    expect(hints).toEqual({
      list_events: readOnly,
      get_event: readOnly,
      add_event: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
      update_event: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
      cancel_event: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
      delete_event: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
      list_organizers: readOnly,
      add_organizer: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
      remove_organizer: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
      list_subscribers: readOnly,
      remove_subscriber: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
      list_rsvps: readOnly,
    });
  });

  it.each(['get_event', 'delete_event'])('runs %s through the organizer gate', async (name) => {
    const result = await withAnonymousClient((client) =>
      client.callTool({ name, arguments: { id: 'e1' } }),
    );
    expect(result).toMatchObject({
      isError: true,
      content: [{ type: 'text', text: 'Not authenticated.' }],
    });
  });
});

describe('respond', () => {
  it('still reports a write as done when the cache purge fails', async () => {
    // given
    const purgeError = new Error('cache down');
    const brokenCache = { purge: () => Promise.reject(purgeError) };
    const logError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    // when
    const result = await respond({ ok: true, message: 'Deleted event "e1".' }, brokenCache);
    // then
    expect(result).toEqual({ content: [{ type: 'text', text: 'Deleted event "e1".' }] });
    expect(logError).toHaveBeenCalledWith(expect.any(String), purgeError);
  });
});

import { describe, it, expect } from 'vitest';
import { env } from 'cloudflare:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '@/mcp/mcp.ts';

async function listToolNames(): Promise<string[]> {
  const server = createServer(env, 'https://example.com/mcp');
  const client = new Client({ name: 'test', version: '0.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  const { tools } = await client.listTools();
  return tools.map((tool) => tool.name).sort();
}

describe('the MCP server', () => {
  it('exposes every organizer action', async () => {
    expect(await listToolNames()).toEqual([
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
});

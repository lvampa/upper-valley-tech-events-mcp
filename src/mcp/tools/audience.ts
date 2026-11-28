import { type McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { type AudienceService } from '@/events/audience-service.ts';
import { callerEmail, respond } from './helpers.ts';

/** Tools for the people who signed up: mailing-list subscribers and RSVPs. */
export function registerAudienceTools(server: McpServer, audience: AudienceService) {
  server.registerTool(
    'list_subscribers',
    {
      annotations: { readOnlyHint: true },
      description:
        'List the mailing list: the count, then every email on one comma-separated line for Gmail Bcc.',
    },
    async () => respond(await audience.listSubscribers(callerEmail())),
  );

  server.registerTool(
    'remove_subscriber',
    {
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
      description: 'Remove an email from the mailing list, e.g. when someone asks to unsubscribe.',
      inputSchema: { email: z.email() },
    },
    async ({ email }) => respond(await audience.removeSubscriber(callerEmail(), email)),
  );

  server.registerTool(
    'list_rsvps',
    {
      annotations: { readOnlyHint: true },
      description:
        'List RSVPs for an event: the count, then the emails on one comma-separated line.',
      inputSchema: { eventId: z.string() },
    },
    async ({ eventId }) => respond(await audience.listRsvps(callerEmail(), eventId)),
  );
}

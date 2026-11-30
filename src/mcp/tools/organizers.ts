import { type McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { type OrganizerService } from '@/events/organizer-service.ts';
import { callerEmail, respond } from './helpers.ts';

/** Tools for the organizers allowlist. */
export function registerOrganizerTools(server: McpServer, organizers: OrganizerService) {
  server.registerTool(
    'add_organizer',
    {
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
      description: 'Add an email to the organizers allowlist (organizer-only).',
      inputSchema: { email: z.email() },
    },
    async ({ email }) => respond(await organizers.addOrganizer(callerEmail(), email)),
  );

  server.registerTool(
    'list_organizers',
    {
      annotations: { readOnlyHint: true },
      description: 'List every email on the organizers allowlist, with who added it and when.',
    },
    async () => respond(await organizers.listOrganizers(callerEmail())),
  );

  server.registerTool(
    'remove_organizer',
    {
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
      description:
        'Remove an email from the organizers allowlist (organizer-only). The last organizer cannot be removed.',
      inputSchema: { email: z.email() },
    },
    async ({ email }) => respond(await organizers.removeOrganizer(callerEmail(), email)),
  );
}

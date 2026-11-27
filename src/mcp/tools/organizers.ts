import { type McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { type OrganizerService } from '@/events/organizer-service.ts';
import { callerEmail, respond } from '../tool-helpers.ts';

/** Tools for the organizers allowlist. */
export function registerOrganizerTools(server: McpServer, organizers: OrganizerService) {
  server.registerTool(
    'add_organizer',
    {
      description: 'Add an email to the organizers allowlist (organizer-only).',
      inputSchema: { email: z.email() },
    },
    async ({ email }) => respond(await organizers.addOrganizer(callerEmail(), email)),
  );

  server.registerTool(
    'list_organizers',
    { description: 'List every email on the organizers allowlist, with who added it and when.' },
    async () => respond(await organizers.listOrganizers(callerEmail())),
  );

  server.registerTool(
    'remove_organizer',
    {
      description:
        'Remove an email from the organizers allowlist (organizer-only). The last organizer cannot be removed.',
      inputSchema: { email: z.email() },
    },
    async ({ email }) => respond(await organizers.removeOrganizer(callerEmail(), email)),
  );
}

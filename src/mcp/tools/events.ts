import { type McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { type EventsCache } from '@/cache.ts';
import { isCalendarDate } from '@/events/date.ts';
import { type EventService } from '@/events/event-service.ts';
import { callerEmail, respond } from './helpers.ts';

const agendaItemSchema = z.object({
  time: z.string(),
  speaker: z.string().optional(),
  description: z.string(),
  open: z.boolean().optional(),
});

// A YYYY-MM-DD string that is also a real calendar date. isCalendarDate rejects
// impossible days like 2025-02-30, which Date.parse would silently roll over.
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD')
  .refine(isCalendarDate, 'date is not a real calendar date');

/** Event tools. Writes purge the cached /events response. */
export function registerEventTools(server: McpServer, events: EventService, cache: EventsCache) {
  server.registerTool(
    'list_events',
    {
      annotations: { readOnlyHint: true },
      description: 'List all events including cancelled ones, for an organizer to inspect.',
    },
    async () => respond(await events.listEvents(callerEmail())),
  );

  server.registerTool(
    'get_event',
    {
      annotations: { readOnlyHint: true },
      description: 'Show one event by id, including its status and RSVP count.',
      inputSchema: { id: z.string() },
    },
    async ({ id }) => respond(await events.getEvent(callerEmail(), id)),
  );

  server.registerTool(
    'add_event',
    {
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
      description: 'Create a new event. If id is omitted it is derived from the date (YYYY-MM-DD).',
      inputSchema: {
        id: z
          .string()
          .min(1)
          .optional()
          .describe('URL slug, e.g. "jul-2025". Derived from date if omitted.'),
        date: isoDate,
        title: z.string(),
        location: z.string(),
        time: z.string().describe('Display time, e.g. "6:30 PM".'),
        meta: z.array(z.string()).optional(),
        agenda: z.array(agendaItemSchema).optional(),
      },
    },
    async (input) => respond(await events.addEvent(callerEmail(), input), cache),
  );

  server.registerTool(
    'update_event',
    {
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
      description: 'Patch fields of an existing event by id. Only provided fields change.',
      inputSchema: {
        id: z.string(),
        date: isoDate.optional(),
        title: z.string().optional(),
        location: z.string().optional(),
        time: z.string().optional(),
        meta: z.array(z.string()).nullable().optional(),
        agenda: z.array(agendaItemSchema).nullable().optional(),
        status: z.enum(['scheduled', 'cancelled']).optional(),
      },
    },
    async (input) => respond(await events.updateEvent(callerEmail(), input), cache),
  );

  server.registerTool(
    'cancel_event',
    {
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
      description: 'Mark an event as cancelled by id.',
      inputSchema: { id: z.string() },
    },
    async ({ id }) => respond(await events.cancelEvent(callerEmail(), id), cache),
  );

  server.registerTool(
    'delete_event',
    {
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
      description:
        'Permanently delete an event and its RSVPs by id. RSVPers stay on the mailing list. To keep the record, use cancel_event instead.',
      inputSchema: { id: z.string() },
    },
    async ({ id }) => respond(await events.deleteEvent(callerEmail(), id), cache),
  );
}

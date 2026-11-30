import { type EventWithStatus } from '@/types.ts';
import { OrganizerGatedService } from './gated-service.ts';
import { type EventStore, type OrganizerStore, type RsvpStore } from './stores.ts';
import {
  type AddEventInput,
  type DataResult,
  type OpResult,
  type UpdateEventInput,
  eventNotFound,
} from './results.ts';
import { slugFromDate } from './date.ts';
import { countOf } from './text.ts';

/** Organizer-gated event management: list / get / create / patch / cancel / delete. */
export class EventService extends OrganizerGatedService {
  constructor(
    organizers: OrganizerStore,
    private readonly events: EventStore,
    private readonly rsvps: RsvpStore,
  ) {
    super(organizers);
  }

  listEvents(email: string | null): Promise<DataResult<EventWithStatus[]>> {
    return this.gate(email, async (): Promise<DataResult<EventWithStatus[]>> => ({
      ok: true,
      data: await this.events.listAll(),
    }));
  }

  getEvent(
    email: string | null,
    id: string,
  ): Promise<DataResult<EventWithStatus & { rsvpCount: number }>> {
    return this.gate(
      email,
      async (): Promise<DataResult<EventWithStatus & { rsvpCount: number }>> => {
        const event = await this.events.findById(id);
        if (!event) return eventNotFound(id);
        return { ok: true, data: { ...event, rsvpCount: await this.rsvps.count(id) } };
      },
    );
  }

  addEvent(email: string | null, input: AddEventInput): Promise<OpResult> {
    return this.gate(email, async (): Promise<OpResult> => {
      const id = input.id || slugFromDate(input.date);
      // Atomic insert-or-nothing: `created` is false when the id already exists,
      // which also closes the check-then-act race two concurrent adds would hit.
      const created = await this.events.add({ ...input, id });
      if (!created) {
        return {
          ok: false,
          error: `An event with id "${id}" already exists. Use update_event instead.`,
        };
      }
      return { ok: true, message: `Created event "${id}".` };
    });
  }

  updateEvent(email: string | null, input: UpdateEventInput): Promise<OpResult> {
    return this.gate(email, async (): Promise<OpResult> => {
      const { id, ...patch } = input;
      if (Object.keys(patch).length === 0) {
        return { ok: false, error: 'No fields provided to update.' };
      }
      const updated = await this.events.update(id, patch);
      if (!updated) return eventNotFound(id);
      return { ok: true, message: `Updated event "${id}".` };
    });
  }

  cancelEvent(email: string | null, id: string): Promise<OpResult> {
    return this.gate(email, async (): Promise<OpResult> => {
      const cancelled = await this.events.update(id, { status: 'cancelled' });
      if (!cancelled) return eventNotFound(id);
      return { ok: true, message: `Cancelled event "${id}".` };
    });
  }

  deleteEvent(email: string | null, id: string): Promise<OpResult> {
    return this.gate(email, async (actor): Promise<OpResult> => {
      const deleted = await this.events.delete(id);
      if (!deleted) return eventNotFound(id);
      const { rsvpsRemoved } = deleted;
      // Deletes can't be undone, so the Workers logs keep who did each one.
      console.log({ action: 'delete_event', actor, eventId: id, rsvpsRemoved });
      return {
        ok: true,
        message: `Deleted event "${id}" and its ${countOf(rsvpsRemoved, 'RSVP')}.`,
      };
    });
  }
}

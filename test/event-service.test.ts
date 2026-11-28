import { describe, it, expect, beforeEach, vi } from 'vitest';
import { env } from 'cloudflare:test';
import { resetDb, seedOrganizer, seedEvent } from './helpers.ts';
import { EventRepository } from '@/events/event-repository.ts';
import { OrganizerRepository } from '@/events/organizer-repository.ts';
import { EventService } from '@/events/event-service.ts';
import { OrganizerService } from '@/events/organizer-service.ts';
import { RsvpRepository, SubscriberRepository } from '@/events/audience-repository.ts';

const ORGANIZER = 'organizer@example.com';
const STRANGER = 'stranger@example.com';
const validEvent = {
  date: '2025-07-16',
  title: 'Lightning Talks',
  location: 'Lebanon, NH',
  time: '6:30 PM',
};

let eventRepo: EventRepository;
let organizerRepo: OrganizerRepository;
let events: EventService;
let organizerService: OrganizerService;
let rsvps: RsvpRepository;

beforeEach(async () => {
  await resetDb(env);
  await seedOrganizer(env, ORGANIZER);
  organizerRepo = new OrganizerRepository(env.DB);
  eventRepo = new EventRepository(env.DB);
  rsvps = new RsvpRepository(env.DB);
  events = new EventService(organizerRepo, eventRepo, rsvps);
  organizerService = new OrganizerService(organizerRepo);
});

describe('the authorization gate', () => {
  describe('given a non-organizer', () => {
    it('rejects add_event and writes nothing', async () => {
      // when
      const r = await events.addEvent(STRANGER, { ...validEvent, id: 'x' });
      // then
      expect(r.ok).toBe(false);
      expect(await eventRepo.listAll()).toHaveLength(0);
    });
    it('rejects an unauthenticated caller (null email)', async () => {
      const r = await events.addEvent(null, { ...validEvent, id: 'x' });
      expect(r).toEqual({ ok: false, error: 'Not authenticated.' });
    });
  });

  describe('given an organizer', () => {
    it('creates an event (slug derived from date when id omitted)', async () => {
      // when
      const r = await events.addEvent(ORGANIZER, validEvent);
      // then
      expect(r.ok).toBe(true);
      const all = await eventRepo.listAll();
      expect(all.map((e) => e.id)).toEqual(['jul-2025']);
    });
    it('treats an empty-string id as omitted (derives the slug)', async () => {
      const r = await events.addEvent(ORGANIZER, { ...validEvent, id: '' });
      expect(r.ok).toBe(true);
      const all = await eventRepo.listAll();
      expect(all.map((e) => e.id)).toEqual(['jul-2025']);
    });
    it('rejects a duplicate id', async () => {
      await events.addEvent(ORGANIZER, { ...validEvent, id: 'dup' });
      const r = await events.addEvent(ORGANIZER, { ...validEvent, id: 'dup' });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toContain('update_event');
    });
    it('updates only the provided fields', async () => {
      await seedEvent(env, { id: 'e1', date: '2025-07-16', title: 'Old' });
      const r = await events.updateEvent(ORGANIZER, { id: 'e1', title: 'New' });
      expect(r.ok).toBe(true);
      const all = await eventRepo.listAll();
      expect(all.find((e) => e.id === 'e1')?.title).toBe('New');
    });
    it('rejects an update with no fields to change', async () => {
      // given
      await seedEvent(env, { id: 'e1', date: '2025-07-16', title: 'Old' });
      // when
      const r = await events.updateEvent(ORGANIZER, { id: 'e1' });
      // then
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toContain('fields');
    });
    it('cancels an event (and GET /events would then exclude it)', async () => {
      await seedEvent(env, { id: 'e1', date: '2025-07-16' });
      const r = await events.cancelEvent(ORGANIZER, 'e1');
      expect(r.ok).toBe(true);
      const all = await eventRepo.listAll();
      expect(all.find((e) => e.id === 'e1')?.status).toBe('cancelled');
    });
    it('reports not-found when cancelling a missing event', async () => {
      const r = await events.cancelEvent(ORGANIZER, 'does-not-exist');
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toContain('does-not-exist');
    });
    it('adds another organizer', async () => {
      const r = await organizerService.addOrganizer(ORGANIZER, 'NewPerson@Example.com');
      expect(r.ok).toBe(true);
      expect(await organizerRepo.isOrganizer('newperson@example.com')).toBe(true);
    });
    it('removes another organizer, matching email case-insensitively', async () => {
      await seedOrganizer(env, 'other@example.com');
      const r = await organizerService.removeOrganizer(ORGANIZER, 'Other@Example.com');
      expect(r.ok).toBe(true);
      expect(await organizerRepo.isOrganizer('other@example.com')).toBe(false);
    });
    it('reports not-found when removing an email that is not an organizer', async () => {
      const r = await organizerService.removeOrganizer(ORGANIZER, STRANGER);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toContain(STRANGER);
    });
    it('refuses to remove the last organizer', async () => {
      const r = await organizerService.removeOrganizer(ORGANIZER, ORGANIZER);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toContain('last organizer');
      expect(await organizerRepo.isOrganizer(ORGANIZER)).toBe(true);
    });
  });

  describe('list_organizers', () => {
    it('lists every organizer with who added them, oldest first', async () => {
      await organizerService.addOrganizer(ORGANIZER, 'second@example.com');
      const r = await organizerService.listOrganizers(ORGANIZER);
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.data.map((o) => [o.email, o.addedBy])).toEqual([
          [ORGANIZER, 'test'],
          ['second@example.com', ORGANIZER],
        ]);
      }
    });
    it('is denied for a stranger', async () => {
      expect((await organizerService.listOrganizers(STRANGER)).ok).toBe(false);
    });
  });

  describe('remove_organizer', () => {
    it('is denied for a stranger and removes nothing', async () => {
      const r = await organizerService.removeOrganizer(STRANGER, ORGANIZER);
      expect(r.ok).toBe(false);
      expect(await organizerRepo.isOrganizer(ORGANIZER)).toBe(true);
    });
  });

  describe('list_events', () => {
    it('is allowed for an organizer and denied for a stranger', async () => {
      await seedEvent(env, { id: 'e1', date: '2025-07-16' });
      expect((await events.listEvents(ORGANIZER)).ok).toBe(true);
      expect((await events.listEvents(STRANGER)).ok).toBe(false);
    });
  });

  describe('get_event', () => {
    it('returns the event with its status and RSVP count', async () => {
      // given
      await seedEvent(env, { id: 'e1', date: '2025-07-16', title: 'Talks' });
      await rsvps.add('e1', 'ada@example.com');
      await rsvps.add('e1', 'grace@example.com');
      // when
      const r = await events.getEvent(ORGANIZER, 'e1');
      // then
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.data).toMatchObject({ id: 'e1', title: 'Talks', status: 'scheduled' });
        expect(r.data.rsvpCount).toBe(2);
      }
    });
    it('reports not-found for a missing event', async () => {
      const r = await events.getEvent(ORGANIZER, 'does-not-exist');
      expect(r).toEqual({ ok: false, error: 'No event with id "does-not-exist".' });
    });
    it('is denied for a stranger', async () => {
      await seedEvent(env, { id: 'e1', date: '2025-07-16' });
      expect((await events.getEvent(STRANGER, 'e1')).ok).toBe(false);
    });
  });

  describe('delete_event', () => {
    it('deletes the event and its RSVPs, and keeps the mailing list', async () => {
      // given
      const subscribers = new SubscriberRepository(env.DB);
      await seedEvent(env, { id: 'e1', date: '2025-07-16' });
      await seedEvent(env, { id: 'e2', date: '2025-08-20' });
      await rsvps.add('e1', 'ada@example.com');
      await rsvps.add('e2', 'grace@example.com');
      await subscribers.add('ada@example.com');
      // when
      const r = await events.deleteEvent(ORGANIZER, 'e1');
      // then
      expect(r).toEqual({ ok: true, message: 'Deleted event "e1" and its 1 RSVP.' });
      expect(await eventRepo.findById('e1')).toBeNull();
      expect(await rsvps.listEmails('e1')).toEqual([]);
      expect(await rsvps.listEmails('e2')).toEqual(['grace@example.com']);
      expect(await subscribers.listEmails()).toEqual(['ada@example.com']);
    });
    it('logs who deleted the event', async () => {
      // given
      await seedEvent(env, { id: 'e1', date: '2025-07-16' });
      await rsvps.add('e1', 'ada@example.com');
      const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
      // when
      await events.deleteEvent(ORGANIZER, 'e1');
      // then
      expect(log).toHaveBeenCalledWith({
        action: 'delete_event',
        actor: ORGANIZER,
        eventId: 'e1',
        rsvpsRemoved: 1,
      });
    });
    it('deletes an event with no RSVPs', async () => {
      await seedEvent(env, { id: 'e1', date: '2025-07-16' });
      const r = await events.deleteEvent(ORGANIZER, 'e1');
      expect(r).toEqual({ ok: true, message: 'Deleted event "e1" and its 0 RSVPs.' });
    });
    it('reports not-found for a missing event', async () => {
      const r = await events.deleteEvent(ORGANIZER, 'does-not-exist');
      expect(r).toEqual({ ok: false, error: 'No event with id "does-not-exist".' });
    });
    it('is denied for a stranger and deletes nothing', async () => {
      await seedEvent(env, { id: 'e1', date: '2025-07-16' });
      const r = await events.deleteEvent(STRANGER, 'e1');
      expect(r.ok).toBe(false);
      expect(await eventRepo.findById('e1')).not.toBeNull();
    });
  });
});

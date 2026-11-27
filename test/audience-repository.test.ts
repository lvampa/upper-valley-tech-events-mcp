import { describe, it, expect, beforeEach } from 'vitest';
import { env } from 'cloudflare:test';
import { resetDb, seedEvent } from './helpers.ts';
import { RsvpRepository } from '@/events/audience-repository.ts';

let rsvps: RsvpRepository;

beforeEach(async () => {
  await resetDb(env);
  rsvps = new RsvpRepository(env.DB);
});

describe('RsvpRepository', () => {
  it('writes nothing for an event that no longer exists', async () => {
    // An organizer can delete the event between the RSVP check and the insert.
    await rsvps.add('deleted', 'ada@example.com');
    expect(await rsvps.listEmails('deleted')).toEqual([]);
  });
  it('counts the RSVPs for one event', async () => {
    await seedEvent(env, { id: 'e1', date: '2025-07-16' });
    await seedEvent(env, { id: 'e2', date: '2025-08-20' });
    await rsvps.add('e1', 'ada@example.com');
    await rsvps.add('e1', 'grace@example.com');
    await rsvps.add('e2', 'bob@example.com');
    expect(await rsvps.count('e1')).toBe(2);
    expect(await rsvps.count('missing')).toBe(0);
  });
});

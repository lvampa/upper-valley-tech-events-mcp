/** "1 RSVP", "2 RSVPs": a count with its noun pluralized by appending "s". */
export function countOf(count: number, noun: string): string {
  return `${String(count)} ${noun}${count === 1 ? '' : 's'}`;
}

// Shared shapes for the events service. Mirrors the website's Event type
// (src/lib/types.ts) so GET /events returns exactly what the site consumes.

export interface AgendaItem {
  time: string;
  speaker?: string;
  description: string;
  open?: boolean;
}

export interface EventRecord {
  id: string;
  date: string; // ISO "YYYY-MM-DD"
  title: string;
  location: string;
  time: string;
  meta?: string[];
  agenda?: AgendaItem[];
}

/** An event as organizers see it, including whether it is cancelled. */
export type EventWithStatus = EventRecord & { status: string };

export interface OrganizerRecord {
  email: string;
  addedBy: string | null;
  addedAt: string;
}

export interface Env {
  DB: D1Database;
  OAUTH_KV: KVNamespace;
  ALLOWED_ORIGIN: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  COOKIE_ENCRYPTION_KEY?: string;
  HCAPTCHA_SECRET?: string;
}

// Raw D1 row shape (snake_case, JSON columns as strings).
export interface EventRow {
  id: string;
  date: string;
  title: string;
  location: string;
  time: string;
  meta: string | null;
  agenda: string | null;
  status: string;
}

// OAuth-protected MCP server for the UVT events service.
//
// We use createMcpHandler (stateless, no Durable Object) wrapped by
// @cloudflare/workers-oauth-provider. The OAuthProvider delegates human login
// to Google (see auth/oauth-handler.ts), mints an MCP access token carrying the
// user's email in props, and gates /mcp behind that token. Each tool reads the
// caller's email from getMcpAuthContext() and delegates to a service; the
// services enforce the organizer gate. Tools live in ./tools, one module per
// area, and are registered here. After a successful write we purge the
// cached /events response in the local data center; other locations refresh
// when their copy's TTL expires.

import OAuthProvider from '@cloudflare/workers-oauth-provider';
import { createMcpHandler } from 'agents/mcp';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { type Env } from '@/types.ts';
import { GoogleHandler } from '@/auth/oauth-handler.ts';
import { EventsCache } from '@/cache.ts';
import { EventRepository } from '@/events/event-repository.ts';
import { OrganizerRepository } from '@/events/organizer-repository.ts';
import { EventService } from '@/events/event-service.ts';
import { OrganizerService } from '@/events/organizer-service.ts';
import { AudienceService } from '@/events/audience-service.ts';
import { RsvpRepository, SubscriberRepository } from '@/events/audience-repository.ts';
import { registerEventTools } from './tools/events.ts';
import { registerOrganizerTools } from './tools/organizers.ts';
import { registerAudienceTools } from './tools/audience.ts';

/** Build the MCP server for a single request, closing over env + request URL. */
export function createServer(env: Env, requestUrl: string): McpServer {
  const server = new McpServer({ name: 'UVT Events', version: '1.0.0' });

  const organizers = new OrganizerRepository(env.DB);
  const eventRepo = new EventRepository(env.DB);
  const rsvpRepo = new RsvpRepository(env.DB);

  registerEventTools(
    server,
    new EventService(organizers, eventRepo, rsvpRepo),
    new EventsCache(requestUrl),
  );
  registerOrganizerTools(server, new OrganizerService(organizers));
  registerAudienceTools(
    server,
    new AudienceService(organizers, new SubscriberRepository(env.DB), rsvpRepo, eventRepo),
  );

  return server;
}

// Wrap createMcpHandler in an ExportedHandler (object with .fetch), which is
// what OAuthProvider.apiHandler expects. A fresh server is built per request.
const apiHandler = {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const server = createServer(env, request.url);
    return createMcpHandler(server)(request, env, ctx);
  },
};

// The OAuthProvider IS the entrypoint for everything except GET /events: it
// serves /authorize, /token, /register and the Google /callback (via the
// default handler) and protects /mcp behind a valid access token.
export const mcpHandler = new OAuthProvider({
  apiHandler,
  apiRoute: '/mcp',
  authorizeEndpoint: '/authorize',
  clientRegistrationEndpoint: '/register',
  defaultHandler: GoogleHandler,
  tokenEndpoint: '/token',
});

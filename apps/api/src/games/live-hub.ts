import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import type { Response } from 'express';

type Role = 'host' | 'player';
interface Listener {
  res: Response;
  role: Role;
}

/** Keeps a proxy (Cloudflare, Caddy) from closing an idle stream. */
const HEARTBEAT_MS = 25_000;

/**
 * Server-sent events for live games: one open response per screen. The API runs as a single
 * process, so the listeners live in memory; a restart drops them and EventSource reconnects by
 * itself. Players receive the same small state message (built once per change), so the work
 * per change doesn't grow with each player's request.
 */
@Injectable()
export class LiveHub implements OnModuleDestroy {
  private readonly logger = new Logger(LiveHub.name);
  private readonly games = new Map<string, Set<Listener>>();
  private readonly heartbeat = setInterval(() => this.ping(), HEARTBEAT_MS);

  constructor() {
    this.heartbeat.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.heartbeat);
    for (const set of this.games.values()) for (const l of set) l.res.end();
    this.games.clear();
  }

  /** Opens the stream on `res` and keeps it until the client goes away. */
  open(gameId: string, role: Role, res: Response, first: unknown): void {
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'private, no-store, no-transform');
    res.setHeader('Connection', 'keep-alive');
    // Tells nginx-style proxies not to buffer the stream.
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    res.write('retry: 2000\n\n');
    const listener: Listener = { res, role };
    let set = this.games.get(gameId);
    if (!set) this.games.set(gameId, (set = new Set()));
    set.add(listener);
    this.send(listener, first);
    res.on('close', () => {
      set!.delete(listener);
      if (!set!.size) this.games.delete(gameId);
    });
  }

  /** Sends `forPlayers` to the players and `forHost()` (built only if a host is listening) to the hosts. */
  publish(gameId: string, forPlayers: unknown, forHost: unknown): void {
    const set = this.games.get(gameId);
    if (!set) return;
    const player = `data: ${JSON.stringify(forPlayers)}\n\n`;
    const host = `data: ${JSON.stringify(forHost)}\n\n`;
    for (const l of set) this.write(l, l.role === 'host' ? host : player);
  }

  hasHost(gameId: string): boolean {
    for (const l of this.games.get(gameId) ?? []) if (l.role === 'host') return true;
    return false;
  }

  /** Closes every stream of a game (it ended). */
  close(gameId: string): void {
    for (const l of this.games.get(gameId) ?? []) l.res.end();
    this.games.delete(gameId);
  }

  private send(l: Listener, data: unknown): void {
    this.write(l, `data: ${JSON.stringify(data)}\n\n`);
  }

  private write(l: Listener, chunk: string): void {
    try {
      l.res.write(chunk);
    } catch (err) {
      this.logger.debug(`live stream write failed: ${String(err)}`);
    }
  }

  private ping(): void {
    for (const set of this.games.values()) for (const l of set) this.write(l, ': ping\n\n');
  }
}

import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

interface Counter {
  day: string;
  count: number;
}

// Per-user daily caps, so one account cannot burn the shared free AI quota.
// In-memory: resets when the server restarts. Move to the database later.
@Injectable()
export class UsageService {
  private counters = new Map<string, Counter>();

  consume(bucket: string, userId: string, limit: number, what: string) {
    const day = new Date().toISOString().slice(0, 10);
    const key = `${bucket}:${userId}`;
    const entry = this.counters.get(key);
    const current = entry && entry.day === day ? entry : { day, count: 0 };
    if (current.count >= limit) {
      throw new HttpException(
        `Daily limit of ${limit} ${what} reached. Try again tomorrow.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    current.count++;
    this.counters.set(key, current);
  }
}

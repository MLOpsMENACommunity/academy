import { Injectable } from '@nestjs/common';
import { ScheduledJob, type ScheduledJobRunner } from '../jobs/jobs-registry';
import { GamesService } from './games.service';

/** Friday Cup prizes once the Friday is over (idempotent, see GamesService.awardCups). */
@Injectable()
@ScheduledJob('fridayCupPoints')
export class GamesJobs implements ScheduledJobRunner {
  constructor(private readonly games: GamesService) {}

  run(now = new Date()): Promise<number> {
    return this.games.awardCups(now);
  }
}

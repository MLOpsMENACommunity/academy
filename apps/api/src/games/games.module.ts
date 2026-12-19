import { Module } from '@nestjs/common';
import { PointsModule } from '../points/points.module';
import { GamesController } from './games.controller';
import { GamesJobs } from './games.jobs';
import { GamesService } from './games.service';
import { LiveGamesService } from './live-games.service';
import { LiveHub } from './live-hub';
import { TeachLiveGamesController } from './teach-live-games.controller';

/** Quiz games: solo rounds (speed round, daily challenge) and live games with a PIN. */
@Module({
  imports: [PointsModule],
  controllers: [GamesController, TeachLiveGamesController],
  providers: [GamesService, LiveGamesService, LiveHub, GamesJobs],
})
export class GamesModule {}

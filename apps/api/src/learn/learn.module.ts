import { Module } from '@nestjs/common';
import { CertificatesModule } from '../certificates/certificates.module';
import { PointsModule } from '../points/points.module';
import { AdminCheckpointsController } from './admin-checkpoints.controller';
import { AdminCheckpointsService } from './admin-checkpoints.service';
import { AdminVideosController } from './admin-videos.controller';
import { AdminVideosService } from './admin-videos.service';
import { FeedbackPromptJobs } from './feedback-prompts.jobs';
import { LearnController } from './learn.controller';
import { LearnService } from './learn.service';

@Module({ imports: [PointsModule, CertificatesModule], controllers: [LearnController, AdminCheckpointsController, AdminVideosController], providers: [LearnService, AdminCheckpointsService, AdminVideosService, FeedbackPromptJobs], exports: [LearnService] })
export class LearnModule {}

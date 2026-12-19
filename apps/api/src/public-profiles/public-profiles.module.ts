import { Module } from '@nestjs/common';
import { AdminPublicProfilesController, MyPublicProfileController, PublicProfilesController } from './public-profiles.controller';
import { PublicProfilesService } from './public-profiles.service';

@Module({
  controllers: [MyPublicProfileController, PublicProfilesController, AdminPublicProfilesController],
  providers: [PublicProfilesService],
  exports: [PublicProfilesService],
})
export class PublicProfilesModule {}

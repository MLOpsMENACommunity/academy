import { Module } from '@nestjs/common';
import { ShareCardsController } from './share-cards.controller';
import { ShareCardsService } from './share-cards.service';

@Module({ controllers: [ShareCardsController], providers: [ShareCardsService] })
export class ShareCardsModule {}

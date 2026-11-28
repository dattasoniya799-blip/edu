import { Module } from '@nestjs/common';
import { FeaturesModule } from '../features/features.module';
import { FlashcardController } from './flashcard.controller';
import { FlashcardService } from './flashcard.service';

/** FSRS 科学记忆闪卡与错题复考单(Stage 2 C-2) */
@Module({
  imports: [FeaturesModule],
  controllers: [FlashcardController],
  providers: [FlashcardService],
  exports: [FlashcardService],
})
export class FlashcardModule {}

import { Module } from '@nestjs/common';
import { FeaturesModule } from '../features/features.module';
import { LectureScriptBuilder } from './lecture-script.builder';
import { LectureController } from './lecture.controller';
import { LectureService } from './lecture.service';
import { StudentKpController } from './student-kp.controller';

@Module({
  imports: [FeaturesModule],
  controllers: [LectureController, StudentKpController],
  providers: [LectureScriptBuilder, LectureService],
  exports: [LectureService],
})
export class LectureModule {}

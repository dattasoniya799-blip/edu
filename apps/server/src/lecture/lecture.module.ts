import { Module } from '@nestjs/common';
import { LectureScriptBuilder } from './lecture-script.builder';
import { LectureController } from './lecture.controller';
import { LectureService } from './lecture.service';
import { StudentKpController } from './student-kp.controller';

@Module({
  controllers: [LectureController, StudentKpController],
  providers: [LectureScriptBuilder, LectureService],
  exports: [LectureService],
})
export class LectureModule {}

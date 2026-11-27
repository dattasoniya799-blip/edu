import { Module } from '@nestjs/common';
import { FeaturesModule } from '../features/features.module';
import { DiagnosisController, StudentDiagnosisController } from './diagnosis.controller';
import { DiagnosisService } from './diagnosis.service';

@Module({
  imports: [FeaturesModule],
  controllers: [StudentDiagnosisController, DiagnosisController],
  providers: [DiagnosisService],
  exports: [DiagnosisService],
})
export class DiagnosisModule {}

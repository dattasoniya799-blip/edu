import { Module } from '@nestjs/common';
import { FeaturesModule } from '../features/features.module';
import { UploadModule } from '../upload/upload.module';
import { HandoutController } from './handout.controller';
import { HandoutService } from './handout.service';
import { TypstCompilerService } from './typst-compiler.service';

@Module({
  imports: [UploadModule, FeaturesModule],
  controllers: [HandoutController],
  providers: [TypstCompilerService, HandoutService],
  exports: [HandoutService, TypstCompilerService],
})
export class HandoutModule {}

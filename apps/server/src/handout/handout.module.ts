import { Module } from '@nestjs/common';
import { HandoutController } from './handout.controller';
import { HandoutService } from './handout.service';
import { TypstCompilerService } from './typst-compiler.service';

@Module({
  controllers: [HandoutController],
  providers: [TypstCompilerService, HandoutService],
  exports: [HandoutService, TypstCompilerService],
})
export class HandoutModule {}

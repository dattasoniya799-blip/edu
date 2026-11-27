import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import type { HandoutPdfResultDto } from '@jingyun/contracts';
import type { JwtUser } from '../auth/auth.service';
import { CurrentUser, Roles } from '../common/decorators';
import { GenerateHandoutDto } from './handout.dto';
import { HandoutService } from './handout.service';

@Controller('handouts')
export class HandoutController {
  constructor(private readonly handout: HandoutService) {}

  /**
   * POST /handouts/pdf
   * Typst 编译生成出版级纸质讲义/诊断报告/二维码错题本 PDF [teacher/student]
   */
  @Post('pdf')
  @HttpCode(200)
  @Roles('teacher', 'student')
  generatePdf(
    @CurrentUser() user: JwtUser,
    @Body() dto: GenerateHandoutDto,
  ): Promise<HandoutPdfResultDto> {
    return this.handout.generatePdf(user, dto);
  }
}

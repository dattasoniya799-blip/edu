import { Body, Controller, HttpCode, Post, UseFilters } from '@nestjs/common';
import type { HandoutPdfResultDto } from '@jingyun/contracts';
import type { JwtUser } from '../auth/auth.service';
import { CurrentUser, Roles } from '../common/decorators';
import { BizExceptionFilter } from '../features/business.exception';
import { FEATURE_HANDOUT_TYPST } from '../features/feature-catalog';
import { FeatureGateService } from '../features/feature-gate.service';
import { GenerateHandoutDto } from './handout.dto';
import { HandoutService } from './handout.service';

@Controller('handouts')
@UseFilters(BizExceptionFilter)
export class HandoutController {
  constructor(
    private readonly handout: HandoutService,
    private readonly featureGate: FeatureGateService,
  ) {}

  /**
   * POST /handouts/pdf
   * Typst 编译生成出版级纸质讲义/诊断报告/二维码错题本 PDF [admin/teacher/student]
   */
  @Post('pdf')
  @HttpCode(200)
  @Roles('admin', 'teacher', 'student')
  async generatePdf(
    @CurrentUser() user: JwtUser,
    @Body() dto: GenerateHandoutDto,
  ): Promise<HandoutPdfResultDto> {
    await this.featureGate.assertStageAllowed(user, FEATURE_HANDOUT_TYPST);
    return this.handout.generatePdf(user, dto);
  }
}

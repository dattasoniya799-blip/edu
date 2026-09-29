import { Global, Module } from '@nestjs/common';
import type Redis from 'ioredis';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS } from '../redis/redis.module';
import { AiAdminService } from './ai-admin.service';
import { AiController } from './ai.controller';
import { CompanionService } from './features/companion.service';
import { DiagnosisService } from './features/diagnosis.service';
import { LlmPreGradeGateway } from './features/pre-grading.gateway';
import { QaService } from './features/qa.service';
import { CoursewareOutlineService } from './features/courseware-outline.service';
import { LlmGatewayService } from './llm/llm-gateway.service';
import { ArkImageProvider } from './llm/providers/ark-image.provider';
import { BailianCosyVoiceProvider } from './llm/providers/bailian-cosyvoice.provider';
import { MockImageProvider } from './llm/providers/mock-image.provider';
import { MockProvider } from './llm/providers/mock.provider';
import { MockSpeechProvider } from './llm/providers/mock-speech.provider';
import { OpenAiCompatibleImageProvider } from './llm/providers/openai-compatible-image.provider';
import { OpenAiCompatibleProvider } from './llm/providers/openai-compatible.provider';
import { QwenProvider } from './llm/providers/qwen.provider';
import { RouteTableService } from './llm/route-table.service';
import { LocalOcrStub, OCR_SERVICE } from './ocr/ocr.service';

/**
 * AI 网关域(任务卡 A7):供应商抽象 + 路由表 + 计量/额度护栏 + 四能力。
 * - @Global:同 RedisModule 口径的横切服务 —— GradingModule 把 AI_GATEWAY token
 *   绑到本模块导出的 LlmPreGradeGateway(useExisting)即可,无需 imports;
 * - 供应商注册制(工厂内同步 register,A5 worker 起跑前即就绪):
 *   mock(验收用,确定性)+ openai_compatible(真实适配器,原生 fetch,
 *   env 读 LLM_API_KEY/LLM_BASE_URL/LLM_MODEL,不写死厂商);
 *   [2026-08-22 courseware] 另注册**生图**供应商(registerImage,独立注册表):
 *   mock_image + openai_compatible_image + ark_image(后两家共用 env IMAGE_*,由 IMAGE_PROVIDER 选一家
 *   作为 courseware=real 的条目,2026-09-17),供 AI 生成课件逐页出图;
 *   [2026-09-29 M0-3] 另注册 qwen(百炼千问,多模态识图,env DASHSCOPE_*,不进默认路由)
 *   与**语音合成**供应商(registerSpeech,第三张表):mock_speech + bailian_cosyvoice,供 M1 讲题旁白;
 * - 课堂伴学(CompanionService)/学情诊断(DiagnosisService)模板版导出,
 *   供 classroom 等后续任务接线(本卡不改 classroom)。
 */
@Global()
@Module({
  controllers: [AiController],
  providers: [
    RouteTableService,
    MockProvider,
    OpenAiCompatibleProvider,
    MockImageProvider,
    OpenAiCompatibleImageProvider,
    ArkImageProvider,
    QwenProvider,
    MockSpeechProvider,
    BailianCosyVoiceProvider,
    {
      provide: LlmGatewayService,
      inject: [
        PrismaService,
        RouteTableService,
        AuditService,
        REDIS,
        MockProvider,
        OpenAiCompatibleProvider,
        MockImageProvider,
        OpenAiCompatibleImageProvider,
        ArkImageProvider,
        QwenProvider,
        MockSpeechProvider,
        BailianCosyVoiceProvider,
      ],
      useFactory: (
        prisma: PrismaService,
        routes: RouteTableService,
        audit: AuditService,
        redis: Redis,
        mock: MockProvider,
        openai: OpenAiCompatibleProvider,
        mockImage: MockImageProvider,
        openaiImage: OpenAiCompatibleImageProvider,
        arkImage: ArkImageProvider,
        qwen: QwenProvider,
        mockSpeech: MockSpeechProvider,
        cosyVoice: BailianCosyVoiceProvider,
      ) => {
        const gateway = new LlmGatewayService(prisma, routes, audit, redis);
        gateway.register(mock);
        gateway.register(openai);
        gateway.registerImage(mockImage);
        gateway.registerImage(openaiImage);
        gateway.registerImage(arkImage);
        gateway.register(qwen);
        gateway.registerSpeech(mockSpeech);
        gateway.registerSpeech(cosyVoice);
        return gateway;
      },
    },
    { provide: OCR_SERVICE, useClass: LocalOcrStub },
    LlmPreGradeGateway,
    QaService,
    CompanionService,
    DiagnosisService,
    CoursewareOutlineService,
    AiAdminService,
  ],
  exports: [
    LlmGatewayService,
    LlmPreGradeGateway,
    QaService,
    CompanionService,
    DiagnosisService,
    CoursewareOutlineService,
    OpenAiCompatibleProvider,
    AiAdminService,
  ],
})
export class AiModule {}

import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  AssignmentKind,
  ErrorCause,
  GradingAnswerBriefDto,
  GradingItemDto,
  RubricStep,
} from '@jingyun/contracts';
import { dec, num, round1 } from '../common/helpers';
import {
  AssignmentAnchor,
  ownedAssignmentIds,
} from '../assignment/assignment-ownership.util';
import type { JwtUser } from '../auth/auth.service';
import { getJwtSecret } from '../common/env-assert';
import { MasteryQueueService } from '../mastery/mastery.queue';
import { PrismaService } from '../prisma/prisma.service';
import { AccountItem, WrongBookService } from '../wrongbook/wrongbook.service';
import { isOssKeyOwned } from '../upload/oss-key.util';
import { signStorageUrl } from '../upload/storage/storage-sign.util';
import { AI_GATEWAY, AiGateway } from './ai/ai-gateway';
import { BizException, ERR_GRADING_PENDING } from './business.exception';
import { questionNeedsReview } from './formula-blank.util';
import { ReviewDto } from './grading.dto';

export interface PendingGroupDto {
  assignmentId: number;
  paperName: string;
  pendingCount: number;
  aiAvgScore: number | null;
}

type AnswerWithGrading = {
  id: bigint;
  questionId: bigint;
  response: unknown;
  isCorrect: boolean | null;
  score: unknown;
  grading: {
    aiScore: unknown;
    aiSteps: unknown;
    aiErrorTags: unknown;
    finalScore: unknown;
    errorCause: string | null;
    comment: string | null;
  } | null;
};

/** 卷面单题元信息(题型 / 满分 / 是否需复核) */
type PaperQMeta = { type: string; fullScore: number; needsReview: boolean };

/**
 * 批改域(任务卡 A5):
 * - AI 预批 worker 回调 processPreGrade(经 AiGateway,本卡 stub)
 * - 教师复核:pending(按作业聚合)/ answers/:id 详情 / review / finalize
 * - finalize 出分:主观题 final_score → answers.score,attempt 写
 *   score/subjective_score 并置 graded → 错题入账 → 投递 mastery 重算
 * - 客观题专属卷(无 solution 题)在交卷时由 AttemptService 走同一 finalizeAttempt 自动出分
 */
@Injectable()
export class GradingService {
  private readonly logger = new Logger(GradingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cfg: ConfigService,
    private readonly wrongBook: WrongBookService,
    private readonly masteryQueue: MasteryQueueService,
    @Inject(AI_GATEWAY) private readonly ai: AiGateway,
  ) {}

  // ================= AI 预批(BullMQ worker 回调) =================

  /** pre_grading 任务体:OCR 占位文本 + 参考答案 + rubric → AiGateway → grading_records */
  async processPreGrade(answerId: number, orgId: number): Promise<void> {
    const ans = await this.prisma.client.answer.findFirst({ where: { id: BigInt(answerId) } });
    if (!ans) return; // 作答已被清理,任务作废
    const question = await this.prisma.client.question.findFirst({
      where: { id: ans.questionId },
      select: { type: true, answer: true, rubric: true, analysisLatex: true },
    });
    // solution 大题不跑 AI 预批(仅进教师人工复核);blank 仅公式填空(参考答案含 LaTeX)走预批。
    // 即便有历史/误投的 solution 预批任务到达,这里也短路,保证大题绝不被 AI 预批。
    if (!question || question.type === 'solution' || !questionNeedsReview(question.type, question.answer))
      return;

    const resp = ans.response as
      | { text?: string; photoOssKey?: string; texts?: string[] }
      | null;
    // 公式填空:OCR 文本 = 学生各空作答;参考答案 = 题目各空参考(均按空拼接,供真实 OCR/AI 用)
    const ocrText =
      question.type === 'blank'
        ? (Array.isArray(resp?.texts) ? resp.texts : []).join(' | ')
        : typeof resp?.text === 'string'
          ? resp.text
          : `[photo:${resp?.photoOssKey ?? ''}]`;
    let referenceAnswer =
      question.type === 'blank'
        ? ((question.answer as { texts?: string[] } | null)?.texts ?? []).join(' | ')
        : ((question.answer as { referenceLatex?: string } | null)?.referenceLatex ?? '');
    const analysisText = question.analysisLatex?.trim() ?? '';
    if ((!referenceAnswer.trim() || referenceAnswer.includes('见解析')) && analysisText) {
      referenceAnswer = referenceAnswer.trim()
        ? `${referenceAnswer}（解析参考：${analysisText}）`
        : `见解析（解析参考：${analysisText}）`;
    }
    // FIXB · B1:公式填空普遍无 rubric(题库 rubric=[]),而预批提示词规定
    // ai_score=通过 rubric 步骤分值之和 → 空 rubric 必然恒 0 分,正确作答也被标「AI 0分」误导教师。
    // rubric 为空时合成单步评分标准:对照参考答案给 满分/0;满分口径 = 该题在本卷的
    // paper_questions.score(经 answer→attempt→assignment.paperId 定位,与 review/finalize
    // 的 fullScore 同源)。题目自带 rubric 时行为不变。
    let rubric = (question.rubric as unknown as RubricStep[]) ?? [];
    if (!rubric.length) {
      rubric = [
        {
          step: 1,
          desc: '最终结果与参考答案一致(等价形式亦视为正确)',
          score: await this.answerFullScore(ans.attemptId, ans.questionId),
        },
      ];
    }
    const out = await this.ai.preGrade(
      { ocrText, referenceAnswer, rubric },
      { orgId, feature: 'pre_grading' },
    );
    // 只写 AI 字段,不覆盖教师 final_score(教师先复核、AI 后到的场景)
    await this.prisma.client.gradingRecord.upsert({
      where: { answerId: ans.id },
      update: { aiScore: out.aiScore, aiSteps: out.steps as never, aiErrorTags: out.errorTags },
      create: {
        answerId: ans.id,
        aiScore: out.aiScore,
        aiSteps: out.steps as never,
        aiErrorTags: out.errorTags,
      } as never,
    });
  }

  // ================= 教师复核 =================

  /**
   * GET /grading/pending:待教师处理的作业,按作业聚合(仅归属当前教师的作业)。
   * S3(M3):列表不再依赖"有待批主观题"—— 凡有 submitted(未 finalize)attempt 的作业都进列表,
   * 即使 pendingCount=0(学生跳过没答主观题,无待复核作答行)。否则这类作业永不出现在批改入口、
   * 教师无从 finalize,学生永挂 submitted。纯客观卷交卷即自动出分(graded),不会停在 submitted,
   * 故不会污染列表;wrong_redo 等 teacherId=null 无锚点的自发作业经归属过滤天然不可见。
   * pendingCount = 该作业下未复核的 solution/公式填空作答数(可为 0);aiAvgScore 同口径。
   */
  async pending(user: JwtUser): Promise<PendingGroupDto[]> {
    // 1) 有 submitted(未 finalize)attempt 的作业全集 —— 每份都需教师 finalize,哪怕 0 待批
    const submittedAssignments = await this.prisma.client.attempt.findMany({
      where: { status: 'submitted' },
      distinct: ['assignmentId'],
      select: {
        assignment: {
          select: {
            id: true,
            teacherId: true,
            lessonId: true,
            target: true,
            paper: { select: { name: true } },
          },
        },
      },
    });
    // 2) submitted attempt 中未判定的作答(isCorrect=null)→ 计 pendingCount / aiAvgScore
    const rows = await this.prisma.client.answer.findMany({
      where: { isCorrect: null, attempt: { status: 'submitted' } },
      select: {
        questionId: true,
        grading: { select: { aiScore: true, finalScore: true } },
        attempt: { select: { assignmentId: true } },
      },
    });
    // 归属过滤(统一规则,见 assignment-ownership.util):teacherId=本人,
    // 或 teacherId 为空且 course 锚点属本人;学生自发(无 teacher 无锚点,如 wrong_redo)任何教师不可见。
    const assignments = [
      ...new Map(submittedAssignments.map((a) => [String(a.assignment.id), a.assignment])).values(),
    ];
    const owned = await ownedAssignmentIds(this.prisma.client, user, assignments);
    const ownable = (assignmentId: bigint): boolean => owned.has(String(assignmentId));
    // 待复核题 = solution + 公式填空(均 isCorrect=null);需按题目 answer 判定公式填空
    const reviewIds = new Set(
      (
        await this.prisma.client.question.findMany({
          where: { id: { in: [...new Set(rows.map((r) => r.questionId))] } },
          select: { id: true, type: true, answer: true },
        })
      )
        .filter((q) => questionNeedsReview(q.type, q.answer))
        .map((q) => String(q.id)),
    );
    const groups = new Map<
      string,
      { assignmentId: number; paperName: string; pendingCount: number; aiScores: number[] }
    >();
    // 先为每份归属本人、有 submitted attempt 的作业建组(pendingCount 起点 0)
    for (const a of assignments) {
      if (!ownable(a.id)) continue;
      groups.set(String(a.id), {
        assignmentId: num(a.id),
        paperName: a.paper.name,
        pendingCount: 0,
        aiScores: [],
      });
    }
    for (const r of rows) {
      if (!reviewIds.has(String(r.questionId))) continue;
      const g = groups.get(String(r.attempt.assignmentId)); // 仅归属本人的作业有组
      if (!g) continue;
      if (r.grading?.finalScore != null) continue; // 已复核
      g.pendingCount += 1;
      const aiScore = dec(r.grading?.aiScore);
      if (aiScore != null) g.aiScores.push(aiScore);
    }
    return [...groups.values()]
      .sort((a, b) => a.assignmentId - b.assignmentId)
      .map((g) => ({
        assignmentId: g.assignmentId,
        paperName: g.paperName,
        pendingCount: g.pendingCount,
        aiAvgScore: g.aiScores.length
          ? round1(g.aiScores.reduce((s, x) => s + x, 0) / g.aiScores.length)
          : null,
      }));
  }

  /**
   * GET /grading/assignments/:id/answers:某作业逐题作答名单(供教师在复核页切换)。
   * 口径与 /grading/pending、/grading/answers/:id 一致 —— 只含走复核管线的题(solution + 公式填空);
   * 统计 submitted/graded 两态 attempt 的作答。status='graded' = grading_records.final_score 已写
   * 或 answer 已出分(answers.score 非空);否则 'pending'。?status 过滤同义。跨租户作业 → 404。
   */
  async assignmentAnswers(
    user: JwtUser,
    assignmentId: number,
    status?: 'pending' | 'graded',
  ): Promise<GradingAnswerBriefDto[]> {
    const assignment = await this.mustAssignment(user, assignmentId);
    // 卷面 seq 与满分映射(逐题作答按题序展示)
    const pqs = await this.prisma.client.paperQuestion.findMany({
      where: { paperId: assignment.paperId },
      select: { questionId: true, seq: true, score: true },
    });
    const seqByQuestion = new Map(pqs.map((pq) => [String(pq.questionId), pq.seq]));
    const fullScoreByQuestion = new Map(
      pqs.map((pq) => [String(pq.questionId), dec(pq.score) ?? 0]),
    );
    // 走复核管线的题(solution + 公式填空)
    const reviewIds = new Set(
      (
        await this.prisma.client.question.findMany({
          where: { id: { in: pqs.map((pq) => pq.questionId) } },
          select: { id: true, type: true, answer: true },
        })
      )
        .filter((q) => questionNeedsReview(q.type, q.answer))
        .map((q) => String(q.id)),
    );
    if (!reviewIds.size) return [];

    const answers = await this.prisma.client.answer.findMany({
      where: {
        questionId: { in: [...reviewIds].map((id) => BigInt(id)) },
        attempt: { assignmentId: BigInt(assignmentId), status: { in: ['submitted', 'graded'] } },
      },
      select: {
        id: true,
        questionId: true,
        score: true,
        grading: { select: { aiScore: true, finalScore: true, errorCause: true } },
        attempt: { select: { status: true, student: { select: { id: true, name: true } } } },
      },
    });

    const studentIds = [...new Set(answers.map((a) => a.attempt.student.id))];
    const wrongEntries =
      answers.length && studentIds.length
        ? await this.prisma.client.wrongBookEntry.findMany({
            where: {
              studentId: { in: studentIds },
              questionId: { in: [...reviewIds].map((id) => BigInt(id)) },
            },
            select: { studentId: true, questionId: true, errorCause: true, errorCauseBy: true },
          })
        : [];
    const teacherCauseBySQ = new Map(
      wrongEntries
        .filter((w) => w.errorCause != null && w.errorCauseBy === 'teacher')
        .map((w) => [`${w.studentId}:${w.questionId}`, w.errorCause as ErrorCause]),
    );

    const briefs: GradingAnswerBriefDto[] = answers.map((a) => {
      // 已复核 = grading.final_score 已写 或 该作答已出分(answers.score 非空)
      const finalScoreVal = dec(a.grading?.finalScore);
      const graded = finalScoreVal != null || dec(a.score) != null;
      const fullScore = fullScoreByQuestion.get(String(a.questionId)) ?? 0;
      const isFullScore = finalScoreVal != null && finalScoreVal >= fullScore;
      const gradingCause = (a.grading?.errorCause as ErrorCause | null) ?? null;
      const wrongTeacherCause =
        a.attempt.status === 'graded'
          ? (teacherCauseBySQ.get(`${a.attempt.student.id}:${a.questionId}`) ?? null)
          : null;
      const errorCause = isFullScore ? undefined : (gradingCause ?? wrongTeacherCause ?? undefined);
      return {
        answerId: num(a.id),
        studentId: num(a.attempt.student.id),
        studentName: a.attempt.student.name,
        questionId: num(a.questionId),
        seq: seqByQuestion.get(String(a.questionId)) ?? 0,
        status: graded ? 'graded' : 'pending',
        aiScore: dec(a.grading?.aiScore),
        finalScore: finalScoreVal,
        ...(errorCause ? { errorCause } : {}),
      };
    });
    return briefs
      .filter((b) => status == null || b.status === status)
      .sort((x, y) => x.seq - y.seq || x.studentId - y.studentId);
  }

  /** GET /grading/answers/:id:原稿(签名 URL)+ AI 预批 + rubric */
  async answerDetail(user: JwtUser, id: number): Promise<GradingItemDto> {
    const ans = await this.prisma.client.answer.findFirst({
      where: { id: BigInt(id) },
      include: {
        grading: true,
        attempt: {
          select: {
            status: true,
            student: { select: { id: true, name: true } },
            assignment: {
              select: { id: true, teacherId: true, lessonId: true, target: true, paperId: true },
            },
          },
        },
      },
    });
    if (!ans) throw new NotFoundException('作答不存在');
    await this.assertAssignmentOwned(user, ans.attempt.assignment); // 归属:teacher 锚点统一规则
    const [question, pq, wrongEntry] = await Promise.all([
      this.prisma.client.question.findFirst({
        where: { id: ans.questionId },
        select: { stemLatex: true, rubric: true, answer: true },
      }),
      this.prisma.client.paperQuestion.findFirst({
        where: { paperId: ans.attempt.assignment.paperId, questionId: ans.questionId },
        select: { score: true },
      }),
      this.prisma.client.wrongBookEntry.findFirst({
        where: { studentId: ans.attempt.student.id, questionId: ans.questionId },
        select: { errorCause: true, errorCauseBy: true },
      }),
    ]);
    if (!question) throw new NotFoundException('题目不存在');
    const resp = ans.response as
      | { text?: string; photoOssKey?: string; texts?: string[] }
      | null;
    // 公式填空无 photo/text,各空作答拼接到 textResponse 供教师查看
    const textResponse =
      resp?.text ?? (Array.isArray(resp?.texts) ? resp.texts.join(' | ') : null);
    const finalScoreVal = dec(ans.grading?.finalScore);
    const fullScore = dec(pq?.score) ?? 0;
    const rawRubric = (question.rubric as unknown as RubricStep[]) ?? [];
    let rubric: RubricStep[] = rawRubric;
    if (rawRubric.length === 0 && fullScore > 0) {
      const rawAns = question.answer as { texts?: string[]; referenceLatex?: string } | null;
      const ansText =
        Array.isArray(rawAns?.texts) && rawAns.texts.length > 0
          ? rawAns.texts.filter((t) => typeof t === 'string' && t.trim()).join('；')
          : typeof rawAns?.referenceLatex === 'string' && rawAns.referenceLatex.trim()
            ? rawAns.referenceLatex.trim()
            : '';
      rubric = [
        {
          step: 1,
          desc: ansText ? `参考答案：${ansText}` : '对照参考答案与解析赋分',
          score: fullScore,
        },
      ];
    }
    const isFullScore = finalScoreVal != null && finalScoreVal >= fullScore;
    const gradingCause = (ans.grading?.errorCause as ErrorCause | null) ?? null;
    const wrongTeacherCause =
      ans.attempt.status === 'graded' && wrongEntry?.errorCauseBy === 'teacher'
        ? ((wrongEntry.errorCause as ErrorCause | null) ?? null)
        : null;
    const teacherErrorCause = isFullScore
      ? undefined
      : (gradingCause ?? wrongTeacherCause ?? undefined);
    const studentErrorCause =
      wrongEntry?.errorCauseBy === 'student' && wrongEntry.errorCause
        ? (wrongEntry.errorCause as ErrorCause)
        : undefined;
    return {
      answerId: num(ans.id),
      studentId: num(ans.attempt.student.id),
      studentName: ans.attempt.student.name,
      questionId: num(ans.questionId),
      stemLatex: question.stemLatex,
      rubric,
      photoUrl: resp?.photoOssKey ? this.signPhotoUrl(resp.photoOssKey, user.orgId) : null,
      textResponse,
      aiScore: dec(ans.grading?.aiScore),
      aiSteps: (ans.grading?.aiSteps as GradingItemDto['aiSteps']) ?? [],
      aiErrorTags: (ans.grading?.aiErrorTags as string[]) ?? [],
      finalScore: finalScoreVal,
      comment: ans.grading?.comment ?? null,
      ...(teacherErrorCause ? { errorCause: teacherErrorCause } : {}),
      ...(studentErrorCause ? { studentErrorCause } : {}),
    };
  }

  /** PUT /grading/answers/:id/review:确认得分与评语(允许先于 AI 预批) */
  async review(user: JwtUser, id: number, dto: ReviewDto): Promise<null> {
    const ans = await this.prisma.client.answer.findFirst({
      where: { id: BigInt(id) },
      select: {
        id: true,
        questionId: true,
        attempt: {
          select: {
            id: true,
            studentId: true,
            status: true,
            objectiveScore: true,
            assignment: {
              select: { id: true, teacherId: true, lessonId: true, target: true, paperId: true },
            },
          },
        },
      },
    });
    if (!ans) throw new NotFoundException('作答不存在');
    await this.assertAssignmentOwned(user, ans.attempt.assignment); // 归属:teacher 锚点统一规则
    const question = await this.prisma.client.question.findFirst({
      where: { id: ans.questionId },
      select: { type: true, answer: true },
    });
    if (!question || !questionNeedsReview(question.type, question.answer))
      throw new BadRequestException('仅主观题或公式填空需要复核');
    const pq = await this.prisma.client.paperQuestion.findFirst({
      where: { paperId: ans.attempt.assignment.paperId, questionId: ans.questionId },
      select: { score: true },
    });
    const fullScore = dec(pq?.score) ?? 0;
    if (dto.finalScore < 0 || dto.finalScore > fullScore)
      throw new BadRequestException(`finalScore 必须在 0 ~ ${fullScore} 之间`);

    const isFullScore = dto.finalScore >= fullScore;
    const gradingCauseUpdate = isFullScore
      ? { errorCause: null }
      : dto.errorCause !== undefined
        ? { errorCause: dto.errorCause }
        : {};
    const gradingCauseCreate = isFullScore ? null : (dto.errorCause ?? null);

    await this.prisma.client.gradingRecord.upsert({
      where: { answerId: ans.id },
      update: {
        finalScore: dto.finalScore,
        comment: dto.comment ?? null,
        reviewerId: BigInt(user.uid),
        reviewedAt: new Date(),
        ...gradingCauseUpdate,
      },
      create: {
        answerId: ans.id,
        finalScore: dto.finalScore,
        comment: dto.comment ?? null,
        errorCause: gradingCauseCreate,
        reviewerId: BigInt(user.uid),
        reviewedAt: new Date(),
      } as never,
    });

    // S-3 & C-5:尚未 finalize 出分前严禁写入错题本,仅暂存于 GradingRecord.errorCause
    if (ans.attempt.status !== 'graded') {
      if (isFullScore) {
        await this.prisma.client.wrongBookEntry.deleteMany({
          where: { studentId: ans.attempt.studentId, questionId: ans.questionId, wrongCount: 0 },
        });
      }
      return null;
    }

    // 已出分(graded)后重审:同步维护错题本教师错因与分数
    if (isFullScore) {
      await this.prisma.client.wrongBookEntry.deleteMany({
        where: { studentId: ans.attempt.studentId, questionId: ans.questionId, wrongCount: 0 },
      });
      const existingWrong = await this.prisma.client.wrongBookEntry.findFirst({
        where: { studentId: ans.attempt.studentId, questionId: ans.questionId },
        select: { id: true, errorCauseBy: true },
      });
      if (existingWrong && existingWrong.errorCauseBy === 'teacher') {
        await this.prisma.client.wrongBookEntry.update({
          where: { id: existingWrong.id },
          data: { errorCause: null, errorCauseBy: null, errorCauseAt: null },
        });
      }
    } else if (dto.errorCause !== undefined) {
      const existingWrong = await this.prisma.client.wrongBookEntry.findFirst({
        where: { studentId: ans.attempt.studentId, questionId: ans.questionId },
        select: { id: true, errorCauseBy: true },
      });
      if (dto.errorCause === null) {
        if (existingWrong && existingWrong.errorCauseBy === 'teacher') {
          await this.prisma.client.wrongBookEntry.update({
            where: { id: existingWrong.id },
            data: { errorCause: null, errorCauseBy: null, errorCauseAt: null },
          });
        }
      } else {
        const causeNow = new Date();
        if (existingWrong) {
          await this.prisma.client.wrongBookEntry.update({
            where: { id: existingWrong.id },
            data: {
              errorCause: dto.errorCause,
              errorCauseBy: 'teacher',
              errorCauseAt: causeNow,
            },
          });
        } else {
          await this.prisma.client.wrongBookEntry.create({
            data: {
              studentId: ans.attempt.studentId,
              questionId: ans.questionId,
              sourceAnswerId: ans.id,
              wrongCount: 1,
              errorTags: [],
              errorCause: dto.errorCause,
              errorCauseBy: 'teacher',
              errorCauseAt: causeNow,
              status: 'open',
            } as never,
          });
        }
      }
    }

    // 对已出分(graded)的作答再次 review:回写 answers.score 并重算 attempt 分数,
    // 避免「批改详情分」与「学生成绩分」分叉(尚未 finalize 的 submitted 态仍由 finalize 统一出分)。
    await this.resyncGradedAnswer(
      ans.id,
      question.type,
      dto.finalScore,
      fullScore,
      ans.attempt.id,
      ans.attempt.assignment.paperId,
      dec(ans.attempt.objectiveScore) ?? 0,
    );
    return null;
  }

  /**
   * 已 graded 作答的复核分回写 + attempt 重算(口径同 settleAttempt):
   * - 该作答:answers.score = finalScore;公式填空(blank)同步回填 is_correct(满分=对);
   * - 该 attempt:subjective = 各需复核题复核分之和,score = objective + subjective。
   * 注:不重跑错题入账 / 掌握度(最小修正,见 README · REV-back #7);仅消除分数分叉。
   */
  private async resyncGradedAnswer(
    answerId: bigint,
    type: string,
    finalScore: number,
    fullScore: number,
    attemptId: bigint,
    paperId: bigint,
    objective: number,
  ): Promise<void> {
    const data: { score: number; isCorrect?: boolean } = { score: finalScore };
    if (type === 'blank') data.isCorrect = finalScore >= fullScore;

    const meta = await this.paperMeta(paperId);
    const answers = await this.prisma.client.answer.findMany({
      where: { attemptId },
      select: { id: true, questionId: true, grading: { select: { finalScore: true } } },
    });
    const hasReview = [...meta.values()].some((m) => m.needsReview);
    let subjective: number | null = null;
    for (const a of answers) {
      if (!meta.get(String(a.questionId))?.needsReview) continue;
      // 当前作答的复核分尚未落 grading_records(本次刚改)→ 用入参 finalScore
      const fs = a.id === answerId ? finalScore : dec(a.grading?.finalScore);
      if (fs != null) subjective = round1((subjective ?? 0) + fs);
    }
    if (hasReview && subjective == null) subjective = 0;
    // 包事务防交错(sec-back · #5):作答回写分与 attempt 重算一并提交
    await this.prisma.client.$transaction(async (tx) => {
      await tx.answer.update({ where: { id: answerId }, data });
      await tx.attempt.update({
        where: { id: attemptId },
        data: { subjectiveScore: subjective, score: round1(objective + (subjective ?? 0)) },
      });
    });
  }

  /** POST /grading/assignments/:id/finalize:出分(全部主观题须已复核,否则 4501) */
  async finalizeAssignment(user: JwtUser, assignmentId: number): Promise<null> {
    const assignment = await this.mustAssignment(user, assignmentId);
    const attempts = await this.prisma.client.attempt.findMany({
      where: { assignmentId: assignment.id, status: 'submitted' },
      include: { answers: { include: { grading: true } } },
    });
    if (!attempts.length) return null;

    const meta = await this.paperMeta(assignment.paperId);
    const pendingAnswerIds: number[] = [];
    for (const at of attempts) {
      for (const a of at.answers) {
        if (meta.get(String(a.questionId))?.needsReview && dec(a.grading?.finalScore) == null)
          pendingAnswerIds.push(num(a.id));
      }
    }
    if (pendingAnswerIds.length)
      throw new BizException(ERR_GRADING_PENDING, '仍有主观题/公式填空未复核,请先 review', {
        pendingAnswerIds,
      });

    for (const at of attempts) {
      await this.settleAttempt(at, assignment.kind, meta, assignment);
    }
    return null;
  }

  /**
   * 交卷自动出分入口(AttemptService 调用):卷面无主观题时直接走 finalize 流水线。
   * 与教师 finalize 共用 settleAttempt,保证错题/掌握度口径一致。
   */
  async finalizeAttempt(attemptId: bigint): Promise<void> {
    const at = await this.prisma.client.attempt.findFirst({
      where: { id: attemptId, status: 'submitted' },
      include: {
        answers: { include: { grading: true } },
        assignment: { select: { id: true, kind: true, paperId: true, lessonId: true, teacherId: true } },
      },
    });
    if (!at) return;
    const meta = await this.paperMeta(at.assignment.paperId);
    await this.settleAttempt(at, at.assignment.kind, meta, at.assignment);
  }

  /**
   * 客观题错题在**交卷时**即时入账(2026-09-02 走查 F-1 拍板):含解答题 / 公式填空的卷要等教师复核才出分,
   * 此前答错的客观题也要等到那时才进错题本,学生交卷后看不到刚错的题。
   * 口径:AttemptService.submit 在「卷面含需复核题」时调用本方法只入账客观题;之后 settleAttempt 对同一
   * attempt 只入账需复核题(见 hasReview 分支),二者互斥,不重复计数。纯客观卷仍走 finalizeAttempt 一次性入账。
   */
  async accountObjectiveOnSubmit(attemptId: bigint): Promise<void> {
    const at = await this.prisma.client.attempt.findFirst({
      where: { id: attemptId, status: 'submitted' },
      include: { answers: true, assignment: { select: { id: true, kind: true, paperId: true } } },
    });
    if (!at) return;
    const meta = await this.paperMeta(at.assignment.paperId);
    const items: AccountItem[] = [];
    for (const a of at.answers) {
      const m = meta.get(String(a.questionId));
      if (!m || m.needsReview) continue;
      items.push({
        answerId: a.id, questionId: a.questionId, isCorrect: a.isCorrect, finalScore: null,
        fullScore: m.fullScore, type: m.type, needsReview: false, errorTags: [],
      });
    }
    if (items.length) {
      await this.wrongBook.accountAttempt(at.studentId, at.assignment.kind, items, at.assignment.id);
    }
  }

  /**
   * FIXB · B2:课堂 ended 结算入口(ClassroomService.settle 调用)——
   * 把本讲全部 in_class attempts 统一提交并入账,修复「summary 宣称 wrongBookAdded、
   * 学生端明示已收录,但 in_class attempt 永挂 in_progress、错题本实际零入账」的断裂:
   * - in_progress → CAS(updateMany in_progress→submitted)提交:objective=已判定题得分和,
   *   口径同 AttemptService.submit;与学生并发 REST 交卷的既有防线天然兼容(输者放弃);
   * - 已 submitted(含刚提交的)→ finalizeAttempt:其内 settleAttempt 原子夺取
   *   submitted→graded,客观题按已有判定结果入错题本与掌握度(恰好一次);
   *   需复核题(solution/公式填空)无复核分 → 不计分(subjective 汇总为 0)、
   *   不入错题本,attempt 直达 graded 终态,不留 submitted 无人批的悬挂状态。
   */
  async settleInClassAttempts(lessonId: bigint): Promise<void> {
    const assignments = await this.prisma.client.assignment.findMany({
      where: { lessonId, kind: 'in_class' },
      select: { id: true },
    });
    if (!assignments.length) return;
    const attempts = await this.prisma.client.attempt.findMany({
      where: {
        assignmentId: { in: assignments.map((a) => a.id) },
        status: { in: ['in_progress', 'submitted'] },
      },
      include: { answers: { select: { isCorrect: true, score: true } } },
    });
    for (const at of attempts) {
      try {
        if (at.status === 'in_progress') {
          // 客观分口径同 AttemptService.submit:已判定(isCorrect 非空)题的得分求和
          const objective = round1(
            at.answers.reduce((s, a) => s + (a.isCorrect != null ? (dec(a.score) ?? 0) : 0), 0),
          );
          const now = new Date();
          const claimed = await this.prisma.client.attempt.updateMany({
            where: { id: at.id, status: 'in_progress' },
            data: {
              status: 'submitted',
              submittedAt: now,
              objectiveScore: objective,
              durationSec: Math.max(0, Math.round((now.getTime() - at.startedAt.getTime()) / 1000)),
            },
          });
          // 凡是把 attempt 转成 submitted 的一方,都负责客观题即时入账(与 AttemptService.submit 同口径);
          // 含需复核题时 settleAttempt 只再入账需复核题,故这里必须先补客观题,否则课堂随堂练的客观错题会漏账
          if (claimed.count === 1 && (await this.paperNeedsReview(at.assignmentId))) {
            await this.accountObjectiveOnSubmit(at.id);
          }
        }
        // submitted→graded 由 finalizeAttempt 内的原子夺取保证错题入账/掌握度恰好一次
        await this.finalizeAttempt(at.id);
      } catch (err) {
        this.logger.error(
          `settleInClassAttempts failed for attempt=${at.id} (lesson=${lessonId})`,
          err instanceof Error ? err.stack : String(err),
        );
      }
    }
  }

  // ================= 内部 =================

  /** 某次作答对应题目的卷面满分(answer→attempt→assignment.paperId→paper_questions.score) */
  private async answerFullScore(attemptId: bigint, questionId: bigint): Promise<number> {
    const at = await this.prisma.client.attempt.findFirst({
      where: { id: attemptId },
      select: { assignment: { select: { paperId: true } } },
    });
    const pq = at
      ? await this.prisma.client.paperQuestion.findFirst({
          where: { paperId: at.assignment.paperId, questionId },
          select: { score: true },
        })
      : null;
    return dec(pq?.score) ?? 0;
  }

  /** 单次作答出分:汇总主观分 → attempt graded → 错题入账 → mastery 任务 */
  private async settleAttempt(
    at: { id: bigint; studentId: bigint; orgId: bigint; objectiveScore: unknown; answers: AnswerWithGrading[] },
    kind: AssignmentKind,
    meta: Map<string, PaperQMeta>,
    source: { id: bigint; lessonId: bigint | null; paperId: bigint; teacherId: bigint | null } | null = null,
  ): Promise<void> {
    let subjective: number | null = null;
    const hasReview = [...meta.values()].some((m) => m.needsReview);
    const items: AccountItem[] = [];
    // 先在内存里算好各需复核题的 answers.score / is_correct 回写(不落库)
    const answerUpdates: { id: bigint; data: { score: number; isCorrect?: boolean } }[] = [];

    for (const a of at.answers) {
      const m = meta.get(String(a.questionId));
      if (!m) continue;
      // 需复核题(solution / 公式填空)用复核分;否则客观题保持 null(用 isCorrect)
      const finalScore = m.needsReview ? dec(a.grading?.finalScore) : null;
      let isCorrect = a.isCorrect;
      if (m.needsReview && finalScore != null) {
        subjective = round1((subjective ?? 0) + finalScore);
        // 复核分落到 answers.score(出分对学生可见)
        const data: { score: number; isCorrect?: boolean } = { score: finalScore };
        // 公式填空本质是客观题:回填 is_correct(满分=对)以纳入掌握度样本;
        // solution 是主观题,is_correct 恒 NULL 不入掌握度样本(沿用 A5 口径)
        if (m.type === 'blank') {
          isCorrect = finalScore >= m.fullScore;
          data.isCorrect = isCorrect;
        }
        answerUpdates.push({ id: a.id, data });
      }
      items.push({
        answerId: a.id,
        questionId: a.questionId,
        isCorrect,
        finalScore,
        fullScore: m.fullScore,
        type: m.type,
        needsReview: m.needsReview,
        errorTags: (a.grading?.aiErrorTags as string[]) ?? [],
        teacherErrorCause: (a.grading?.errorCause as ErrorCause | null) ?? null,
      });
    }
    if (hasReview && subjective == null) subjective = 0;
    const objective = dec(at.objectiveScore) ?? 0;

    // 并发安全(sec-back · #5):原子夺取 submitted→graded,并把结算写入并入同一事务。
    // finalizeAssignment(逐个 settle)的并发、submit 自动出分的并发、教师 finalize 与
    // 自动出分交错,都只有夺到这次状态转换(count===1)的请求继续执行 ——
    // 错题入账(wrongbook.increment 非幂等)与 mastery 重算因此恰好执行一次。
    const won = await this.prisma.client.$transaction(async (tx) => {
      const claim = await tx.attempt.updateMany({
        where: { id: at.id, status: 'submitted' },
        data: {
          status: 'graded',
          subjectiveScore: subjective,
          score: round1(objective + (subjective ?? 0)),
        },
      });
      if (claim.count !== 1) return false; // 已被并发请求结算,放弃
      for (const u of answerUpdates) await tx.answer.update({ where: { id: u.id }, data: u.data });
      return true;
    });
    if (!won) return;

    // 含需复核题的卷:客观题已在交卷时入账(accountObjectiveOnSubmit),这里只入账需复核题,避免重复计数;
    // 纯客观卷(自动出分)一次性全部入账。
    await this.wrongBook.accountAttempt(
      at.studentId,
      kind,
      hasReview ? items.filter((i) => i.needsReview) : items,
      source?.id,
    );
    // 课后作业出分 → 按本次答错的客观题为该生生成「订正」作业(F-5;幂等,见 WrongBookService)
    if (kind === 'homework' && source) {
      const wrongObjective = items
        .filter((i) => !i.needsReview && i.isCorrect === false)
        .map((i) => ({ questionId: i.questionId, answerId: i.answerId }));
      await this.wrongBook.createCorrectionForAttempt(at.studentId, source, wrongObjective);
    }
    await this.masteryQueue.enqueue(num(at.orgId), num(at.studentId));
  }

  /** 该作业的卷面是否含需复核题(决定交卷时是否要先入账客观题) */
  private async paperNeedsReview(assignmentId: bigint): Promise<boolean> {
    const asg = await this.prisma.client.assignment.findFirst({ where: { id: assignmentId }, select: { paperId: true } });
    if (!asg) return false;
    const meta = await this.paperMeta(asg.paperId);
    return [...meta.values()].some((m) => m.needsReview);
  }

  /** 卷面题型/满分/是否需复核表(needsReview = solution 或 公式填空) */
  private async paperMeta(paperId: bigint): Promise<Map<string, PaperQMeta>> {
    const pqs = await this.prisma.client.paperQuestion.findMany({
      where: { paperId },
      select: {
        questionId: true,
        score: true,
        question: { select: { type: true, answer: true } },
      },
    });
    return new Map(
      pqs.map((pq) => [
        String(pq.questionId),
        {
          type: pq.question.type,
          fullScore: dec(pq.score) ?? 0,
          needsReview: questionNeedsReview(pq.question.type, pq.question.answer),
        },
      ]),
    );
  }

  private async mustAssignment(user: JwtUser, id: number) {
    const assignment = await this.prisma.client.assignment.findFirst({
      where: { id: BigInt(id) },
      select: { id: true, kind: true, paperId: true, teacherId: true, lessonId: true, target: true },
    });
    if (!assignment) throw new NotFoundException('作业不存在');
    await this.assertAssignmentOwned(user, assignment);
    return assignment;
  }

  // ---------------- 批改归属(teacher 锚点统一规则,经用户批准的 schema 变更)----------------

  /**
   * 作业归属断言(统一规则,见 assignment-ownership.util):
   * teacherId=本人,或 teacherId 为空且 course 锚点课程属本人,否则 404(不泄露存在性)。
   * 学生自发作业(teacherId 为空且无锚点,如 wrong_redo)→ 任何教师 404。
   */
  private async assertAssignmentOwned(user: JwtUser, assignment: AssignmentAnchor): Promise<void> {
    const owned = await ownedAssignmentIds(this.prisma.client, user, [assignment]);
    if (!owned.has(String(assignment.id))) throw new NotFoundException('作业不存在');
  }

  /**
   * 手写原稿签名 URL(短时效 10 分钟):FIX4 · #2 起复用 signStorageUrl,URL 指向
   * @Public GET /api/v1/storage/*(StorageDownloadController),修复此前 /storage 无路由 → 404。
   * HMAC 算法/secret 不变;生产切 OSS 时由 storage 适配器换成真实签名 URL,字段形状不变。
   */
  private signPhotoUrl(ossKey: string, orgId: number): string | null {
    // 纵深防御(sec-back · #6):签名前校验 ossKey 属本机构 answer_photo 前缀。
    // 读/签名端软失败——不合规(历史脏数据/越权写入/跨租户)直接不签发(返回 null),
    // 既杜绝跨租户原稿被签出可访问 URL,又不让历史脏 key 403 掉整张批改详情(摄入端 submit 已硬拒 400)。
    if (!isOssKeyOwned(ossKey, orgId, ['answer_photo'])) return null;
    const base = this.cfg.get<string>(
      'UPLOAD_PUBLIC_BASE',
      `http://127.0.0.1:${this.cfg.get('PORT', '3000')}`,
    );
    const secret = getJwtSecret(this.cfg);
    return signStorageUrl(base, secret, ossKey);
  }
}

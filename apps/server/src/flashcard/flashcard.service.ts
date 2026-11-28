import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import type Redis from 'ioredis';
import type {
  AssignmentDto,
  FlashcardRating,
  KpNodeMetaDto,
  QuestionFigure,
  QuestionType,
  RateFlashcardResultDto,
  ReviewCardDto,
  ReviewCardKind,
  TodayFlashcardsDto,
} from '@jingyun/contracts';
import { createEmptyCard, fsrs, Rating, State, type Card, type Grade } from 'ts-fsrs';
import { dec, iso, num, utcDayStart } from '../common/helpers';
import type { JwtUser } from '../auth/auth.service';
import { FEATURE_FLASHCARD_FSRS } from '../features/feature-catalog';
import { FeatureGateService } from '../features/feature-gate.service';
import { questionNeedsReview } from '../grading/formula-blank.util';
import {
  getInFlightHomeworkQuestionIds,
  stripAnalysisFigures,
} from '../lecture/in-flight-homework.util';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS } from '../redis/redis.module';
import {
  RateFlashcardDto,
  ReviewAssignmentDto,
  TodayFlashcardsQueryDto,
} from './flashcard.dto';

const FSRS_SCHEDULER = fsrs();
const DAILY_NEW_CARD_LIMIT = 10;
const RELEASE_LOCK_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;

const RATING_MAP: Record<FlashcardRating, Grade> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
};

const SEEDABLE_CATEGORIES = new Set([
  'kp',
  'method',
  '知识点',
  '方法',
  '知识清单',
  '方法清单',
]);

const REVIEW_CARD_INCLUDE = {
  kpNode: { select: { code: true, name: true, graph: { select: { subject: true } } } },
  question: {
    select: {
      type: true,
      figures: true,
      options: {
        orderBy: { label: 'asc' as const },
        select: { label: true, contentLatex: true },
      },
    },
  },
} satisfies Prisma.ReviewCardInclude;

type ReviewCardRow = Prisma.ReviewCardGetPayload<{
  include: typeof REVIEW_CARD_INCLUDE;
}>;

function toFsrsCard(row: {
  due: Date;
  stability: number;
  difficulty: number;
  scheduledDays: number;
  learningSteps?: number | null;
  reps: number;
  lapses: number;
  state: number;
  lastReview: Date | null;
}): Card {
  return {
    due: row.due,
    stability: row.stability,
    difficulty: row.difficulty,
    scheduled_days: row.scheduledDays,
    learning_steps: row.learningSteps ?? 0,
    reps: row.reps,
    lapses: row.lapses,
    state: row.state as State,
    ...(row.lastReview ? { last_review: row.lastReview } : {}),
  };
}

function normalizeGradeBucket(raw: string | null | undefined): '7' | '8' | '9' | null {
  if (!raw) return null;
  if (/初一|七年级|七上|七下|7年级/.test(raw)) return '7';
  if (/初二|八年级|八上|八下|8年级/.test(raw)) return '8';
  if (/初三|九年级|九上|九下|9年级/.test(raw)) return '9';
  return null;
}

function conciseBackText(raw: string): string {
  const cleaned = raw
    .replace(/\[图:[^\]]+\]/g, '（见教材配图）')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return cleaned.length > 280 ? `${cleaned.slice(0, 280).trim()}…` : cleaned;
}

/**
 * FSRS 科学记忆调度服务(Stage 2 C-2):
 * - GET /student/flashcards/today: 到期队列 + 按日按需从《53》与知识点库播种(每日新增上限 10 张)
 * - POST /student/flashcards/:id/rate: ts-fsrs 四档调度 + 未到期防刷 + CAS 幂等保护
 * - POST /student/flashcards/review-assignment: 到期或今日刚刷过的错题卡物化为 kind=review 练习单
 */
@Injectable()
export class FlashcardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly featureGate: FeatureGateService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  /** GET /student/flashcards/today */
  async today(user: JwtUser, q: TodayFlashcardsQueryDto): Promise<TodayFlashcardsDto> {
    await this.featureGate.assertStageAllowed(user, FEATURE_FLASHCARD_FSRS);

    const sid = BigInt(user.uid);
    const limit = q.limit ?? 15;
    const subject = q.subject?.trim() || undefined;
    const now = new Date();

    const [clearedEntries, inFlightIds] = await Promise.all([
      this.prisma.client.wrongBookEntry.findMany({
        where: { studentId: sid, status: 'cleared' },
        select: { questionId: true },
      }),
      getInFlightHomeworkQuestionIds(this.prisma, user.uid),
    ]);
    const clearedCardKeys = clearedEntries.map((e) => `wq:${e.questionId}`);

    await this.seedKpFlashcardsIfNeeded(sid, limit, subject, now, clearedCardKeys);

    const dueWhere: Prisma.ReviewCardWhereInput = {
      studentId: sid,
      due: { lte: now },
      ...(subject ? { kpNode: { graph: { subject } } } : {}),
      ...(clearedCardKeys.length > 0 ? { cardKey: { notIn: clearedCardKeys } } : {}),
    };

    const [dueCount, rows] = await Promise.all([
      this.prisma.client.reviewCard.count({ where: dueWhere }),
      this.prisma.client.reviewCard.findMany({
        where: dueWhere,
        orderBy: [{ due: 'asc' }, { id: 'asc' }],
        take: limit,
        include: REVIEW_CARD_INCLUDE,
      }),
    ]);

    return {
      dueCount,
      cards: rows.map((r) => this.toDto(r, inFlightIds)),
    };
  }

  /** POST /student/flashcards/:id/rate */
  async rate(
    user: JwtUser,
    id: number,
    dto: RateFlashcardDto,
  ): Promise<RateFlashcardResultDto> {
    await this.featureGate.assertStageAllowed(user, FEATURE_FLASHCARD_FSRS);

    const sid = BigInt(user.uid);
    const row = await this.prisma.client.reviewCard.findFirst({
      where: { id: BigInt(id), studentId: sid },
      include: REVIEW_CARD_INCLUDE,
    });
    if (!row) throw new NotFoundException('记忆卡片不存在');

    const now = new Date();
    // D-6: 尚未到期的已评卡(如双击/重复提交)直接幂等返回当前状态,不重复推进 FSRS
    if (row.reps > 0 && row.due.getTime() > now.getTime() + 60_000) {
      return {
        card: this.toDto(row),
        scheduledDays: row.scheduledDays,
        nextDue: iso(row.due),
      };
    }

    const elapsedDays = row.lastReview
      ? Math.max(0, Math.floor((now.getTime() - row.lastReview.getTime()) / 86400_000))
      : 0;
    const next = FSRS_SCHEDULER.next(toFsrsCard(row), now, RATING_MAP[dto.rating]).card;

    await this.prisma.client.reviewCard.updateMany({
      where: {
        id: row.id,
        studentId: sid,
        reps: row.reps,
        state: row.state,
      },
      data: {
        state: next.state,
        due: next.due,
        stability: next.stability,
        difficulty: next.difficulty,
        elapsedDays,
        scheduledDays: next.scheduled_days,
        learningSteps: next.learning_steps,
        reps: next.reps,
        lapses: next.lapses,
        lastReview: next.last_review ?? now,
      },
    });

    const latest = await this.prisma.client.reviewCard.findFirst({
      where: { id: row.id, studentId: sid },
      include: REVIEW_CARD_INCLUDE,
    });
    if (!latest) throw new NotFoundException('记忆卡片不存在');

    return {
      card: this.toDto(latest),
      scheduledDays: latest.scheduledDays,
      nextDue: iso(latest.due),
    };
  }

  /** POST /student/flashcards/review-assignment */
  async createReviewAssignment(
    user: JwtUser,
    dto: ReviewAssignmentDto = {},
  ): Promise<AssignmentDto> {
    await this.featureGate.assertStageAllowed(user, FEATURE_FLASHCARD_FSRS);

    const sid = BigInt(user.uid);
    const subject = dto?.subject?.trim() || undefined;
    const now = new Date();
    const cnDayStart =
      Math.floor((now.getTime() + 8 * 3600_000) / 86400_000) * 86400_000 - 8 * 3600_000;
    const windowStart = new Date(Math.min(utcDayStart(now).getTime(), cnDayStart));

    // C-1: 同时覆盖当前到期卡与今日刚刚在闪卡里刷过的错题卡(兼容 Asia/Shanghai 早 8 点前刷卡窗口)
    const dueWrongCards = await this.prisma.client.reviewCard.findMany({
      where: {
        studentId: sid,
        cardKind: 'wrong_question',
        questionId: { not: null },
        OR: [{ due: { lte: now } }, { lastReview: { gte: windowStart } }],
      },
      orderBy: [{ due: 'asc' }, { id: 'asc' }],
      include: {
        question: {
          select: { id: true, type: true, answer: true, subject: true, deletedAt: true },
        },
      },
    });

    const candidateQuestions = dueWrongCards
      .map((c) => c.question)
      .filter(
        (q): q is NonNullable<typeof q> =>
          q != null &&
          q.deletedAt == null &&
          (!subject || q.subject === subject) &&
          !questionNeedsReview(q.type, q.answer),
      );

    const uniqQIds = [...new Map(candidateQuestions.map((q) => [String(q.id), q.id])).values()];
    const wrongEntries = uniqQIds.length
      ? await this.prisma.client.wrongBookEntry.findMany({
          where: { studentId: sid, questionId: { in: uniqQIds } },
          select: { questionId: true, status: true, sourceAnswerId: true },
        })
      : [];
    const entryByQ = new Map(wrongEntries.map((e) => [String(e.questionId), e]));
    const activeQIds = uniqQIds.filter((qid) => entryByQ.get(String(qid))?.status !== 'cleared');

    if (!activeQIds.length) {
      throw new BadRequestException('当前没有到期可复考的错题卡片');
    }

    const targetKey = activeQIds.map(String).sort().join(',');
    const findReusable = async (
      db: Pick<PrismaService['client'], 'assignment'>,
    ) => {
      const todayReviews = await db.assignment.findMany({
        where: {
          kind: 'review',
          publishAt: { gte: windowStart },
          target: { path: ['studentIds'], array_contains: [user.uid] },
        },
        orderBy: { id: 'desc' },
        include: {
          paper: {
            select: {
              name: true,
              totalScore: true,
              questions: { select: { questionId: true } },
              _count: { select: { questions: true } },
            },
          },
          attempts: {
            where: { studentId: sid },
            select: { status: true },
          },
        },
      });
      return todayReviews.find((a) => {
        const hasSubmitted = a.attempts.some(
          (at) => at.status === 'submitted' || at.status === 'graded',
        );
        if (hasSubmitted) return false;
        const qKey = a.paper.questions.map((pq) => String(pq.questionId)).sort().join(',');
        return qKey === targetKey;
      });
    };

    const existingReusable = await findReusable(this.prisma.client);
    if (existingReusable) {
      return this.toAssignmentDto(existingReusable);
    }

    // 分值沿用来源卷面分(默认 5)
    const srcAnswerIds = activeQIds
      .map((qid) => entryByQ.get(String(qid))?.sourceAnswerId)
      .filter((id): id is bigint => id != null);
    const srcAnswers = srcAnswerIds.length
      ? await this.prisma.client.answer.findMany({
          where: { id: { in: srcAnswerIds } },
          select: {
            id: true,
            questionId: true,
            attempt: { select: { assignment: { select: { paperId: true } } } },
          },
        })
      : [];
    const srcPaperIds = [...new Set(srcAnswers.map((a) => a.attempt.assignment.paperId))];
    const srcPqs = srcPaperIds.length
      ? await this.prisma.client.paperQuestion.findMany({
          where: { paperId: { in: srcPaperIds }, questionId: { in: activeQIds } },
          select: { paperId: true, questionId: true, score: true },
        })
      : [];
    const pqScoreMap = new Map(
      srcPqs.map((p) => [`${p.paperId}:${p.questionId}`, dec(p.score) ?? 5]),
    );
    const ansPaperByQ = new Map(
      srcAnswers.map((a) => [String(a.questionId), a.attempt.assignment.paperId]),
    );
    const scores = activeQIds.map((qid) => {
      const pid = ansPaperByQ.get(String(qid));
      return pid != null ? (pqScoreMap.get(`${pid}:${qid}`) ?? 5) : 5;
    });
    const totalScore = scores.reduce((s, x) => s + x, 0);
    const paperName = subject ? `记忆复考 · ${subject}` : '今日记忆复考卷';
    const lockKey = `a5:lock:review-asg:${user.orgId}:${sid}`;
    const lockToken = randomUUID();
    let locked = false;
    for (let attempt = 0; attempt < 25; attempt++) {
      const ok = await this.redis.set(lockKey, lockToken, 'PX', 10_000, 'NX');
      if (ok === 'OK') {
        locked = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 60));
    }

    try {
      const rechecked = await findReusable(this.prisma.client);
      if (rechecked) {
        return this.toAssignmentDto(rechecked);
      }

      const created = await this.prisma.client.$transaction(async (tx) => {
        const inTxReusable = await findReusable(tx);
        if (inTxReusable) return inTxReusable;

        const paper = await tx.paper.create({
          data: {
            creatorId: sid,
            name: paperName,
            type: 'practice',
            totalScore,
            status: 'published',
          } as never,
        });
        await tx.paperQuestion.createMany({
          data: activeQIds.map((qid, i) => ({
            paperId: paper.id,
            questionId: qid,
            seq: i + 1,
            score: scores[i],
          })) as never,
        });
        return tx.assignment.create({
          data: {
            paperId: paper.id,
            lessonId: null,
            teacherId: null,
            kind: 'review',
            target: { studentIds: [user.uid] },
            dueAt: null,
            scoreCounted: false,
          } as never,
          include: {
            paper: {
              select: {
                name: true,
                totalScore: true,
                questions: { select: { questionId: true } },
                _count: { select: { questions: true } },
              },
            },
            attempts: {
              where: { studentId: sid },
              select: { status: true },
            },
          },
        });
      });

      return this.toAssignmentDto(created);
    } finally {
      if (locked) {
        await this.redis.eval(RELEASE_LOCK_LUA, 1, lockKey, lockToken).catch(() => undefined);
      }
    }
  }

  // ---------------- 内部 ----------------

  private toAssignmentDto(row: {
    id: bigint;
    paperId: bigint;
    lessonId: bigint | null;
    kind: AssignmentDto['kind'];
    target: unknown;
    publishAt: Date;
    dueAt: Date | null;
    scoreCounted: boolean;
    paper: { name: string; totalScore: unknown; _count: { questions: number } };
  }): AssignmentDto {
    return {
      id: num(row.id),
      paperId: num(row.paperId),
      paperName: row.paper.name,
      lessonId: row.lessonId == null ? null : num(row.lessonId),
      kind: row.kind,
      target: row.target as AssignmentDto['target'],
      publishAt: iso(row.publishAt),
      dueAt: iso(row.dueAt),
      scoreCounted: row.scoreCounted,
      questionCount: row.paper._count.questions,
      totalScore: Number(row.paper.totalScore),
    };
  }

  /**
   * D-7: 按日按需补充新知识卡(每日新增上限 10 张,不在总卡数达 15 时停止):
   * - 今日到期卡不足 limit 时,补充最多 Math.min(10 - todayNewCount, limit - dueCount) 张新卡
   * - 支持 meta.quickCheck 与有 summary/content 的知识点/方法节点
   * - 优先匹配学生已选课程(CourseStudent)的学科与年级(或 User.profile.grade)
   */
  private async seedKpFlashcardsIfNeeded(
    sid: bigint,
    limit: number,
    subject: string | undefined,
    now: Date,
    clearedCardKeys: string[] = [],
  ): Promise<void> {
    const dueWhere: Prisma.ReviewCardWhereInput = {
      studentId: sid,
      due: { lte: now },
      ...(subject ? { kpNode: { graph: { subject } } } : {}),
      ...(clearedCardKeys.length > 0 ? { cardKey: { notIn: clearedCardKeys } } : {}),
    };
    const [dueCount, todayNewCount] = await Promise.all([
      this.prisma.client.reviewCard.count({ where: dueWhere }),
      this.prisma.client.reviewCard.count({
        where: {
          studentId: sid,
          cardKind: 'kp_flashcard',
          createdAt: { gte: utcDayStart(now) },
        },
      }),
    ]);

    const remainingDailyQuota = Math.max(0, DAILY_NEW_CARD_LIMIT - todayNewCount);
    const need = Math.min(remainingDailyQuota, limit - dueCount);
    if (need <= 0) return;

    const [existingKpCards, graphs, enrolled, studentUser] = await Promise.all([
      this.prisma.client.reviewCard.findMany({
        where: { studentId: sid, cardKind: 'kp_flashcard' },
        select: { kpNodeId: true },
      }),
      this.prisma.client.kpGraph.findMany({
        where: {
          graphType: 'curriculum_knowledge',
          ...(subject ? { subject } : {}),
        },
        select: { id: true, code: true, subject: true },
      }),
      this.prisma.client.courseStudent.findMany({
        where: { studentId: sid, status: 'active', course: { deletedAt: null } },
        select: { course: { select: { name: true, subject: true, stage: true } } },
      }),
      this.prisma.client.user.findFirst({
        where: { id: sid },
        select: { profile: true },
      }),
    ]);
    if (!graphs.length) return;

    const existingKpNodeIds = new Set(existingKpCards.map((c) => c.kpNodeId));
    const enrolledSubjects = new Set(
      enrolled.map((e) => e.course.subject).filter((s): s is string => Boolean(s)),
    );
    const studentGrades = new Set<'7' | '8' | '9'>();
    const profileGrade = normalizeGradeBucket(
      (studentUser?.profile as { grade?: string } | null)?.grade,
    );
    if (profileGrade) studentGrades.add(profileGrade);
    for (const e of enrolled) {
      const g1 = normalizeGradeBucket(e.course.name);
      const g2 = normalizeGradeBucket(e.course.stage);
      if (g1) studentGrades.add(g1);
      if (g2) studentGrades.add(g2);
    }

    const graphMap = new Map(graphs.map((g) => [String(g.id), g]));

    const nodes = await this.prisma.client.kpNode.findMany({
      where: {
        graphId: { in: graphs.map((g) => g.id) },
        ...(existingKpNodeIds.size ? { id: { notIn: [...existingKpNodeIds] } } : {}),
      },
      select: {
        id: true,
        graphId: true,
        name: true,
        level: true,
        category: true,
        grade: true,
        summary: true,
        content: true,
        meta: true,
      },
      orderBy: { id: 'asc' },
    });

    const candidates = nodes
      .map((n) => {
        const meta = (n.meta ?? {}) as KpNodeMetaDto;
        const qc = meta.quickCheck;
        let q = '';
        let a = '';
        let quickCheckPriority = 0;

        if (qc && typeof qc.q === 'string' && typeof qc.a === 'string') {
          q = qc.q.trim();
          a = qc.a.trim();
          if (q && a) quickCheckPriority = 1;
        }

        if (!q || !a) {
          // 章/节层级节点(level 1/2)不建卡;仅对有 summary 或 content 的知识点/方法节点合成问答卡
          if (n.level === 1 || n.level === 2) return null;
          const cat = n.category?.trim() ?? '';
          if (!SEEDABLE_CATEGORIES.has(cat)) return null;
          const rawBack = (n.summary?.trim() || n.content?.trim() || '');
          const back = conciseBackText(rawBack);
          if (!back) return null;
          const isMethod = cat === 'method' || cat === '方法' || cat === '方法清单';
          q = isMethod
            ? `请简述方法「${n.name}」的核心步骤与适用场景？`
            : `请回忆知识点「${n.name}」的核心概念与要点？`;
          a = back;
        }

        const g = graphMap.get(String(n.graphId));
        const subjectPriority =
          !subject && enrolledSubjects.size > 0 && g && enrolledSubjects.has(g.subject) ? 1 : 0;
        const nodeGrade = normalizeGradeBucket(n.grade);
        const gradePriority =
          studentGrades.size > 0 && nodeGrade && studentGrades.has(nodeGrade) ? 1 : 0;
        const kb53Priority = g?.code.includes('kb53') ? 1 : 0;
        const stars = typeof meta.stars === 'number' ? meta.stars : 0;
        return {
          id: n.id,
          q,
          a,
          subjectPriority,
          gradePriority,
          kb53Priority,
          quickCheckPriority,
          stars,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort(
        (x, y) =>
          y.subjectPriority - x.subjectPriority ||
          y.gradePriority - x.gradePriority ||
          y.kb53Priority - x.kb53Priority ||
          y.quickCheckPriority - x.quickCheckPriority ||
          y.stars - x.stars ||
          Number(x.id - y.id),
      )
      .slice(0, need);

    if (!candidates.length) return;

    const empty = createEmptyCard(now);
    await this.prisma.client.reviewCard.createMany({
      data: candidates.map((c) => ({
        studentId: sid,
        cardKey: `kp:${c.id}`,
        cardKind: 'kp_flashcard',
        kpNodeId: c.id,
        questionId: null,
        frontText: c.q,
        backText: c.a,
        state: empty.state,
        due: empty.due,
        stability: empty.stability,
        difficulty: empty.difficulty,
        elapsedDays: 0,
        scheduledDays: empty.scheduled_days,
        learningSteps: empty.learning_steps,
        reps: empty.reps,
        lapses: empty.lapses,
        lastReview: null,
      })) as never,
      skipDuplicates: true,
    });
  }

  private toDto(c: ReviewCardRow, inFlightIds?: Set<number>): ReviewCardDto {
    const isWrongQuestion = c.cardKind === 'wrong_question' && c.question != null;
    const qidNum = c.questionId == null ? null : num(c.questionId);
    const redactBack =
      isWrongQuestion && qidNum != null && inFlightIds != null && inFlightIds.has(qidNum);
    const rawFigs = isWrongQuestion
      ? ((Array.isArray(c.question?.figures) ? c.question!.figures : []) as unknown as QuestionFigure[])
      : [];
    const safeFigures = isWrongQuestion ? stripAnalysisFigures(rawFigs) : undefined;

    return {
      id: num(c.id),
      cardKey: c.cardKey,
      cardKind: c.cardKind as ReviewCardKind,
      kpNodeId: num(c.kpNodeId),
      kpCode: c.kpNode.code,
      kpName: c.kpNode.name,
      subject: c.kpNode.graph.subject,
      questionId: qidNum,
      frontText: c.frontText,
      backText: redactBack ? '该题正在未完结作业/测评中，提交后再查看解析' : c.backText,
      state: c.state,
      due: iso(c.due),
      stability: c.stability,
      difficulty: c.difficulty,
      reps: c.reps,
      lapses: c.lapses,
      scheduledDays: c.scheduledDays,
      ...(isWrongQuestion
        ? {
            questionType: c.question!.type as QuestionType,
            options: c.question!.options.map((o) => ({
              label: o.label,
              contentLatex: o.contentLatex,
            })),
            figures: safeFigures,
          }
        : {}),
    };
  }
}

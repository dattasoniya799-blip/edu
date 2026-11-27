import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  AssignmentDto,
  FlashcardRating,
  KpNodeMetaDto,
  RateFlashcardResultDto,
  ReviewCardDto,
  ReviewCardKind,
  TodayFlashcardsDto,
} from '@jingyun/contracts';
import { createEmptyCard, fsrs, Rating, State, type Card, type Grade } from 'ts-fsrs';
import { dec, iso, num, utcDayStart } from '../admin/helpers';
import type { JwtUser } from '../auth/auth.service';
import { questionNeedsReview } from '../grading/formula-blank.util';
import { PrismaService } from '../prisma/prisma.service';
import {
  RateFlashcardDto,
  ReviewAssignmentDto,
  TodayFlashcardsQueryDto,
} from './flashcard.dto';

const FSRS_SCHEDULER = fsrs();

const RATING_MAP: Record<FlashcardRating, Grade> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
};

type ReviewCardRow = {
  id: bigint;
  cardKey: string;
  cardKind: string;
  kpNodeId: bigint;
  questionId: bigint | null;
  frontText: string;
  backText: string;
  state: number;
  due: Date;
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  reps: number;
  lapses: number;
  lastReview: Date | null;
  kpNode: {
    code: string;
    name: string;
    graph: { subject: string };
  };
};

function toFsrsCard(row: {
  due: Date;
  stability: number;
  difficulty: number;
  scheduledDays: number;
  reps: number;
  lapses: number;
  state: number;
  lastReview: Date | null;
}): Card {
  const learningSteps =
    row.state === State.Learning &&
    row.lastReview != null &&
    row.due.getTime() - row.lastReview.getTime() >= 8 * 60_000
      ? 1
      : 0;
  return {
    due: row.due,
    stability: row.stability,
    difficulty: row.difficulty,
    scheduled_days: row.scheduledDays,
    learning_steps: learningSteps,
    reps: row.reps,
    lapses: row.lapses,
    state: row.state as State,
    ...(row.lastReview ? { last_review: row.lastReview } : {}),
  };
}

/**
 * FSRS 科学记忆调度服务(Stage 2 C-2):
 * - GET /student/flashcards/today: 到期队列 + 冷启动自动从《53》meta.quickCheck 播种
 * - POST /student/flashcards/:id/rate: ts-fsrs 四档调度并更新复习参数(跨租户/跨学生 404)
 * - POST /student/flashcards/review-assignment: 到期错题复考卡物化为 kind=review 练习单
 */
@Injectable()
export class FlashcardService {
  constructor(private readonly prisma: PrismaService) {}

  /** GET /student/flashcards/today */
  async today(user: JwtUser, q: TodayFlashcardsQueryDto): Promise<TodayFlashcardsDto> {
    const sid = BigInt(user.uid);
    const limit = q.limit ?? 15;
    const subject = q.subject?.trim() || undefined;
    const now = new Date();

    await this.seedKpFlashcardsIfNeeded(sid, limit, subject, now);

    const dueWhere = {
      studentId: sid,
      due: { lte: now },
      ...(subject ? { kpNode: { graph: { subject } } } : {}),
    };

    const [dueCount, rows] = await Promise.all([
      this.prisma.client.reviewCard.count({ where: dueWhere }),
      this.prisma.client.reviewCard.findMany({
        where: dueWhere,
        orderBy: [{ due: 'asc' }, { id: 'asc' }],
        take: limit,
        include: {
          kpNode: { select: { code: true, name: true, graph: { select: { subject: true } } } },
        },
      }),
    ]);

    return {
      dueCount,
      cards: rows.map((r) => this.toDto(r)),
    };
  }

  /** POST /student/flashcards/:id/rate */
  async rate(
    user: JwtUser,
    id: number,
    dto: RateFlashcardDto,
  ): Promise<RateFlashcardResultDto> {
    const row = await this.prisma.client.reviewCard.findFirst({
      where: { id: BigInt(id), studentId: BigInt(user.uid) },
      include: {
        kpNode: { select: { code: true, name: true, graph: { select: { subject: true } } } },
      },
    });
    if (!row) throw new NotFoundException('记忆卡片不存在');

    const now = new Date();
    const elapsedDays = row.lastReview
      ? Math.max(0, Math.floor((now.getTime() - row.lastReview.getTime()) / 86400_000))
      : 0;
    const next = FSRS_SCHEDULER.next(toFsrsCard(row), now, RATING_MAP[dto.rating]).card;

    const updated = await this.prisma.client.reviewCard.update({
      where: { id: row.id },
      data: {
        state: next.state,
        due: next.due,
        stability: next.stability,
        difficulty: next.difficulty,
        elapsedDays,
        scheduledDays: next.scheduled_days,
        reps: next.reps,
        lapses: next.lapses,
        lastReview: next.last_review ?? now,
      },
      include: {
        kpNode: { select: { code: true, name: true, graph: { select: { subject: true } } } },
      },
    });

    return {
      card: this.toDto(updated),
      scheduledDays: updated.scheduledDays,
      nextDue: iso(updated.due),
    };
  }

  /** POST /student/flashcards/review-assignment */
  async createReviewAssignment(
    user: JwtUser,
    dto: ReviewAssignmentDto = {},
  ): Promise<AssignmentDto> {
    const sid = BigInt(user.uid);
    const subject = dto?.subject?.trim() || undefined;
    const now = new Date();

    const dueWrongCards = await this.prisma.client.reviewCard.findMany({
      where: {
        studentId: sid,
        cardKind: 'wrong_question',
        due: { lte: now },
        questionId: { not: null },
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

    // 幂等复用今日尚未作答提交且题目集合一致的 kind=review 复考单
    const targetKey = activeQIds.map(String).sort().join(',');
    const todayReviews = await this.prisma.client.assignment.findMany({
      where: {
        kind: 'review',
        publishAt: { gte: utcDayStart(now) },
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

    const reusable = todayReviews.find((a) => {
      const hasSubmitted = a.attempts.some(
        (at) => at.status === 'submitted' || at.status === 'graded',
      );
      if (hasSubmitted) return false;
      const qKey = a.paper.questions.map((pq) => String(pq.questionId)).sort().join(',');
      return qKey === targetKey;
    });
    if (reusable) {
      return {
        id: num(reusable.id),
        paperId: num(reusable.paperId),
        paperName: reusable.paper.name,
        lessonId: reusable.lessonId == null ? null : num(reusable.lessonId),
        kind: reusable.kind,
        target: reusable.target as AssignmentDto['target'],
        publishAt: iso(reusable.publishAt),
        dueAt: iso(reusable.dueAt),
        scoreCounted: reusable.scoreCounted,
        questionCount: reusable.paper._count.questions,
        totalScore: Number(reusable.paper.totalScore),
      };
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

    const created = await this.prisma.client.$transaction(async (tx) => {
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
          paper: { select: { name: true, totalScore: true, _count: { select: { questions: true } } } },
        },
      });
    });

    return {
      id: num(created.id),
      paperId: num(created.paperId),
      paperName: created.paper.name,
      lessonId: created.lessonId == null ? null : num(created.lessonId),
      kind: created.kind,
      target: created.target as AssignmentDto['target'],
      publishAt: iso(created.publishAt),
      dueAt: iso(created.dueAt),
      scoreCounted: created.scoreCounted,
      questionCount: created.paper._count.questions,
      totalScore: Number(created.paper.totalScore),
    };
  }

  // ---------------- 内部 ----------------

  /** 冷启动自动播种《53》quickCheck 记忆闪卡 */
  private async seedKpFlashcardsIfNeeded(
    sid: bigint,
    limit: number,
    subject: string | undefined,
    now: Date,
  ): Promise<void> {
    const existingKpCards = await this.prisma.client.reviewCard.findMany({
      where: { studentId: sid, cardKind: 'kp_flashcard' },
      select: { kpNodeId: true, kpNode: { select: { graph: { select: { subject: true } } } } },
    });
    const existingKpNodeIds = new Set(existingKpCards.map((c) => c.kpNodeId));
    const matchingCount = subject
      ? existingKpCards.filter((c) => c.kpNode.graph.subject === subject).length
      : existingKpCards.length;
    if (matchingCount >= limit) return;

    const need = limit - matchingCount;
    const [graphs, enrolled] = await Promise.all([
      this.prisma.client.kpGraph.findMany({
        where: subject ? { subject } : {},
        select: { id: true, code: true, subject: true },
      }),
      subject
        ? Promise.resolve([])
        : this.prisma.client.courseStudent.findMany({
            where: { studentId: sid, status: 'active', course: { deletedAt: null } },
            select: { course: { select: { subject: true } } },
          }),
    ]);
    if (!graphs.length) return;

    const enrolledSubjects = new Set(
      enrolled.map((e) => e.course.subject).filter((s): s is string => Boolean(s)),
    );
    const graphMap = new Map(graphs.map((g) => [String(g.id), g]));

    const nodes = await this.prisma.client.kpNode.findMany({
      where: {
        graphId: { in: graphs.map((g) => g.id) },
        ...(existingKpNodeIds.size ? { id: { notIn: [...existingKpNodeIds] } } : {}),
      },
      select: { id: true, graphId: true, meta: true },
      orderBy: { id: 'asc' },
    });

    const candidates = nodes
      .map((n) => {
        const meta = (n.meta ?? {}) as KpNodeMetaDto;
        const qc = meta.quickCheck;
        if (!qc || typeof qc.q !== 'string' || typeof qc.a !== 'string') return null;
        const q = qc.q.trim();
        const a = qc.a.trim();
        if (!q || !a) return null;
        const g = graphMap.get(String(n.graphId));
        const subjectPriority =
          !subject && enrolledSubjects.size > 0 && g && enrolledSubjects.has(g.subject) ? 1 : 0;
        const kb53Priority = g?.code.includes('kb53') ? 1 : 0;
        const stars = typeof meta.stars === 'number' ? meta.stars : 0;
        return { id: n.id, q, a, subjectPriority, kb53Priority, stars };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort(
        (x, y) =>
          y.subjectPriority - x.subjectPriority ||
          y.kb53Priority - x.kb53Priority ||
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
        reps: empty.reps,
        lapses: empty.lapses,
        lastReview: null,
      })) as never,
      skipDuplicates: true,
    });
  }

  private toDto(c: ReviewCardRow): ReviewCardDto {
    return {
      id: num(c.id),
      cardKey: c.cardKey,
      cardKind: c.cardKind as ReviewCardKind,
      kpNodeId: num(c.kpNodeId),
      kpCode: c.kpNode.code,
      kpName: c.kpNode.name,
      subject: c.kpNode.graph.subject,
      questionId: c.questionId == null ? null : num(c.questionId),
      frontText: c.frontText,
      backText: c.backText,
      state: c.state,
      due: iso(c.due),
      stability: c.stability,
      difficulty: c.difficulty,
      reps: c.reps,
      lapses: c.lapses,
      scheduledDays: c.scheduledDays,
    };
  }
}

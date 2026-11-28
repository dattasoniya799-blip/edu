import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type {
  AssignmentDto,
  AssignmentKind,
  ErrorCause,
  PageResp,
  WrongBookItemDto,
} from '@jingyun/contracts';
import { createEmptyCard, fsrs, Rating, State, type Card } from 'ts-fsrs';
import { dec, iso, num } from '../common/helpers';
import { AssignmentService } from '../assignment/assignment.service';
import type { JwtUser } from '../auth/auth.service';
import { BizException, ERR_WRONG_NOT_REDOABLE } from '../grading/business.exception';
import { questionNeedsReview } from '../grading/formula-blank.util';
import { getInFlightHomeworkQuestionIds } from '../lecture/in-flight-homework.util';
import { PrismaService } from '../prisma/prisma.service';
import { WrongBookCauseDto, WrongBookQueryDto } from './wrongbook.dto';

/** finalize 错题入账的单题视图(由 GradingService 组装) */
export interface AccountItem {
  answerId: bigint;
  questionId: bigint;
  /** 客观题判定(主观题为 null) */
  isCorrect: boolean | null;
  /** 主观题复核分(客观题为 null) */
  finalScore: number | null;
  /** 卷面满分(paper_questions.score) */
  fullScore: number;
  type: string;
  /** 是否走复核管线(solution / 公式填空)→ 对错由 finalScore 判;否则由 isCorrect 判 */
  needsReview: boolean;
  /** AI 预批错因(主观题 / 公式填空) */
  errorTags: string[];
  /** 复核暂存的教师错因(finalize 出分时一并落错题本) */
  teacherErrorCause?: ErrorCause | null;
}

/** redo 类作业(答对累计 correct_redo_count) */
const REDO_KINDS: AssignmentKind[] = ['wrong_redo', 'correction', 'review'];

const FSRS_SCHEDULER = fsrs();

function formatQuestionBackText(q: { analysisLatex: string | null; answer: unknown }): string {
  if (q.analysisLatex && q.analysisLatex.trim()) return q.analysisLatex.trim();
  const ans = q.answer as {
    choice?: string;
    choices?: string[];
    texts?: string[];
    referenceLatex?: string;
  } | null;
  if (ans?.choice) return `参考答案：${ans.choice}`;
  if (Array.isArray(ans?.choices) && ans.choices.length) return `参考答案：${ans.choices.join('、')}`;
  if (Array.isArray(ans?.texts) && ans.texts.length) return `参考答案：${ans.texts.join('；')}`;
  if (ans?.referenceLatex) return ans.referenceLatex;
  return '请查看错题解析';
}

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

/**
 * 错题本(任务卡 A5):
 * - finalize 入账:错 → upsert(再错 wrong_count+1、重置进度并 re-open);
 *   redo 类作业答对 → correct_redo_count+1,达 2 → cleared
 * - 主观题对错口径:final_score 是否拿满卷面分;客观题用 is_correct
 * - redo / redo-all:按错题生成 practice paper + wrong_redo assignment(scoreCounted=false,
 *   经 A4 AssignmentService.create 复用 target 解析口径)
 */
@Injectable()
export class WrongBookService {
  private readonly logger = new Logger(WrongBookService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly assignments: AssignmentService,
  ) {}

  /** GET /student/wrong-book */
  async list(user: JwtUser, q: WrongBookQueryDto): Promise<PageResp<WrongBookItemDto>> {
    const page = q.page ?? 1;
    const size = q.size ?? 20;
    const where = { studentId: BigInt(user.uid), ...(q.status ? { status: q.status } : {}) };
    const [total, rows, inFlightIds] = await Promise.all([
      this.prisma.client.wrongBookEntry.count({ where }),
      this.prisma.client.wrongBookEntry.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (page - 1) * size,
        take: size,
        include: {
          sourceAnswer: {
            select: { attempt: { select: { assignment: { select: { paper: { select: { name: true } } } } } } },
          },
        },
      }),
      getInFlightHomeworkQuestionIds(this.prisma, user.uid),
    ]);
    const qIds = [...new Set(rows.map((r) => r.questionId))];
    const questions = qIds.length
      ? await this.prisma.client.question.findMany({
          where: { id: { in: qIds } },
          select: {
            id: true,
            type: true,
            subject: true,
            stemLatex: true,
            analysisLatex: true,
            analysisBriefLatex: true,
            analysisDetailLatex: true,
          },
        })
      : [];
    const qMap = new Map(questions.map((it) => [String(it.id), it]));
    // 错因回退(走查 A-4):errorTags 原本来自 AI 预批的 aiErrorTags,预批下线后新错题恒为空,
    // 错题本只剩「全部」一组;空时回退为该题的教材知识点名(题目录入时必填 ≥1 个),分组仍有意义。
    const kpNamesByQ = new Map<string, string[]>();
    if (qIds.length) {
      const tags = await this.prisma.client.questionTag.findMany({
        where: { questionId: { in: qIds }, node: { graph: { graphType: 'curriculum_knowledge' } } },
        select: { questionId: true, node: { select: { name: true } } },
      });
      for (const t of tags) {
        const k = String(t.questionId);
        kpNamesByQ.set(k, [...(kpNamesByQ.get(k) ?? []), t.node.name]);
      }
    }
    const dueByQ = new Map<string, string>();
    if (qIds.length) {
      const cards = await this.prisma.client.reviewCard.findMany({
        where: { studentId: BigInt(user.uid), cardKey: { in: qIds.map((id) => `wq:${id}`) } },
        select: { questionId: true, due: true },
      });
      for (const c of cards) {
        if (c.questionId != null) dueByQ.set(String(c.questionId), iso(c.due));
      }
    }
    return {
      items: rows.map((r) => {
        const qidNum = num(r.questionId);
        const inFlight = inFlightIds.has(qidNum);
        const question = qMap.get(String(r.questionId));
        const aiTags = (r.errorTags as string[]) ?? [];
        const errorTags = aiTags.length ? aiTags : (kpNamesByQ.get(String(r.questionId)) ?? []);
        const nextReviewAt = dueByQ.get(String(r.questionId));
        return {
          id: num(r.id),
          questionId: qidNum,
          type: (question?.type ?? 'single') as WrongBookItemDto['type'],
          stemLatex: question?.stemLatex ?? '',
          analysisLatex: inFlight ? null : (question?.analysisLatex ?? null),
          analysisBriefLatex: inFlight ? undefined : (question?.analysisBriefLatex ?? undefined),
          analysisDetailLatex: inFlight ? undefined : (question?.analysisDetailLatex ?? undefined),
          wrongCount: r.wrongCount,
          correctRedoCount: r.correctRedoCount,
          errorTags,
          status: r.status,
          sourceName: r.sourceAnswer.attempt.assignment.paper.name,
          createdAt: iso(r.createdAt),
          subject: question?.subject ?? '', // [2026-06-13] 错题本按学科分组,源自题目 subject
          errorCause: (r.errorCause as ErrorCause | null) ?? undefined,
          errorCauseBy: (r.errorCauseBy as 'student' | 'teacher' | null) ?? undefined,
          nextReviewAt: nextReviewAt ?? undefined,
        };
      }),
      total,
    };
  }

  /** PUT /student/wrong-book/cause —— 学生标记错因(教师已标过不可覆盖) */
  async setCause(user: JwtUser, dto: WrongBookCauseDto): Promise<null> {
    const entry = await this.prisma.client.wrongBookEntry.findFirst({
      where: { studentId: BigInt(user.uid), questionId: BigInt(dto.questionId) },
      select: { id: true, errorCauseBy: true },
    });
    if (!entry) throw new NotFoundException('错题记录不存在');
    if (entry.errorCauseBy === 'teacher') {
      throw new ConflictException('教师已复核标注错因，学生不可覆盖');
    }
    await this.prisma.client.wrongBookEntry.update({
      where: { id: entry.id },
      data: {
        errorCause: dto.cause,
        errorCauseBy: 'student',
        errorCauseAt: new Date(),
      },
    });
    return null;
  }

  /** POST /student/wrong-book/:id/redo —— 单题重做 */
  async redo(user: JwtUser, entryId: number): Promise<AssignmentDto> {
    const entry = await this.prisma.client.wrongBookEntry.findFirst({
      where: { id: BigInt(entryId), studentId: BigInt(user.uid) },
    });
    if (!entry) throw new NotFoundException('错题不存在');
    if (entry.status !== 'open')
      throw new BizException(ERR_WRONG_NOT_REDOABLE, '该错题已清除,无需重做');
    return this.buildRedoAssignment(user, [entry], `错题重做 · 第${entryId}号`);
  }

  /** POST /student/wrong-book/redo-all —— 一键重练全部 open 错题 */
  async redoAll(user: JwtUser): Promise<AssignmentDto> {
    const entries = await this.prisma.client.wrongBookEntry.findMany({
      where: { studentId: BigInt(user.uid), status: 'open' },
      orderBy: { id: 'asc' },
    });
    if (!entries.length) throw new BizException(ERR_WRONG_NOT_REDOABLE, '当前没有未清除的错题');
    return this.buildRedoAssignment(user, entries, '错题重练卷');
  }

  /**
   * finalize 错题入账(GradingService.finalizeAttempt 调用,事务外幂等靠
   * attempt 状态机保证只入账一次):
   * - 错(客观 is_correct=false / 主观 final_score<满分)→ upsert:
   *   新建 wrong_count=1;已有 wrong_count+1、re-open 并重置 correct_redo_count
   * - redo 类作业答对 → open 条目 correct_redo_count+1,达 2 → cleared
   */
  async accountAttempt(
    studentId: bigint,
    kind: AssignmentKind,
    items: AccountItem[],
    assignmentId?: bigint,
  ): Promise<void> {
    const isRedo = REDO_KINDS.includes(kind);
    const wrongQuestionIds: bigint[] = [];
    const reviewCorrectQuestionIds: bigint[] = [];
    const clearedQuestionIds: bigint[] = [];
    for (const item of items) {
      // 需复核题(solution / 公式填空):对错由复核分判;客观题:由 is_correct 判
      const wrong = item.needsReview
        ? item.finalScore != null && item.finalScore < item.fullScore
        : item.isCorrect === false;
      const correct = item.needsReview
        ? item.finalScore != null && item.finalScore >= item.fullScore
        : item.isCorrect === true;

      if (wrong) {
        const teacherCausePatch = item.teacherErrorCause
          ? {
              errorCause: item.teacherErrorCause,
              errorCauseBy: 'teacher',
              errorCauseAt: new Date(),
            }
          : {};
        await this.prisma.client.wrongBookEntry.upsert({
          where: { studentId_questionId: { studentId, questionId: item.questionId } },
          update: {
            wrongCount: { increment: 1 },
            status: 'open',
            correctRedoCount: 0,
            lastRedoAssignmentId: null,
            ...teacherCausePatch,
          },
          create: {
            studentId,
            questionId: item.questionId,
            sourceAnswerId: item.answerId,
            wrongCount: 1,
            errorTags: item.errorTags,
            status: 'open',
            ...teacherCausePatch,
          } as never,
        });
        wrongQuestionIds.push(item.questionId);
      } else if (correct && isRedo) {
        const entry = await this.prisma.client.wrongBookEntry.findFirst({
          where: { studentId, questionId: item.questionId, status: 'open' },
        });
        if (entry) {
          // 防同一张复考单(review)或同一份课后订正单(correction)连续交两次直接消错；
          // wrong_redo 保留 A5 契约兼容(支持同单 attemptNo=2 续练消错)。
          const sameRedoAssignment =
            (kind === 'review' || kind === 'correction') &&
            assignmentId != null &&
            entry.lastRedoAssignmentId != null &&
            entry.lastRedoAssignmentId === assignmentId;
          if (!sameRedoAssignment) {
            const redoCount = entry.correctRedoCount + 1;
            const nextStatus = redoCount >= 2 ? 'cleared' : 'open';
            await this.prisma.client.wrongBookEntry.update({
              where: { id: entry.id },
              data: {
                correctRedoCount: redoCount,
                status: nextStatus,
                ...(assignmentId != null ? { lastRedoAssignmentId: assignmentId } : {}),
              },
            });
            if (nextStatus === 'cleared') {
              clearedQuestionIds.push(item.questionId);
            } else if (kind === 'review') {
              reviewCorrectQuestionIds.push(item.questionId);
            }
          }
        } else if (kind === 'review') {
          reviewCorrectQuestionIds.push(item.questionId);
        }
      }
    }

    if (wrongQuestionIds.length) {
      await this.syncWrongReviewCards(studentId, wrongQuestionIds);
    }
    if (reviewCorrectQuestionIds.length) {
      await this.advanceReviewCardsOnPass(studentId, reviewCorrectQuestionIds);
    }
    if (clearedQuestionIds.length) {
      const farFuture = new Date(Date.now() + 3650 * 86400_000);
      await this.prisma.client.reviewCard.updateMany({
        where: {
          studentId,
          cardKey: { in: [...new Set(clearedQuestionIds)].map((id) => `wq:${id}`) },
        },
        data: { due: farFuture },
      });
    }
  }

  /**
   * 错题自动入 FSRS 卡片(Stage 2 C-2):
   * - 仅当题目存在至少一个 QuestionTag 时入卡(取 curriculum_knowledge 优先或首个 tag 的 nodeId);
   * - 无标签的旧测试题安全跳过;
   * - 已存在则按 Rating.Again 重排复习时间,不存在则 createEmptyCard(now) 新建。
   */
  private async syncWrongReviewCards(studentId: bigint, questionIds: bigint[]): Promise<void> {
    const uniqIds = [...new Set(questionIds)];
    const questions = await this.prisma.client.question.findMany({
      where: { id: { in: uniqIds } },
      select: {
        id: true,
        stemLatex: true,
        analysisLatex: true,
        answer: true,
        tags: {
          orderBy: { id: 'asc' },
          select: { nodeId: true, node: { select: { graph: { select: { graphType: true } } } } },
        },
      },
    });
    const tagged = questions.filter((q) => q.tags.length > 0);
    if (!tagged.length) return;

    const cardKeys = tagged.map((q) => `wq:${q.id}`);
    const existing = await this.prisma.client.reviewCard.findMany({
      where: { studentId, cardKey: { in: cardKeys } },
    });
    const existingByKey = new Map(existing.map((c) => [c.cardKey, c]));
    const now = new Date();

    for (const q of tagged) {
      const cardKey = `wq:${q.id}`;
      const pickedTag =
        q.tags.find((t) => t.node.graph.graphType === 'curriculum_knowledge') ?? q.tags[0];
      const cur = existingByKey.get(cardKey);
      if (cur) {
        const elapsedDays = cur.lastReview
          ? Math.max(0, Math.floor((now.getTime() - cur.lastReview.getTime()) / 86400_000))
          : 0;
        const next = FSRS_SCHEDULER.next(toFsrsCard(cur), now, Rating.Again).card;
        await this.prisma.client.reviewCard.update({
          where: { id: cur.id },
          data: {
            frontText: q.stemLatex,
            backText: formatQuestionBackText(q),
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
      } else {
        const empty = createEmptyCard(now);
        await this.prisma.client.reviewCard
          .create({
            data: {
              studentId,
              cardKey,
              cardKind: 'wrong_question',
              kpNodeId: pickedTag.nodeId,
              questionId: q.id,
              frontText: q.stemLatex,
              backText: formatQuestionBackText(q),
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
            } as never,
          })
          .catch((err: unknown) => {
            if ((err as { code?: string } | null)?.code === 'P2002') return undefined;
            this.logger.error(
              `syncWrongReviewCards create failed (${cardKey}, student=${studentId})`,
              err instanceof Error ? err.stack : String(err),
            );
            throw err;
          });
      }
    }
  }

  /** review 复考单答对时顺带推进对应错题卡(Rating.Good;当日刚评过尚未到期的卡不重复推进) */
  private async advanceReviewCardsOnPass(studentId: bigint, questionIds: bigint[]): Promise<void> {
    const uniqKeys = [...new Set(questionIds)].map((id) => `wq:${id}`);
    const cards = await this.prisma.client.reviewCard.findMany({
      where: { studentId, cardKey: { in: uniqKeys } },
    });
    if (!cards.length) return;
    const now = new Date();
    for (const cur of cards) {
      if (cur.reps > 0 && cur.due.getTime() > now.getTime() + 60_000) continue;
      const elapsedDays = cur.lastReview
        ? Math.max(0, Math.floor((now.getTime() - cur.lastReview.getTime()) / 86400_000))
        : 0;
      const next = FSRS_SCHEDULER.next(toFsrsCard(cur), now, Rating.Good).card;
      await this.prisma.client.reviewCard.update({
        where: { id: cur.id },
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
    }
  }

  /**
   * 课后作业出分后为该生自动生成「订正」作业(2026-09-02 走查 E-4 / F-5 拍板:保留 correction 并让它真的产生)。
   * - 只对 kind=homework 且有讲次锚点的作业;只收本次答错的**客观题**(主观题无法在线判分);
   * - 每 (讲次, 学生) 最多一份:已存在 open 的 correction 作业则跳过(重复 finalize / 多次出分幂等);
   * - 卷:type=practice,名「订正 · 原卷名」,分值沿用来源卷面分;作业:kind=correction,target=本人,
   *   teacherId 沿用来源作业(进教师作业总览),scoreCounted=false(订正不计分)。
   * 学生端时间线据 pending 的 correction 作业按 lessonId 显示「订正错题」入口。
   */
  async createCorrectionForAttempt(
    studentId: bigint,
    source: { id: bigint; lessonId: bigint | null; paperId: bigint; teacherId: bigint | null },
    wrongObjective: { questionId: bigint; answerId: bigint }[],
  ): Promise<void> {
    if (source.lessonId == null || !wrongObjective.length) return;
    const sid = num(studentId);
    const existing = await this.prisma.client.assignment.findFirst({
      where: { kind: 'correction', lessonId: source.lessonId, target: { path: ['studentIds'], array_contains: [sid] } },
      select: { id: true },
    });
    if (existing) return;
    const [srcPaper, pqs] = await Promise.all([
      this.prisma.client.paper.findFirst({ where: { id: source.paperId }, select: { name: true } }),
      this.prisma.client.paperQuestion.findMany({
        where: { paperId: source.paperId, questionId: { in: wrongObjective.map((w) => w.questionId) } },
        select: { questionId: true, score: true },
      }),
    ]);
    const scoreOf = new Map(pqs.map((p) => [String(p.questionId), dec(p.score) ?? 5]));
    const scores = wrongObjective.map((w) => scoreOf.get(String(w.questionId)) ?? 5);
    const creatorId = source.teacherId ?? studentId;
    await this.prisma.client.$transaction(async (tx) => {
      const paper = await tx.paper.create({
        data: {
          creatorId,
          name: `订正 · ${srcPaper?.name ?? '课后作业'}`,
          type: 'practice',
          totalScore: scores.reduce((s, x) => s + x, 0),
          status: 'published',
        } as never,
      });
      await tx.paperQuestion.createMany({
        data: wrongObjective.map((w, i) => ({ paperId: paper.id, questionId: w.questionId, seq: i + 1, score: scores[i] })) as never,
      });
      await tx.assignment.create({
        data: {
          paperId: paper.id,
          lessonId: source.lessonId,
          teacherId: source.teacherId,
          kind: 'correction',
          target: { studentIds: [sid] },
          dueAt: null,
          scoreCounted: false,
        } as never,
      });
    });
  }

  // ---------------- 内部 ----------------

  /** 按错题生成 practice paper(分值沿用来源卷面分)+ wrong_redo assignment */
  private async buildRedoAssignment(
    user: JwtUser,
    entries: { questionId: bigint; sourceAnswerId: bigint }[],
    paperName: string,
  ): Promise<AssignmentDto> {
    // 错题重做仅限客观题:排除 solution 与公式填空(需 join question.type/answer 判定),
    // 主观类题目无法即时判分自动清账,不纳入重做卷;过滤后为空则不建空卷,抛 ERR_WRONG_NOT_REDOABLE。
    const qMeta = await this.prisma.client.question.findMany({
      where: { id: { in: entries.map((e) => e.questionId) } },
      select: { id: true, type: true, answer: true },
    });
    const reviewable = new Set(
      qMeta.filter((q) => questionNeedsReview(q.type, q.answer)).map((q) => String(q.id)),
    );
    const redoable = entries.filter((e) => !reviewable.has(String(e.questionId)));
    if (!redoable.length)
      throw new BizException(ERR_WRONG_NOT_REDOABLE, '错题均为主观题/公式填空,暂不支持重做');

    // 来源卷面分:批量查询 source_answer → attempt → assignment.paper 的 paper_questions.score(消除 2N 循环查询)
    const srcAnswerIds = [...new Set(redoable.map((e) => e.sourceAnswerId))];
    const srcAnswers = srcAnswerIds.length
      ? await this.prisma.client.answer.findMany({
          where: { id: { in: srcAnswerIds } },
          select: {
            id: true,
            attempt: { select: { assignment: { select: { paperId: true } } } },
          },
        })
      : [];
    const paperIdByAnswer = new Map(
      srcAnswers.map((a) => [String(a.id), a.attempt.assignment.paperId]),
    );
    const srcPaperIds = [...new Set(srcAnswers.map((a) => a.attempt.assignment.paperId))];
    const redoQIds = [...new Set(redoable.map((e) => e.questionId))];
    const srcPqs =
      srcPaperIds.length && redoQIds.length
        ? await this.prisma.client.paperQuestion.findMany({
            where: { paperId: { in: srcPaperIds }, questionId: { in: redoQIds } },
            select: { paperId: true, questionId: true, score: true },
          })
        : [];
    const pqScoreMap = new Map(
      srcPqs.map((p) => [`${p.paperId}:${p.questionId}`, dec(p.score) ?? 5]),
    );
    const scores = redoable.map((e) => {
      const pid = paperIdByAnswer.get(String(e.sourceAnswerId));
      return pid != null ? (pqScoreMap.get(`${pid}:${e.questionId}`) ?? 5) : 5;
    });
    const totalScore = scores.reduce((s, x) => s + x, 0);
    const paper = await this.prisma.client.$transaction(async (tx) => {
      const created = await tx.paper.create({
        data: {
          creatorId: BigInt(user.uid),
          name: paperName,
          type: 'practice',
          totalScore,
          status: 'published',
        } as never,
      });
      await tx.paperQuestion.createMany({
        data: redoable.map((e, i) => ({
          paperId: created.id,
          questionId: e.questionId,
          seq: i + 1,
          score: scores[i],
        })) as never,
      });
      return created;
    });
    // 复用 A4 的发布口径:wrong_redo → scoreCounted=false,target=本人
    return this.assignments.create(user, {
      paperId: num(paper.id),
      kind: 'wrong_redo',
      target: { studentIds: [user.uid] },
    } as never);
  }
}

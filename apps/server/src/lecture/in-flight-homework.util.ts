import type { QuestionFigure } from '@jingyun/contracts';
import { num } from '../admin/helpers';
import type { PrismaService } from '../prisma/prisma.service';

/**
 * 查询本机构内该学生所有“在途未完结作业”覆盖的受保护题目 ID 集合（修复 S-1、S-2）：
 * - 覆盖范围：`target.courseId` 属于该生 `active` 选课（且课程未软删），或 `target.studentIds` 包含 `studentUid`；
 * - 未完结判定：凡该生在该作业下尚无 `status === 'graded'` 的 `Attempt`
 *   （即尚未开始作答、`in_progress` 作答中、或 `submitted` 待教师复核出分），
 *   该作业试卷（`paper_questions`）内的全部 `questionId` 均视为在途受保护题目。
 */
export async function getInFlightHomeworkQuestionIds(
  prisma: PrismaService,
  studentUid: number,
): Promise<Set<number>> {
  const sid = BigInt(studentUid);

  const [enrolled, allAssignments] = await Promise.all([
    prisma.client.courseStudent.findMany({
      where: {
        studentId: sid,
        status: 'active',
        course: { deletedAt: null },
      },
      select: { courseId: true },
    }),
    prisma.client.assignment.findMany({
      select: { id: true, paperId: true, kind: true, target: true },
    }),
  ]);

  if (!allAssignments.length) {
    return new Set<number>();
  }

  const activeCourseIds = new Set(enrolled.map((e) => num(e.courseId)));
  const coveredAssignments = allAssignments.filter((a) => {
    const t = (a.target ?? {}) as { courseId?: number; studentIds?: number[] };
    if (t.courseId != null && activeCourseIds.has(Number(t.courseId))) {
      return true;
    }
    if (Array.isArray(t.studentIds) && t.studentIds.some((id) => Number(id) === studentUid)) {
      return true;
    }
    return false;
  });

  if (!coveredAssignments.length) {
    return new Set<number>();
  }

  const gradedAttempts = await prisma.client.attempt.findMany({
    where: {
      studentId: sid,
      assignmentId: { in: coveredAssignments.map((a) => a.id) },
      status: 'graded',
    },
    select: { assignmentId: true },
  });
  const gradedAssignmentIds = new Set(gradedAttempts.map((at) => String(at.assignmentId)));

  const inFlightPaperIds = [
    ...new Set(
      coveredAssignments
        .filter((a) => !gradedAssignmentIds.has(String(a.id)))
        .map((a) => a.paperId),
    ),
  ];
  if (!inFlightPaperIds.length) {
    return new Set<number>();
  }

  const paperQuestions = await prisma.client.paperQuestion.findMany({
    where: { paperId: { in: inFlightPaperIds } },
    select: { questionId: true },
  });

  return new Set(paperQuestions.map((pq) => num(pq.questionId)));
}

/** 过滤掉解析/参考答案/评分细则插图，仅保留题干与选项插图（修复 S-1、S-6） */
export function stripAnalysisFigures(rawFigures: unknown): QuestionFigure[] {
  if (!Array.isArray(rawFigures)) return [];
  return (rawFigures as QuestionFigure[]).filter((f) => {
    const target = f?.anchor?.target;
    return target !== 'analysis' && target !== 'reference' && target !== 'rubric';
  });
}

/** 提取解析相关插图，供单题自测揭晓解析时下发 */
export function extractAnalysisFigures(rawFigures: unknown): QuestionFigure[] {
  if (!Array.isArray(rawFigures)) return [];
  return (rawFigures as QuestionFigure[]).filter((f) => {
    const target = f?.anchor?.target;
    return target === 'analysis' || target === 'reference' || target === 'rubric';
  });
}

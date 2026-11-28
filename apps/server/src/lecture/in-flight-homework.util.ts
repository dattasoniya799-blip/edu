import type { QuestionFigure } from '@jingyun/contracts';
import { num } from '../common/helpers';
import type { PrismaService } from '../prisma/prisma.service';

async function collectProtectedQuestionIds(
  prisma: PrismaService,
  studentUid: number,
  opts: { includeDiagnosisSessions: boolean },
): Promise<Set<number>> {
  const sid = BigInt(studentUid);

  const [enrolled, allAssignments, activeDiagnosis] = await Promise.all([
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
    opts.includeDiagnosisSessions
      ? prisma.client.diagnosisSession.findMany({
          where: { studentId: sid, status: 'in_progress' },
          select: { scopeConfig: true },
        })
      : Promise.resolve([]),
  ]);

  const protectedIds = new Set<number>();

  // 1) 在途自适应诊断会话当前待测题(防通过 /check、/explainer、错题本或闪卡偷看答案)
  for (const ds of activeDiagnosis) {
    const cfg = (ds.scopeConfig ?? {}) as {
      pendingQuestionId?: unknown;
      activeProbeQuestionId?: unknown;
    };
    for (const rawQid of [cfg.pendingQuestionId, cfg.activeProbeQuestionId]) {
      const qid = Number(rawQid);
      if (Number.isInteger(qid) && qid > 0) {
        protectedIds.add(qid);
      }
    }
  }

  const enrolledCourseBigIds = enrolled.map((e) => e.courseId);
  const activeCourseIds = new Set(enrolledCourseBigIds.map((id) => num(id)));

  // 2) 已开课(live / paused)实时课堂环节挂载的练习/作业卷(首答懒建 in_class assignment 前即受保护；
  //    scheduled 预排课不提前封锁课前预习)
  const liveSessions = enrolledCourseBigIds.length
    ? await prisma.client.classSession.findMany({
        where: {
          status: { in: ['live', 'paused'] },
          lesson: { courseId: { in: enrolledCourseBigIds } },
        },
        select: {
          lesson: {
            select: {
              segments: {
                where: { type: { in: ['practice', 'homework'] }, paperId: { not: null } },
                select: { paperId: true },
              },
            },
          },
        },
      })
    : [];

  const inFlightPaperIdSet = new Set<bigint>();
  for (const sess of liveSessions) {
    for (const seg of sess.lesson.segments) {
      if (seg.paperId != null) {
        inFlightPaperIdSet.add(seg.paperId);
      }
    }
  }

  // 3) 作业维度判定：
  //    - homework / consolidation：尚无 graded attempt，或当前存在 in_progress / submitted attempt(含二刷重做中) → 受保护；
  //    - in_class / wrong_redo / correction / review：仅当该生实际存在 in_progress / submitted 活跃作答时受保护
  //      (避免缺勤未答 in_class 或未开答 wrong_redo 永久封死图谱诊断与自学)。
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

  if (coveredAssignments.length > 0) {
    const attempts = await prisma.client.attempt.findMany({
      where: {
        studentId: sid,
        assignmentId: { in: coveredAssignments.map((a) => a.id) },
      },
      select: { assignmentId: true, status: true },
    });

    const gradedAssignmentIds = new Set<string>();
    const activeAttemptAssignmentIds = new Set<string>();
    for (const at of attempts) {
      const key = String(at.assignmentId);
      if (at.status === 'graded') {
        gradedAssignmentIds.add(key);
      } else if (at.status === 'in_progress' || at.status === 'submitted') {
        activeAttemptAssignmentIds.add(key);
      }
    }

    for (const a of coveredAssignments) {
      const key = String(a.id);
      const isMandatoryKind = a.kind === 'homework' || a.kind === 'consolidation';
      const isProtected = isMandatoryKind
        ? !gradedAssignmentIds.has(key) || activeAttemptAssignmentIds.has(key)
        : activeAttemptAssignmentIds.has(key);
      if (isProtected) {
        inFlightPaperIdSet.add(a.paperId);
      }
    }
  }

  if (inFlightPaperIdSet.size > 0) {
    const paperQuestions = await prisma.client.paperQuestion.findMany({
      where: { paperId: { in: [...inFlightPaperIdSet] } },
      select: { questionId: true },
    });
    for (const pq of paperQuestions) {
      protectedIds.add(num(pq.questionId));
    }
  }

  return protectedIds;
}

/**
 * 查询本机构内该学生所有“在途未完结作业/测评/直播课”覆盖的受保护题目 ID 集合：
 * - 含活跃 DiagnosisSession(in_progress)当前待测题；
 * - 含选课班级处于 live/paused 课堂的随堂练与课后作业试卷；
 * - homework / consolidation：未出分或正处于重做作答中；
 * - in_class / wrong_redo / correction / review：仅当存在 in_progress / submitted 作答时封锁。
 */
export async function getInFlightHomeworkQuestionIds(
  prisma: PrismaService,
  studentUid: number,
): Promise<Set<number>> {
  return collectProtectedQuestionIds(prisma, studentUid, { includeDiagnosisSessions: true });
}

/**
 * 自适应诊断候选池排除题集：
 * 仅排除未出分的 homework/consolidation、正处于 in_progress/submitted 的活跃作答及 live/paused 课堂卷，
 * 使未开启重做的错题本题目仍可在诊断中正常抽测。
 */
export async function getDiagnosisExcludedQuestionIds(
  prisma: PrismaService,
  studentUid: number,
): Promise<Set<number>> {
  return collectProtectedQuestionIds(prisma, studentUid, { includeDiagnosisSessions: false });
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

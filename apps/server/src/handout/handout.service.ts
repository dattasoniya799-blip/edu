import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  DiagnosisNodeStateDto,
  DiagnosisPathItemDto,
  DiagnosisRootGapDto,
  DiagnosisStepRecordDto,
  HandoutKind,
  HandoutPaperSize,
  HandoutPdfResultDto,
  KpNodeMetaDto,
  MasteryBand,
  QuestionAnswer,
  RubricStep,
} from '@jingyun/contracts';
import { randomBytes } from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import { dirname, resolve, sep } from 'path';
import { num } from '../admin/helpers';
import type { JwtUser } from '../auth/auth.service';
import { getJwtSecret } from '../common/env-assert';
import { PrismaService } from '../prisma/prisma.service';
import { signStorageUrl } from '../upload/storage/storage-sign.util';
import { GenerateHandoutDto } from './handout.dto';
import {
  escapeTypstText,
  renderFallbackSafeTypst,
  renderMixedToTypst,
} from './latex-to-typst.util';
import { TypstCompilerService } from './typst-compiler.service';

interface QuestionRenderItem {
  seq: number;
  type: string;
  subject: string;
  score?: number;
  stemLatex: string;
  options: { label: string; contentLatex: string; isCorrect: boolean }[];
  answer: QuestionAnswer | null;
  rubric: RubricStep[];
  analysisLatex: string | null;
  analysisBriefLatex: string | null;
  analysisDetailLatex: string | null;
}

interface KpRenderItem {
  id: number;
  code: string;
  name: string;
  subject: string;
  grade: string | null;
  chapter: string | null;
  section: string | null;
  summary: string | null;
  content: string | null;
  meta: KpNodeMetaDto;
  examples: QuestionRenderItem[];
}

interface WrongBookRenderItem {
  seq: number;
  questionId: number;
  wrongCount: number;
  status: string;
  errorCauseLabel: string;
  nextReviewDate: string;
  sourceName: string;
  kpNames: string[];
  question: QuestionRenderItem;
}

const ERROR_CAUSE_LABELS: Record<string, string> = {
  reading: '审题失误',
  concept: '概念不清',
  calculation: '计算粗心',
  method: '方法卡壳',
};

const MASTERY_BAND_INFO: Record<MasteryBand, { label: string; color: string; bg: string }> = {
  mastered: { label: '已掌握', color: '#15803d', bg: '#dcfce7' },
  partial: { label: '部分掌握', color: '#1d4ed8', bg: '#dbeafe' },
  weak: { label: '薄弱项', color: '#b45309', bg: '#fef3c7' },
  gap: { label: '断层缺口', color: '#b91c1c', bg: '#fee2e2' },
};

const QUESTION_TYPE_LABELS: Record<string, string> = {
  single: '单选题',
  multi: '多选题',
  blank: '填空题',
  solution: '解答题',
};

@Injectable()
export class HandoutService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cfg: ConfigService,
    private readonly compiler: TypstCompilerService,
  ) {}

  /** POST /handouts/pdf */
  async generatePdf(user: JwtUser, dto: GenerateHandoutDto): Promise<HandoutPdfResultDto> {
    const paperSize: HandoutPaperSize = dto.paperSize ?? 'A4';
    const shortId = randomBytes(2).toString('hex').toUpperCase();

    let qrAnchorCode = '';
    let filenamePrefix = '';
    let badgeText = '';
    let badgeColor = '#1d4ed8';
    let subtitle = '';
    let buildBody: (safeMode: boolean) => string;

    if (dto.kind === 'lesson_student_blank' || dto.kind === 'lesson_teacher_key') {
      if (user.role !== 'teacher') {
        throw new ForbiddenException('仅教师可导出讲义');
      }
      const isTeacherKey = dto.kind === 'lesson_teacher_key';
      const { kpItems, paperTitle, paperQuestions } = await this.loadLessonData(dto);
      const anchorKey = kpItems.length
        ? `KP-${kpItems[0].id}`
        : `PR-${dto.paperId}`;
      qrAnchorCode = `JY-${isTeacherKey ? 'H2' : 'H1'}-${anchorKey}-${shortId}`;
      filenamePrefix = isTeacherKey ? '鲸云讲义-教师红字详案' : '鲸云讲义-学生挖空版';
      badgeText = isTeacherKey ? '教师红字批注详案' : '学生挖空笔记讲义';
      badgeColor = isTeacherKey ? '#b91c1c' : '#1d4ed8';
      subtitle = paperTitle
        ? `试卷：${paperTitle}`
        : kpItems.map((k) => k.name).slice(0, 2).join(' / ');

      buildBody = (safeMode) =>
        this.renderLessonBody({
          isTeacherKey,
          kpItems,
          paperTitle,
          paperQuestions,
          safeMode,
        });
    } else if (dto.kind === 'diagnosis_report') {
      if (dto.diagnosisSessionId == null) {
        throw new BadRequestException('diagnosisSessionId 必填');
      }
      const reportData = await this.loadDiagnosisData(user, dto.diagnosisSessionId);
      qrAnchorCode = `JY-DR-${dto.diagnosisSessionId}-${shortId}`;
      filenamePrefix = `鲸云诊断处方单-${reportData.studentName}`;
      badgeText = '自适应诊断星图与补弱处方单';
      badgeColor = '#0f766e';
      subtitle = `${reportData.studentName} · ${reportData.subject}`;

      buildBody = (safeMode) => this.renderDiagnosisBody(reportData, safeMode);
    } else if (dto.kind === 'student_wrong_booklet') {
      const bookletData = await this.loadWrongBookletData(user, dto.studentId, dto.subject);
      qrAnchorCode = `JY-WB-${user.orgId}-${bookletData.studentId}-${shortId}`;
      filenamePrefix = `鲸云错题周清册-${bookletData.studentName}`;
      badgeText = '专属二维码错题周清册';
      badgeColor = '#7c3aed';
      subtitle = `${bookletData.studentName}${dto.subject ? ` · ${dto.subject}` : ''}`;

      buildBody = (safeMode) => this.renderWrongBookletBody(bookletData, safeMode);
    } else {
      throw new BadRequestException('不支持的讲义类型');
    }

    const qrPayload = `jingyun://handout?code=${encodeURIComponent(qrAnchorCode)}&kind=${dto.kind}`;
    const qrSvg = await this.compiler.generateQrSvg(qrPayload);
    const preamble = this.compiler.buildDocumentPreamble({
      paperSize,
      badgeText,
      badgeColor,
      subtitle,
      qrAnchorCode,
      qrSvg,
    });

    const primarySource = preamble + buildBody(false);
    const fallbackSource = preamble + buildBody(true);
    const compiled = this.compiler.compilePdf(primarySource, fallbackSource);

    const fileId = randomBytes(12).toString('hex');
    const ossKey = `resource/${user.orgId}/handouts/${fileId}.pdf`;
    await this.savePdfToStorage(ossKey, compiled.buffer);

    const base = this.cfg.get<string>(
      'UPLOAD_PUBLIC_BASE',
      `http://127.0.0.1:${this.cfg.get('PORT', '3000')}`,
    );
    const secret = getJwtSecret(this.cfg);
    const downloadUrl = signStorageUrl(base, secret, ossKey);
    const safeFilename = `${filenamePrefix.replace(/[\\/:*?"<>|]/g, '_')}-${qrAnchorCode}.pdf`;

    return {
      downloadUrl,
      ossKey,
      filename: safeFilename,
      pageCount: compiled.pageCount,
      kind: dto.kind,
      paperSize,
      qrAnchorCode,
    };
  }

  // ==================== 数据查询与租户校验 ====================

  private async loadLessonData(dto: GenerateHandoutDto): Promise<{
    kpItems: KpRenderItem[];
    paperTitle: string | null;
    paperQuestions: QuestionRenderItem[];
  }> {
    const hasKp = Array.isArray(dto.kpNodeIds) && dto.kpNodeIds.length > 0;
    const hasPaper = dto.paperId != null;
    if (!hasKp && !hasPaper) {
      throw new BadRequestException('请至少提供 kpNodeIds 或 paperId');
    }

    const kpItems: KpRenderItem[] = [];
    if (hasKp) {
      const uniqIds = [...new Set(dto.kpNodeIds!)];
      const nodes = await this.prisma.client.kpNode.findMany({
        where: { id: { in: uniqIds.map(BigInt) } },
        include: { graph: { select: { subject: true } } },
      });
      if (nodes.length !== uniqIds.length) {
        throw new NotFoundException('知识点不存在');
      }
      const nodeMap = new Map(nodes.map((n) => [num(n.id), n]));

      const tags = await this.prisma.client.questionTag.findMany({
        where: {
          nodeId: { in: uniqIds.map(BigInt) },
          question: { deletedAt: null },
        },
        include: {
          question: {
            include: {
              options: { orderBy: { label: 'asc' } },
            },
          },
        },
        orderBy: { id: 'asc' },
      });

      const examplesByNode = new Map<number, QuestionRenderItem[]>();
      for (const t of tags) {
        const nid = num(t.nodeId);
        const list = examplesByNode.get(nid) ?? [];
        if (list.length >= 4) continue;
        if (list.some((q) => q.stemLatex === t.question.stemLatex)) continue;
        list.push(this.mapQuestion(t.question, list.length + 1));
        examplesByNode.set(nid, list);
      }

      for (const id of uniqIds) {
        const n = nodeMap.get(id)!;
        const meta =
          n.meta && typeof n.meta === 'object' && !Array.isArray(n.meta)
            ? (n.meta as KpNodeMetaDto)
            : {};
        kpItems.push({
          id: num(n.id),
          code: n.code,
          name: n.name,
          subject: n.graph.subject,
          grade: n.grade,
          chapter: n.chapter,
          section: n.section,
          summary: n.summary,
          content: n.content,
          meta,
          examples: examplesByNode.get(id) ?? [],
        });
      }
    }

    let paperTitle: string | null = null;
    const paperQuestions: QuestionRenderItem[] = [];
    if (hasPaper) {
      const paper = await this.prisma.client.paper.findFirst({
        where: { id: BigInt(dto.paperId!) },
        include: {
          questions: {
            orderBy: { seq: 'asc' },
            include: {
              question: {
                include: {
                  options: { orderBy: { label: 'asc' } },
                },
              },
            },
          },
        },
      });
      if (!paper) {
        throw new NotFoundException('试卷不存在');
      }
      paperTitle = paper.name;
      for (const pq of paper.questions) {
        paperQuestions.push(this.mapQuestion(pq.question, pq.seq, Number(pq.score)));
      }
    }

    return { kpItems, paperTitle, paperQuestions };
  }

  private async loadDiagnosisData(user: JwtUser, sessionId: number) {
    const session = await this.prisma.client.diagnosisSession.findFirst({
      where: { id: BigInt(sessionId) },
      include: {
        student: { select: { id: true, name: true, studentNo: true } },
      },
    });
    if (!session) {
      throw new NotFoundException('诊断会话不存在');
    }
    if (user.role === 'student' && session.studentId !== BigInt(user.uid)) {
      throw new NotFoundException('诊断会话不存在');
    }

    const history = Array.isArray(session.history)
      ? (session.history as unknown as DiagnosisStepRecordDto[])
      : [];
    const rootGaps = Array.isArray(session.rootGaps)
      ? (session.rootGaps as unknown as DiagnosisRootGapDto[])
      : [];
    const recommendedPath = Array.isArray(session.recommendedPath)
      ? (session.recommendedPath as unknown as DiagnosisPathItemDto[])
      : [];

    const nodes = await this.parseDiagnosisNodes(session.posterior, history);
    const answeredCount = history.length;
    const correctCount = history.filter((h) => h.isCorrect).length;
    const accuracy = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;
    const overallScore = nodes.length
      ? Math.round(nodes.reduce((acc, n) => acc + n.prob, 0) / nodes.length)
      : accuracy;

    return {
      sessionId: num(session.id),
      studentName: session.student.name,
      studentNo: session.student.studentNo ?? '-',
      subject: session.subject,
      status: session.status,
      maxQuestions: session.maxQuestions,
      answeredCount,
      correctCount,
      accuracy,
      overallScore,
      nodes,
      rootGaps,
      recommendedPath,
      history,
      startedAt: session.startedAt,
      completedAt: session.completedAt,
    };
  }

  private async parseDiagnosisNodes(
    posteriorRaw: unknown,
    history: DiagnosisStepRecordDto[],
  ): Promise<DiagnosisNodeStateDto[]> {
    const testedSet = new Set(history.map((h) => Number(h.kpNodeId)));

    // 情况 1: { nodes: DiagnosisNodeStateDto[] } 或数组
    if (Array.isArray(posteriorRaw)) {
      return (posteriorRaw as DiagnosisNodeStateDto[]).map((n) => ({
        ...n,
        prob: this.normalizeProb(n.prob),
        band: n.band ?? this.bandOf(this.normalizeProb(n.prob)),
      }));
    }
    if (
      posteriorRaw &&
      typeof posteriorRaw === 'object' &&
      Array.isArray((posteriorRaw as Record<string, unknown>).nodes)
    ) {
      return ((posteriorRaw as Record<string, unknown>).nodes as DiagnosisNodeStateDto[]).map((n) => {
        const p = this.normalizeProb(n.prob);
        return { ...n, prob: p, band: n.band ?? this.bandOf(p) };
      });
    }

    // 情况 2: { [nodeId]: number | { prob, ... } }
    if (posteriorRaw && typeof posteriorRaw === 'object') {
      const entries = Object.entries(posteriorRaw as Record<string, unknown>).filter(
        ([k]) => /^\d+$/.test(k),
      );
      if (entries.length) {
        const rawNums = entries
          .map(([, v]) =>
            typeof v === 'number'
              ? v
              : v && typeof v === 'object' && typeof (v as { prob?: number }).prob === 'number'
                ? (v as { prob: number }).prob
                : 0.5,
          );
        const maxVal = Math.max(...rawNums);
        const isUnitScale = maxVal <= 1;

        const nodeIds = entries.map(([k]) => BigInt(k));
        const kpRows = await this.prisma.client.kpNode.findMany({
          where: { id: { in: nodeIds } },
          select: { id: true, code: true, name: true, chapter: true },
        });
        const kpMap = new Map(kpRows.map((r) => [String(r.id), r]));

        return entries.map(([k, v]) => {
          const obj = v && typeof v === 'object' ? (v as Partial<DiagnosisNodeStateDto>) : null;
          const rawP = typeof v === 'number' ? v : typeof obj?.prob === 'number' ? obj.prob : 0.5;
          const prob = Math.max(0, Math.min(100, Math.round(isUnitScale ? rawP * 100 : rawP)));
          const kp = kpMap.get(k);
          return {
            nodeId: Number(k),
            code: obj?.code ?? kp?.code ?? `KP-${k}`,
            name: obj?.name ?? kp?.name ?? `知识点 #${k}`,
            chapter: obj?.chapter ?? kp?.chapter ?? '未分章节',
            prob,
            band: obj?.band ?? this.bandOf(prob),
            testedDirect: obj?.testedDirect ?? testedSet.has(Number(k)),
          };
        });
      }
    }

    // 兜底：若 posterior 为空，从 history 提取节点
    const byNode = new Map<number, { code: string; name: string; ok: number; total: number }>();
    for (const h of history) {
      const cur = byNode.get(h.kpNodeId) ?? { code: h.kpCode, name: h.kpName, ok: 0, total: 0 };
      cur.total += 1;
      if (h.isCorrect) cur.ok += 1;
      byNode.set(h.kpNodeId, cur);
    }
    return [...byNode.entries()].map(([nodeId, v]) => {
      const prob = Math.round((v.ok / v.total) * 100);
      return {
        nodeId,
        code: v.code,
        name: v.name,
        chapter: '本次测评',
        prob,
        band: this.bandOf(prob),
        testedDirect: true,
      };
    });
  }

  private normalizeProb(p: number): number {
    if (!Number.isFinite(p)) return 0;
    if (p > 0 && p <= 1) return Math.round(p * 100);
    return Math.max(0, Math.min(100, Math.round(p)));
  }

  private bandOf(prob: number): MasteryBand {
    if (prob >= 80) return 'mastered';
    if (prob >= 60) return 'partial';
    if (prob >= 40) return 'weak';
    return 'gap';
  }

  private async loadWrongBookletData(
    user: JwtUser,
    studentIdParam?: number,
    subjectFilter?: string,
  ): Promise<{
    studentId: number;
    studentName: string;
    studentNo: string;
    subject: string | null;
    items: WrongBookRenderItem[];
    isClearedOnly: boolean;
  }> {
    let targetStudentId: bigint;
    if (user.role === 'student') {
      if (studentIdParam != null && BigInt(studentIdParam) !== BigInt(user.uid)) {
        throw new NotFoundException('学生不存在');
      }
      targetStudentId = BigInt(user.uid);
    } else {
      if (studentIdParam == null) {
        throw new BadRequestException('教师导出学生错题本时 studentId 必填');
      }
      targetStudentId = BigInt(studentIdParam);
    }

    const student = await this.prisma.client.user.findFirst({
      where: { id: targetStudentId, role: 'student', deletedAt: null },
      select: { id: true, name: true, studentNo: true },
    });
    if (!student) {
      throw new NotFoundException('学生不存在');
    }

    let entries = await this.prisma.client.wrongBookEntry.findMany({
      where: { studentId: targetStudentId, status: 'open' },
      orderBy: [{ wrongCount: 'desc' }, { id: 'desc' }],
      take: 30,
      include: {
        sourceAnswer: {
          select: {
            attempt: {
              select: { assignment: { select: { paper: { select: { name: true } } } } },
            },
          },
        },
      },
    });
    let isClearedOnly = false;
    if (!entries.length) {
      const cleared = await this.prisma.client.wrongBookEntry.findMany({
        where: { studentId: targetStudentId, status: 'cleared' },
        orderBy: [{ updatedAt: 'desc' }],
        take: 10,
        include: {
          sourceAnswer: {
            select: {
              attempt: {
                select: { assignment: { select: { paper: { select: { name: true } } } } },
              },
            },
          },
        },
      });
      if (cleared.length) {
        entries = cleared;
        isClearedOnly = true;
      }
    }

    const qIds = [...new Set(entries.map((e) => e.questionId))];
    const questions = qIds.length
      ? await this.prisma.client.question.findMany({
          where: {
            id: { in: qIds },
            ...(subjectFilter ? { subject: subjectFilter } : {}),
          },
          include: {
            options: { orderBy: { label: 'asc' } },
            tags: {
              where: { node: { graph: { graphType: 'curriculum_knowledge' } } },
              select: { node: { select: { name: true } } },
            },
          },
        })
      : [];
    const qMap = new Map(questions.map((q) => [String(q.id), q]));

    const cards = qIds.length
      ? await this.prisma.client.reviewCard.findMany({
          where: {
            studentId: targetStudentId,
            cardKey: { in: qIds.map((id) => `wq:${id}`) },
          },
          select: { questionId: true, due: true },
        })
      : [];
    const dueMap = new Map<string, string>();
    for (const c of cards) {
      if (c.questionId != null) {
        dueMap.set(String(c.questionId), c.due.toISOString().slice(0, 10));
      }
    }

    const items: WrongBookRenderItem[] = [];
    for (const entry of entries) {
      const q = qMap.get(String(entry.questionId));
      if (!q) continue;
      const seq = items.length + 1;
      const causeKey = entry.errorCause ?? '';
      items.push({
        seq,
        questionId: num(entry.questionId),
        wrongCount: entry.wrongCount,
        status: entry.status,
        errorCauseLabel: ERROR_CAUSE_LABELS[causeKey] ?? '待标注',
        nextReviewDate: dueMap.get(String(entry.questionId)) ?? '待安排',
        sourceName: entry.sourceAnswer?.attempt?.assignment?.paper?.name ?? '日常练习',
        kpNames: q.tags.map((t) => t.node.name),
        question: this.mapQuestion(q, seq),
      });
    }

    return {
      studentId: num(student.id),
      studentName: student.name,
      studentNo: student.studentNo ?? '-',
      subject: subjectFilter ?? null,
      items,
      isClearedOnly,
    };
  }

  private mapQuestion(
    q: {
      type: string;
      subject: string;
      stemLatex: string;
      answer: unknown;
      rubric: unknown;
      analysisLatex: string | null;
      analysisBriefLatex: string | null;
      analysisDetailLatex: string | null;
      options: { label: string; contentLatex: string; isCorrect: boolean }[];
    },
    seq: number,
    score?: number,
  ): QuestionRenderItem {
    return {
      seq,
      type: q.type,
      subject: q.subject,
      score,
      stemLatex: q.stemLatex,
      options: q.options.map((o) => ({
        label: o.label,
        contentLatex: o.contentLatex,
        isCorrect: o.isCorrect,
      })),
      answer: (q.answer as QuestionAnswer) ?? null,
      rubric: Array.isArray(q.rubric) ? (q.rubric as RubricStep[]) : [],
      analysisLatex: q.analysisLatex,
      analysisBriefLatex: q.analysisBriefLatex,
      analysisDetailLatex: q.analysisDetailLatex,
    };
  }

  // ==================== 四大出版级 Typst 模板渲染 ====================

  private tex(input: string | null | undefined, safeMode: boolean): string {
    return safeMode ? renderFallbackSafeTypst(input) : renderMixedToTypst(input);
  }

  private renderLessonBody(params: {
    isTeacherKey: boolean;
    kpItems: KpRenderItem[];
    paperTitle: string | null;
    paperQuestions: QuestionRenderItem[];
    safeMode: boolean;
  }): string {
    const { isTeacherKey, kpItems, paperTitle, paperQuestions, safeMode } = params;
    const chunks: string[] = [];

    for (const kp of kpItems) {
      const starsCount = Math.max(1, Math.min(5, kp.meta.stars ?? 3));
      const starsStr = '★'.repeat(starsCount) + '☆'.repeat(5 - starsCount);
      const freqStr = kp.meta.freq ? ` · ${escapeTypstText(kp.meta.freq)}` : '';
      const metaChips = [kp.subject, kp.grade, kp.chapter]
        .filter((v): v is string => Boolean(v))
        .map(escapeTypstText);
      const tags = (kp.meta.tags ?? []).slice(0, 4).map(escapeTypstText);

      chunks.push(`
#block(width: 100%, fill: rgb("#f8fafc"), stroke: 0.8pt + rgb("#cbd5e1"), radius: 5pt, inset: 10pt)[
  #grid(
    columns: (1fr, auto),
    align: (left + horizon, right + horizon),
    [
      #text(size: 13pt, weight: "bold", fill: rgb("#0f172a"))[${escapeTypstText(kp.name)}]
      #h(6pt)
      #text(size: 8.5pt, fill: rgb("#64748b"))[${escapeTypstText(kp.code)}]
    ],
    [
      #text(size: 9.5pt, fill: rgb("#d97706"), weight: "bold")[${starsStr}${freqStr}]
    ]
  )
  #v(3pt)
  #text(size: 8.5pt, fill: rgb("#475569"))[${metaChips.join('  |  ')}${tags.length ? `  ·  标签：${tags.join('、')}` : ''}]
]
#v(6pt)
`);

      // 直观导读
      const intuition = kp.meta.aiIntuition || kp.summary;
      if (intuition) {
        chunks.push(`
#block(width: 100%, fill: rgb("#eff6ff"), stroke: (left: 3pt + rgb("#2563eb")), inset: 8pt, radius: 3pt)[
  #text(weight: "bold", fill: rgb("#1e40af"))[【直观导读】]
  ${this.tex(intuition, safeMode)}
]
#v(6pt)
`);
      }

      // 核心要点（学生版挖空 vs 教师版全文）
      const mainBody = [kp.content, kp.meta.imageSummary].filter(Boolean).join('\n\n') || kp.summary || '请结合课堂板书整理本节核心概念与公式推导。';
      if (isTeacherKey) {
        chunks.push(`
#block(width: 100%, stroke: 0.6pt + rgb("#cbd5e1"), radius: 4pt, inset: 9pt)[
  #text(weight: "bold", fill: rgb("#0f172a"))[【核心知识全文（教师详案）】]
  #v(4pt)
  ${this.tex(mainBody, safeMode)}
]
#v(6pt)
`);
      } else {
        chunks.push(`
#block(width: 100%, stroke: 0.7pt + rgb("#94a3b8"), radius: 4pt, inset: 9pt)[
  #text(weight: "bold", fill: rgb("#1d4ed8"))[【核心要点挖空笔记区】]
  #h(6pt)
  #text(size: 8pt, fill: rgb("#64748b"))[（请随堂补全下划线处关键结论与公式）]
  #v(4pt)
  ${this.buildBlankedContent(mainBody, safeMode)}
  #v(6pt)
  #text(size: 8.5pt, fill: rgb("#475569"))[课堂补充笔记：#box(width: 78%, stroke: (bottom: 0.6pt + rgb("#94a3b8")))[#h(10pt)]]
  #v(4pt)
  #box(width: 100%, stroke: (bottom: 0.6pt + rgb("#94a3b8")))[#h(10pt)]
]
#v(6pt)
`);
      }

      // 易错提醒与侧栏
      const sides = kp.meta.sides ?? [];
      if (sides.length || kp.meta.pedagogicalNote) {
        const sideLines = sides.map(
          (s) =>
            `- *${escapeTypstText(s.title || s.kind || '提示')}*：${this.tex(s.body, safeMode)}`,
        );
        if (kp.meta.pedagogicalNote) {
          sideLines.push(`- *教学点拨*：${this.tex(kp.meta.pedagogicalNote, safeMode)}`);
        }
        chunks.push(`
#block(width: 100%, fill: rgb("#fffbeb"), stroke: (left: 3pt + rgb("#d97706")), inset: 8pt, radius: 3pt)[
  #text(weight: "bold", fill: rgb("#b45309"))[【易错提醒与关键侧栏】]
  #v(3pt)
  ${sideLines.join('\n  ')}
]
#v(6pt)
`);
      }

      // 教师版：一句话自测问答
      if (isTeacherKey && kp.meta.quickCheck?.q) {
        chunks.push(`
#block(width: 100%, fill: rgb("#fef2f2"), stroke: (left: 3pt + rgb("#dc2626")), inset: 8pt, radius: 3pt)[
  #text(weight: "bold", fill: rgb("#b91c1c"))[【课堂一句话自测（含标答）】]
  #v(3pt)
  *问*：${this.tex(kp.meta.quickCheck.q, safeMode)}
  #v(2pt)
  #text(fill: rgb("#b91c1c"), weight: "bold")[答]：#text(fill: rgb("#991b1b"))[${this.tex(kp.meta.quickCheck.a, safeMode)}]
]
#v(6pt)
`);
      }

      // 关联典例
      if (kp.examples.length) {
        chunks.push(`#text(size: 10.5pt, weight: "bold", fill: rgb("#0f172a"))[【经典例题演练】]\n#v(4pt)\n`);
        for (const ex of kp.examples) {
          chunks.push(this.renderQuestionBlock(ex, isTeacherKey, safeMode));
        }
      }

      chunks.push(`#v(8pt)\n`);
    }

    // 试卷题目区块（若传入 paperId）
    if (paperQuestions.length) {
      chunks.push(`
#block(width: 100%, fill: rgb("#f1f5f9"), inset: 8pt, radius: 4pt)[
  #text(size: 12pt, weight: "bold", fill: rgb("#0f172a"))[试卷精编讲练：${escapeTypstText(paperTitle ?? '配套练习')}]
  #h(8pt)
  #text(size: 8.5pt, fill: rgb("#475569"))[共 ${paperQuestions.length} 题]
]
#v(6pt)
`);
      for (const q of paperQuestions) {
        chunks.push(this.renderQuestionBlock(q, isTeacherKey, safeMode));
      }
    }

    return chunks.join('\n');
  }

  /** 将教材要点中关键结论/公式等号右侧转为挖空下划线 */
  private buildBlankedContent(content: string, safeMode: boolean): string {
    const lines = content
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    const blankSlot = `#box(width: 36mm, stroke: (bottom: 0.75pt + rgb("#334155")))[#h(36mm)]`;

    const rendered = lines.map((line) => {
      // 若包含行内公式 `$ A = B $`，保留等号左侧并将右侧挖空
      const eqFormulaMatch = line.match(/\$([^$]*?=)([^$]+)\$/);
      if (eqFormulaMatch) {
        const prefix = line.slice(0, eqFormulaMatch.index!);
        const lhs = eqFormulaMatch[1];
        const suffix = line.slice(eqFormulaMatch.index! + eqFormulaMatch[0].length);
        return `${this.tex(prefix, safeMode)}${this.tex(`$${lhs}$`, safeMode)} ${blankSlot}${this.tex(suffix, safeMode)}`;
      }
      // 若包含中文冒号「：」且右侧较长，挖空关键结论
      const colonIdx = line.indexOf('：');
      if (colonIdx > 1 && colonIdx < line.length - 4) {
        const left = line.slice(0, colonIdx + 1);
        return `${this.tex(left, safeMode)} ${blankSlot}（${escapeTypstText(line.slice(colonIdx + 1, colonIdx + 5))}……）`;
      }
      return `${this.tex(line, safeMode)}  ${blankSlot}`;
    });

    return rendered.join('\n\n');
  }

  /** 单题渲染（学生版仅题干+选项+淡灰网格作答区；教师版附朱砂红字答案+Rubric+解析） */
  private renderQuestionBlock(
    q: QuestionRenderItem,
    isTeacherKey: boolean,
    safeMode: boolean,
  ): string {
    const typeLabel = QUESTION_TYPE_LABELS[q.type] ?? '练习题';
    const scoreTag = q.score != null ? `（${q.score} 分）` : '';
    const optsTypst = q.options.length
      ? q.options
          .map((o) => {
            const mark = isTeacherKey && o.isCorrect ? '#text(fill: rgb("#b91c1c"), weight: "bold")[✓] ' : '';
            return `${mark}*${escapeTypstText(o.label)}.* ${this.tex(o.contentLatex, safeMode)}`;
          })
          .join('  #h(10pt)  ')
      : '';

    let tail = '';
    if (isTeacherKey) {
      const answerStr = this.formatAnswerText(q.answer, safeMode);
      const rubricLines = q.rubric.length
        ? q.rubric
            .map(
              (r) =>
                `步骤 ${r.step}（${r.score} 分）：${this.tex(r.desc, safeMode)}`,
            )
            .join('；')
        : '按标准答案要点与步骤分步给分。';
      const analysisRaw =
        q.analysisDetailLatex || q.analysisLatex || q.analysisBriefLatex || '（暂无文字解析）';

      tail = `
  #v(4pt)
  #block(width: 100%, fill: rgb("#fef2f2"), stroke: (left: 2.5pt + rgb("#dc2626")), inset: 7pt, radius: 3pt)[
    #text(fill: rgb("#b91c1c"), weight: "bold")[【标准答案】] #text(fill: rgb("#991b1b"))[${answerStr}]
    #v(3pt)
    #text(fill: rgb("#b91c1c"), weight: "bold")[【评分细则 Rubric】] #text(fill: rgb("#7f1d1d"))[${rubricLines}]
    #v(3pt)
    #text(fill: rgb("#b91c1c"), weight: "bold")[【详细解析与教学点拨】] #text(fill: rgb("#991b1b"))[${this.tex(analysisRaw, safeMode)}]
  ]`;
    } else {
      const rows = q.type === 'solution' ? 6 : 3;
      tail = `
  #v(4pt)
  #text(size: 8pt, fill: rgb("#64748b"))[手写作答区（请保持字迹工整）：]
  #v(2pt)
  ${this.renderFaintGridBox(rows)}`;
    }

    return `
#block(width: 100%, breakable: false, stroke: 0.5pt + rgb("#e2e8f0"), radius: 4pt, inset: 8pt)[
  #text(weight: "bold", fill: rgb("#1e293b"))[第 ${q.seq} 题]
  #h(4pt)
  #box(fill: rgb("#e2e8f0"), inset: (x: 4pt, y: 1.5pt), radius: 2pt)[#text(size: 7.5pt, fill: rgb("#334155"))[${typeLabel}${scoreTag}]]
  #v(3pt)
  ${this.tex(q.stemLatex, safeMode)}
  ${optsTypst ? `#v(4pt)\n  ${optsTypst}` : ''}
  ${tail}
]
#v(6pt)
`;
  }

  /** 带淡灰网格线的手写作答区 */
  private renderFaintGridBox(rows: number): string {
    const cols = 10;
    const cellCount = cols * rows;
    const rowHeights = Array.from({ length: rows }, () => '6.5mm').join(', ');
    const colWidths = Array.from({ length: cols }, () => '1fr').join(', ');
    return `#box(width: 100%, stroke: 0.6pt + rgb("#cbd5e1"), radius: 3pt, clip: true)[
    #table(
      columns: (${colWidths}),
      rows: (${rowHeights}),
      stroke: 0.35pt + rgb("#e2e8f0"),
      ..range(${cellCount}).map(_ => [])
    )
  ]`;
  }

  private renderDiagnosisBody(
    data: Awaited<ReturnType<HandoutService['loadDiagnosisData']>>,
    safeMode: boolean,
  ): string {
    const chunks: string[] = [];

    chunks.push(`
#block(width: 100%, fill: rgb("#f0fdfa"), stroke: 0.8pt + rgb("#99f6e4"), radius: 5pt, inset: 10pt)[
  #text(size: 13pt, weight: "bold", fill: rgb("#0f766e"))[${escapeTypstText(data.studentName)} · ${escapeTypstText(data.subject)}自适应知识图谱诊断报告]
  #v(4pt)
  #grid(
    columns: (1fr, 1fr, 1fr, 1fr),
    gutter: 6pt,
    [学号：*${escapeTypstText(data.studentNo)}*],
    [作答题数：*${data.answeredCount} / ${data.maxQuestions}*],
    [答题正确率：*${data.accuracy}%*],
    [综合掌握分：*${data.overallScore} 分*],
  )
]
#v(8pt)
`);

    // 1. 根源前置断点溯源表
    chunks.push(`#text(size: 11pt, weight: "bold", fill: rgb("#0f172a"))[一、根源前置断点溯源表（先修断层定位）]\n#v(4pt)\n`);
    if (data.rootGaps.length) {
      const gapRows = data.rootGaps.map((g) => {
        const affected = g.affectedNodes?.length
          ? g.affectedNodes.map((a) => `${a.name}（${a.code}）`).join('、')
          : '暂无下游受牵连节点';
        return `[#text(fill: rgb("#b91c1c"), weight: "bold")[${escapeTypstText(g.rootName)}]\\ #text(size: 7.5pt, fill: rgb("#64748b"))[${escapeTypstText(g.rootCode)}]], [#text(fill: rgb("#b91c1c"), weight: "bold")[${this.normalizeProb(g.prob)}%]], [${escapeTypstText(affected)}], [${this.tex(g.reason, safeMode)}]`;
      });
      chunks.push(`
#table(
  columns: (auto, auto, 1fr, 1.2fr),
  inset: 6pt,
  stroke: 0.5pt + rgb("#fca5a5"),
  fill: (x, y) => if y == 0 { rgb("#fee2e2") } else { rgb("#fff5f5") },
  [*根源缺口节点*], [*掌握概率*], [*受牵连下游节点*], [*溯源诊断依据*],
  ${gapRows.join(',\n  ')}
)
#v(8pt)
`);
    } else {
      chunks.push(`
#block(width: 100%, fill: rgb("#f0fdf4"), stroke: 0.6pt + rgb("#86efac"), inset: 8pt, radius: 4pt)[
  #text(fill: rgb("#15803d"), weight: "bold")[未检出显著前置知识断层，基础概念链条较完整。]
]
#v(8pt)
`);
    }

    // 2. 各章节节点四级掌握状态表
    chunks.push(`#text(size: 11pt, weight: "bold", fill: rgb("#0f172a"))[二、各章节知识点四级掌握状态总览]\n#v(4pt)\n`);
    if (data.nodes.length) {
      const sortedNodes = [...data.nodes].sort((a, b) =>
        (a.chapter ?? '').localeCompare(b.chapter ?? '') || a.prob - b.prob,
      );
      const nodeRows = sortedNodes.map((n) => {
        const b = MASTERY_BAND_INFO[n.band] ?? MASTERY_BAND_INFO.weak;
        return `[${escapeTypstText(n.chapter || '综合')}], [${escapeTypstText(n.name)}\\ #text(size: 7.5pt, fill: rgb("#64748b"))[${escapeTypstText(n.code)}]], [${n.prob}%], [#box(fill: rgb("${b.bg}"), inset: (x: 5pt, y: 2pt), radius: 2pt)[#text(size: 8pt, fill: rgb("${b.color}"), weight: "bold")[${b.label}]]], [${n.testedDirect ? '直接测评' : '图谱推断'}]`;
      });
      chunks.push(`
#table(
  columns: (auto, 1fr, auto, auto, auto),
  inset: 5.5pt,
  stroke: 0.5pt + rgb("#cbd5e1"),
  fill: (x, y) => if y == 0 { rgb("#f1f5f9") } else { none },
  [*章节*], [*知识点*], [*后验概率*], [*四级掌握状态*], [*判定方式*],
  ${nodeRows.join(',\n  ')}
)
#v(8pt)
`);
    } else {
      chunks.push(`暂无知识点后验评估明细。\n#v(8pt)\n`);
    }

    // 3. 按拓扑排序的优先补弱学习处方清单
    chunks.push(`#text(size: 11pt, weight: "bold", fill: rgb("#0f172a"))[三、拓扑序优先补弱学习处方清单]\n#v(4pt)\n`);
    const pathList: DiagnosisPathItemDto[] = data.recommendedPath.length
      ? data.recommendedPath
      : [...data.nodes]
          .filter((n) => n.prob < 80)
          .sort((a, b) => a.prob - b.prob)
          .map((n, idx) => ({
            seq: idx + 1,
            nodeId: n.nodeId,
            code: n.code,
            name: n.name,
            prob: n.prob,
            hasDualLesson: false,
          }));

    if (pathList.length) {
      for (const p of pathList) {
        const prob = this.normalizeProb(p.prob);
        chunks.push(`
#block(width: 100%, stroke: 0.5pt + rgb("#cbd5e1"), radius: 3pt, inset: 7pt)[
  *第 ${p.seq} 站：${escapeTypstText(p.name)}*（${escapeTypstText(p.code)}）
  #h(8pt)
  当前掌握度：*${prob}%*
  #h(8pt)
  ${p.hasDualLesson ? '#text(fill: rgb("#0f766e"))[✓ 配套双模微课已就绪]' : '建议复习讲义与典例巩固'}
]
#v(4pt)
`);
      }
    } else {
      chunks.push(`当前所测范围已全部达标，可进入综合提升训练！\n`);
    }

    return chunks.join('\n');
  }

  private renderWrongBookletBody(
    data: Awaited<ReturnType<HandoutService['loadWrongBookletData']>>,
    safeMode: boolean,
  ): string {
    const chunks: string[] = [];

    chunks.push(`
#block(width: 100%, fill: rgb("#f5f3ff"), stroke: 0.8pt + rgb("#ddd6fe"), radius: 5pt, inset: 10pt)[
  #text(size: 13pt, weight: "bold", fill: rgb("#5b21b6"))[${escapeTypstText(data.studentName)} · 专属错题周清订正册]
  #v(4pt)
  #text(size: 9pt, fill: rgb("#4c1d95"))[学号：${escapeTypstText(data.studentNo)}  |  学科范围：${escapeTypstText(data.subject ?? '全部学科')}  |  收录错题：${data.items.length} 道${data.isClearedOnly ? '（已清零回顾）' : ''}]
]
#v(8pt)
`);

    if (!data.items.length) {
      chunks.push(`
#block(width: 100%, fill: rgb("#f0fdf4"), stroke: 0.8pt + rgb("#86efac"), radius: 5pt, inset: 14pt)[
  #align(center)[
    #text(size: 13pt, weight: "bold", fill: rgb("#15803d"))[本周错题满分清零达成！]
    #v(6pt)
    #text(size: 10pt, fill: rgb("#166534"))[当前无可订正的未消错题，请继续保持良好的审题习惯与按时 FSRS 复考节奏。]
  ]
]
#v(10pt)
#text(weight: "bold")[自我反思与下周学习计划：]
#v(4pt)
${this.renderFaintGridBox(6)}
`);
    } else {
      for (const item of data.items) {
        const q = item.question;
        const optsTypst = q.options.length
          ? q.options
              .map((o) => `*${escapeTypstText(o.label)}.* ${this.tex(o.contentLatex, safeMode)}`)
              .join('  #h(10pt)  ')
          : '';
        const kpStr = item.kpNames.length ? item.kpNames.map(escapeTypstText).join('、') : '综合';

        chunks.push(`
#block(width: 100%, breakable: false, stroke: 0.6pt + rgb("#cbd5e1"), radius: 4pt, inset: 9pt)[
  #grid(
    columns: (1fr, auto),
    [
      #text(weight: "bold", size: 10.5pt, fill: rgb("#4c1d95"))[错题 ${item.seq}]
      #h(6pt)
      #box(fill: rgb("#fee2e2"), inset: (x: 5pt, y: 1.5pt), radius: 2pt)[#text(size: 7.5pt, fill: rgb("#b91c1c"), weight: "bold")[累计错误 ${item.wrongCount} 次]]
      #h(4pt)
      #box(fill: rgb("#fef3c7"), inset: (x: 5pt, y: 1.5pt), radius: 2pt)[#text(size: 7.5pt, fill: rgb("#92400e"))[错因：${escapeTypstText(item.errorCauseLabel)}]]
    ],
    [
      #text(size: 8pt, fill: rgb("#64748b"))[下次 FSRS 复考：${escapeTypstText(item.nextReviewDate)}]
    ]
  )
  #v(2pt)
  #text(size: 8pt, fill: rgb("#64748b"))[来源：${escapeTypstText(item.sourceName)}  ·  考点：${kpStr}]
  #v(4pt)
  ${this.tex(q.stemLatex, safeMode)}
  ${optsTypst ? `#v(4pt)\n  ${optsTypst}` : ''}
  #v(6pt)
  #text(size: 8.5pt, weight: "bold", fill: rgb("#334155"))[重做订正手写区：]
  #v(2pt)
  ${this.renderFaintGridBox(5)}
  #v(5pt)
  #block(width: 100%, fill: rgb("#f8fafc"), stroke: 0.5pt + rgb("#cbd5e1"), inset: 6pt, radius: 3pt)[
    #text(size: 8.5pt, weight: "bold", fill: rgb("#475569"))[我的错因反思：]
    #h(6pt)
    #text(size: 8pt, fill: rgb("#475569"))[□ 审题失误   □ 概念不清   □ 计算粗心   □ 方法卡壳]
    #v(6pt)
    #box(width: 100%, stroke: (bottom: 0.5pt + rgb("#94a3b8")))[#h(10pt)]
  ]
]
#v(8pt)
`);
      }
    }

    // 独立分页：《参考答案与精析附录》
    chunks.push(`
#pagebreak()
#block(width: 100%, fill: rgb("#f1f5f9"), inset: 8pt, radius: 4pt)[
  #text(size: 12pt, weight: "bold", fill: rgb("#0f172a"))[《参考答案与精析附录》]
  #h(8pt)
  #text(size: 8.5pt, fill: rgb("#64748b"))[请先独立完成正面重做订正，再翻阅本附录核对思路]
]
#v(6pt)
`);
    if (!data.items.length) {
      chunks.push(`本周错题已全部清零，暂无待核对题目答案。建议重点复习近两周高频核心知识点与易错公式。`);
    } else {
      for (const item of data.items) {
        const q = item.question;
        const ansStr = this.formatAnswerText(q.answer, safeMode);
        const analysis = q.analysisDetailLatex || q.analysisLatex || q.analysisBriefLatex || '请核对标准答案步骤。';
        chunks.push(`
#block(width: 100%, stroke: 0.5pt + rgb("#e2e8f0"), inset: 7pt, radius: 3pt)[
  *错题 ${item.seq}*（${escapeTypstText(q.subject)}）· #text(fill: rgb("#b91c1c"), weight: "bold")[答案：${ansStr}]
  #v(2pt)
  *精析*：${this.tex(analysis, safeMode)}
]
#v(5pt)
`);
      }
    }

    return chunks.join('\n');
  }

  private formatAnswerText(ans: QuestionAnswer | null, safeMode: boolean): string {
    if (!ans) return '略';
    if ('choice' in ans && ans.choice) return escapeTypstText(ans.choice);
    if ('choices' in ans && Array.isArray(ans.choices)) return escapeTypstText(ans.choices.join('、'));
    if ('texts' in ans && Array.isArray(ans.texts)) {
      return ans.texts.map((t) => this.tex(t, safeMode)).join('；');
    }
    if ('referenceLatex' in ans && ans.referenceLatex) {
      return this.tex(ans.referenceLatex, safeMode);
    }
    return '略';
  }

  /** 将 PDF 字节写入 UPLOAD_ROOT/${ossKey}（与 LocalStorageAdapter.saveObject 口径一致） */
  private async savePdfToStorage(ossKey: string, body: Buffer): Promise<void> {
    const root = resolve(this.cfg.get<string>('UPLOAD_ROOT', './storage'));
    const target = resolve(root, ossKey);
    if (!target.startsWith(root + sep)) {
      throw new Error(`非法 ossKey: ${ossKey}`);
    }
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, body);
  }
}

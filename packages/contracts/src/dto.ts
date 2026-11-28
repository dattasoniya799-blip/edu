/**
 * @jingyun/contracts · 枚举与核心 DTO
 * 与 apps/server/prisma/schema.prisma 一一对应 —— 改这里必须同步改 schema(走契约变更单)
 */

// ---------- 枚举(镜像 Prisma) ----------
export type Role = 'admin' | 'teacher' | 'student';
export type OrgStatus = 'active' | 'suspended';
export type UserStatus = 'active' | 'disabled' | 'pending';
export type ClassType = 'group' | 'one_on_one' | 'one_on_three';
export type CourseStatus = 'draft' | 'ongoing' | 'finished' | 'archived';
export type LessonStatus = 'draft' | 'ready' | 'in_progress' | 'finished';
export type SegmentType = 'warmup' | 'lecture' | 'practice' | 'summary' | 'homework' | 'break_time';
export type ResourceType = 'ppt' | 'pdf' | 'video' | 'interactive' | 'image';
export type QuestionType = 'single' | 'multi' | 'blank' | 'solution';
export type QuestionStatus = 'draft' | 'published' | 'retired';
export type PaperType = 'homework' | 'exam' | 'practice';
export type AssignmentKind = 'homework' | 'in_class' | 'correction' | 'wrong_redo' | 'consolidation' | 'review';
export type AttemptStatus = 'in_progress' | 'submitted' | 'graded';
export type WrongStatus = 'open' | 'cleared';
export type ErrorCause = 'reading' | 'concept' | 'calculation' | 'method';
export type ReviewCardKind = 'wrong_question' | 'kp_flashcard';
export type FlashcardRating = 'again' | 'hard' | 'good' | 'easy';
export type SessionStatus = 'scheduled' | 'live' | 'paused' | 'ended';
export type ParticipantState = 'normal' | 'stuck' | 'hand_up' | 'offline';
export type AiFeature = 'class_companion' | 'qa' | 'pre_grading' | 'diagnosis' | 'courseware' | 'lecture';
export type GraphType = 'curriculum_knowledge' | 'problem_solving_ability' | 'problem_solving_strategy';
export type EdgeRelation = 'parent_child' | 'prerequisite' | 'related';

// ---------- 通用响应包 ----------
/** 所有 REST 接口统一响应:code=0 成功,非 0 为业务错误码 */
export interface ApiResp<T> { code: number; message: string; data: T }
export interface PageResp<T> { items: T[]; total: number }
export interface PageQuery { page?: number; size?: number; keyword?: string }

// ---------- 实体 DTO(API 视图,字段驼峰) ----------
export interface MeDto {
  id: number; orgId: number; role: Role; name: string;
  orgName: string; orgSettings: OrgSettings;
}
export interface OrgSettings {
  ai: { qaGuideOnly: boolean; preGrading: boolean; classCompanion?: boolean; diagnosis?: boolean };
  studentHours: { start: string; end: string };
}
export interface TeacherDto {
  id: number; name: string; teacherNo: string; phone: string;
  stage: string; subject: string; status: UserStatus;
  courseCount: number; questionCount: number; resourceCount: number;
}
export interface StudentDto {
  id: number; name: string; studentNo: string; parentPhone: string;
  grade: string; status: UserStatus;
  courses: { id: number; name: string; classType: ClassType }[];
  weekStudySec: number;
}
export interface CourseDto {
  id: number; name: string; classType: ClassType; subject: string; stage: string;
  teacherId: number; teacherName: string; totalLessons: number; currentLesson: number;
  studentCount: number; status: CourseStatus;
  nextLessonAt: string | null; attendanceRate: number | null; homeworkRate: number | null;
}
export interface LessonDto {
  id: number; courseId: number; seq: number; title: string;
  scheduledStart: string | null; scheduledEnd: string | null;
  status: LessonStatus; prepChecklist: Record<string, boolean>;
  openingConfig: Record<string, unknown> | null;  // 开场白配置(可空,读写),如 {resourceId, text}
  sessionId: number | null;  // [2026-06-14 批准·B6课堂] 当前讲次最新未结束 ClassSession id,供教师监控连 WS;无在开会话则 null
}
export interface LessonSegmentDto {
  id?: number; seq: number; type: SegmentType; durationMin: number;
  config: Record<string, unknown>; resourceId: number | null; paperId: number | null;
  kpNodeId: number | null;        // 关联知识点节点(可空,读写)
  kpNodeName: string | null;      // 知识点名称(只读展示)
  unitSeq: number | null;         // 知识点单元序号(可空,读写);同 unitSeq+kpNodeId 为同一单元,null=单元外环节
}
export interface ResourceDto {
  id: number; type: ResourceType; name: string; ossKey: string; size: number;
  meta: Record<string, unknown>; usedByLessons: { lessonId: number; lessonTitle: string }[];
  kpNodeId: number | null;    // 归档知识点节点(只读;可空)
  kpNodeName: string | null;  // 知识点名称(只读展示)
  createdAt: string;
}
export interface KpSideItemDto {
  no: number | null;
  kind: string;
  title?: string | null;
  body: string;
}
export interface KpNodeMetaDto {
  stars?: number | null;
  freq?: string | null;
  tags?: string[];
  imageSummary?: string | null;
  aiIntuition?: string | null;
  quickCheck?: { q: string; a: string } | null;
  pedagogicalKind?: string | null;
  pedagogicalNote?: string | null;
  sides?: KpSideItemDto[];
  bookPages?: number[];
}
export interface KpGraphDto { id: number; code: string; graphType: GraphType; subject: string; nodeCount: number }
export interface KpNodeDto {
  id: number; graphId: number; code: string; name: string;
  parentCode: string | null; level: number | null; category: string | null;
  grade: string | null; chapter: string | null; section: string | null;
  difficulty: number | null; examWeight: number | null; summary: string | null;
  content: string | null;  // 教材正文(DB 已有 content 列,本次透出)
  meta?: KpNodeMetaDto;    // [2026-11-26 批准·C-1] 《53知识清单》扩展元信息与侧栏
}
export interface KpEdgeDto {
  id: number; graphId: number;
  fromNodeId: number; fromCode: string; fromName: string; fromSubject: string;
  toNodeId: number; toCode: string; toName: string; toSubject: string;
  relation: EdgeRelation; confidence: number | null; rationale: string | null;
  crossSubject: boolean;
}
/** 知识点内容包:每知识点维护一份可复用内容(讲解课件/随堂练卷/小结模板);未维护时 lecture/practice 为 null */
export interface KpContentPackDto {
  kpNodeId: number; kpNodeName: string;
  lectureResourceId: number | null; lectureResourceName: string | null;
  practicePaperId: number | null; practicePaperName: string | null;
  summaryConfig: Record<string, unknown>;
}
export interface QuestionOptionDto { label: string; contentLatex: string; isCorrect?: boolean }
export interface RubricStep { step: number; desc: string; score: number }
/**
 * 题目插图(方案 A,2026-06-13 批准):一张图通过 anchor 标明归属位置。
 * anchor 缺省 = 题干(向后兼容旧数据);option/rubric 用 ref 指明第几项(选项 label / rubric step)。
 * figures 仍是题目级 Json 数组,无需数据库迁移。
 */
export interface QuestionFigure {
  ossKey: string;
  position: number;
  anchor?: { target: 'stem' | 'option' | 'analysis' | 'reference' | 'rubric'; ref?: string };
}
export interface QuestionDto {
  id: number; type: QuestionType; stage: string; subject: string;
  textbookVersion: string | null; chapter: string | null;
  stemLatex: string; figures: QuestionFigure[];
  options: QuestionOptionDto[]; // 学生视图不含 isCorrect
  answer: QuestionAnswer | null; // 学生作答中不下发
  rubric: RubricStep[];
  analysisLatex: string | null;        // 正常解析
  analysisBriefLatex: string | null;   // 简单解析
  analysisDetailLatex: string | null;  // 详细解析
  difficulty: number; status: QuestionStatus;
  tags: { nodeId: number; graphType: GraphType; code: string; name: string }[];
  stats: { correctRate: number | null; usedInPapers: number };
  ownerName: string; createdAt: string;
}
export type QuestionAnswer =
  | { choice: string } | { choices: string[] }
  | { texts: string[] } | { referenceLatex: string };
export interface PaperDto {
  id: number; name: string; type: PaperType; totalScore: number;
  /** draft | published(2026-09-02 起试卷可存草稿,经 POST /papers/{id}/publish 转正) */
  status: string;
  /** [2026-09-02 批准] 卷内题目学科聚合(全一致取该学科,混合取众数;空卷 null),只读 */
  subject: string | null;
  /** [2026-09-02 批准] 卷内题目的教材知识点去重(供试卷库 / 选卷面板筛选与展示),只读 */
  kpNodes: { id: number; name: string }[];
  questions: { seq: number; questionId: number; score: number; type: QuestionType; stemLatex: string }[];
}
export interface AssignmentDto {
  id: number; paperId: number; paperName: string; lessonId: number | null;
  kind: AssignmentKind; target: { courseId?: number; studentIds?: number[] };
  publishAt: string; dueAt: string | null; scoreCounted: boolean;
  questionCount: number; totalScore: number;
  /**
   * [2026-07-06 批准] 学生视角下发本人对该作业的最新一次 attempt(用于历史页/时间线直接打开成绩单);
   * 教师视角不下发此字段(缺失)。学生可见但从未作答时为 null。
   */
  myAttempt?: { attemptId: number; status: AttemptStatus; score: number | null } | null;
}
/** 作业总览项:教师看自己布置过的全部作业(进度概览 + ongoing/finished 状态由 finalize 是否完成判定) */
export interface AssignmentBriefDto {
  id: number; paperName: string;
  lessonId: number | null; lessonTitle: string | null;
  kind: AssignmentKind; publishAt: string; dueAt: string | null;
  submitted: number; totalStudents: number; graded: number;
  status: 'ongoing' | 'finished';
}
export interface AttemptDto {
  id: number; assignmentId: number; status: AttemptStatus; attemptNo: number;
  startedAt: string; submittedAt: string | null;
  score: number | null; objectiveScore: number | null; subjectiveScore: number | null;
  answers: AnswerDto[];
  questions: AttemptQuestionView[]; // [2026-06-13 批准·C1] 作答题面(学生端渲染必需)
}
/**
 * 作答时的题面视图(学生端):含题干/选项(不含 isCorrect)/插图。
 * correctAnswer/analysisLatex 仅在该题已判定或交卷后下发(in_progress 期间为 null,防作弊)。
 */
export interface AttemptQuestionView {
  seq: number; questionId: number; score: number; type: QuestionType;
  stemLatex: string; figures: QuestionFigure[]; options: QuestionOptionDto[];
  correctAnswer: QuestionAnswer | null; analysisLatex: string | null;
  analysisBriefLatex?: string;   // 简单解析(可选,交卷/判定后下发)
  analysisDetailLatex?: string;  // 详细解析(可选,交卷/判定后下发)
}
/**
 * 课件打点小测(lecture 环节翻页时的即时小测):客户端即时反馈,不走判分通道。
 * correct 仅供客户端本地比对给软提示,后端不据此判分。
 * [2026-06-14 批准·B6课堂] 原为 apps/student 本地类型,真实模式下发课件需提升进契约。
 */
export interface MiniQuizView {
  stem: string;
  options: { label: string; contentLatex: string }[];
  correct: string; // 正确选项 label(A/B/C…)
  hint: string;    // 答错时的提示文案
}
/**
 * 课件单页视图(讲解环节分页):标题 + 正文(TexText 混排,Markdown+$LaTeX$)+ 翻到本页的 AI 旁白 + 可选打点小测。
 * [2026-06-14 批准·B6课堂] 原为 apps/student 本地类型,真实模式下发课件需提升进契约。
 */
export interface CoursewarePageView {
  title: string;
  body: string;
  narration: string;
  quiz?: MiniQuizView;
  /**
   * [2026-08-22 批准·AI生成课件] 整页幻灯片图片直链(AI 生成课件的成品页);
   * 有此字段时课堂整页渲染图片,缺省时按 title/body 文字渲染(向后兼容)。
   */
  imageUrl?: string;
  /**
   * [2026-09-02 批准·走查 B-2] 教师挂在讲解环节的非结构化课件(PDF / PPT / 视频 / 图片 / 互动 HTML)
   * 以签名直链下发:url 有效期同 view-url,断线重连的新快照重签。学生端按 type 渲染
   * (image → img;pdf / video → 内嵌;interactive → 沙箱 iframe;ppt → 下载提示)。
   * 此前快照只组装结构化逐页对象,教师上传的课件在课堂里永远「暂不可用」。
   */
  resource?: { type: ResourceType; name: string; url: string };
  /**
   * [2026-10-05 批准·第一批契约申请第 7 项 / M0-4] 本页所属 lecture 环节的 seq。
   * 一次讲次挂多个知识点单元时,学生端按当前环节只显示本环节的页;
   * 缺省 = 旧行为(不区分环节,所有讲解环节都显示)。
   */
  segmentSeq?: number;
}
export interface AnswerDto {
  questionId: number; response: AnswerResponse | null;
  isCorrect: boolean | null; score: number | null; flagged: boolean;
  /** [2026-07-05 批准] 教师复核点评(知识点点评),仅 attempt 已 finalize(graded)且教师写了非空点评时下发,否则不含此字段 */
  teacherComment?: string;
}
export type AnswerResponse =
  | { choice: string } | { choices: string[] }
  | { texts: string[] } | { photoOssKey: string } | { text: string };
export interface GradingItemDto {
  answerId: number; studentId: number; studentName: string;
  questionId: number; stemLatex: string; rubric: RubricStep[];
  photoUrl: string | null; textResponse: string | null;
  aiScore: number | null; aiSteps: { step: number; ok: boolean; comment?: string }[];
  aiErrorTags: string[]; finalScore: number | null; comment: string | null;
  errorCause?: ErrorCause | null;
  /** 学生自标的错因(只读提示,不自动升级为教师定因) */
  studentErrorCause?: ErrorCause | null;
}
/** [2026-06-13 批准·C1] 批改名单项:教师枚举某作业里待复核/已复核的逐题作答 */
export interface GradingAnswerBriefDto {
  answerId: number; studentId: number; studentName: string;
  questionId: number; seq: number; status: 'pending' | 'graded';
  aiScore: number | null; finalScore: number | null;
  errorCause?: ErrorCause | null;
}
export interface WrongBookItemDto {
  id: number; questionId: number; type: QuestionType; stemLatex: string;
  analysisLatex: string | null; wrongCount: number; correctRedoCount: number;
  errorTags: string[]; status: WrongStatus; sourceName: string; createdAt: string;
  subject: string; // [2026-06-13 批准] 错题本按学科分组;源自题目 subject
  analysisBriefLatex?: string;   // 简单解析(可选)
  analysisDetailLatex?: string;  // 详细解析(可选)
  errorCause?: ErrorCause | null;
  errorCauseBy?: 'student' | 'teacher' | null;
  nextReviewAt?: string | null;
}
export interface ReviewCardDto {
  id: number; cardKey: string; cardKind: ReviewCardKind;
  kpNodeId: number; kpCode: string; kpName: string; subject: string;
  questionId: number | null; frontText: string; backText: string;
  state: number; due: string; stability: number; difficulty: number;
  reps: number; lapses: number; scheduledDays: number;
  /** 错题卡片附带题型/选项/题干插图(已过滤解析图),供学生端完整审题再翻面 */
  questionType?: QuestionType | null;
  options?: { label: string; contentLatex: string }[];
  figures?: QuestionFigure[];
}
export interface AiQaRequestDto {
  questionId?: number | null;
  attemptId?: number;
  kpNodeId?: number;
  slideSeq?: number;
  beatSeq?: number;
  message: string;
}
export interface TodayFlashcardsDto {
  dueCount: number;
  cards: ReviewCardDto[];
}
export interface RateFlashcardResultDto {
  card: ReviewCardDto;
  scheduledDays: number;
  nextDue: string;
}
export interface MasteryItemDto { nodeId: number; nodeName: string; graphType: GraphType; mastery: number; sampleCount: number }
/** AI 学情诊断结果:整体诊断文字 + 薄弱知识点列表 */
export interface AiDiagnosisDto {
  summary: string;                                        // 整体诊断文字
  weakPoints?: { kpName: string; reason: string }[];      // 薄弱知识点列表
  generatedAt?: string;
}
export interface AiUsageSummaryDto {
  period: string; totalTokens: number; totalCost: number;
  monthlyLimit: number; usedPercent: number; avgCostPerLesson: number | null;
}
export interface AiUsageBreakdownDto { key: string; label: string; tokens: number; cost: number; percent: number }

/** AI 接口管理(admin)· 运行态 LLM 供应商配置 —— 读(key 脱敏,绝不回明文) */
export interface AiProviderConfigDto {
  baseUrl: string;
  model: string;
  apiKeyMasked: string;            // 形如 "sk-****e86f3";未配置则空串
  concurrency: number;             // 全局并发上限(同时在飞的 LLM 调用数)
  source: 'runtime' | 'env';       // 当前生效来源:Redis 运行态 / env 兜底
}
/** AI 供应商配置 —— 写(apiKey 留空=保留现有,不覆盖) */
export interface AiProviderConfigInput {
  baseUrl: string;
  model: string;
  apiKey?: string;
  concurrency: number;
}
/** 逐功能真假路由(比裸路由表更友好,供管理页开关) */
export type AiFeatureMode = 'real' | 'mock';
export interface AiFeatureRoutesDto {
  qa: AiFeatureMode;
  pre_grading: AiFeatureMode;
  class_companion: AiFeatureMode;
  diagnosis: AiFeatureMode;
  courseware: AiFeatureMode;
  lecture: AiFeatureMode;
}
/** 测试连接结果 */
export interface AiTestResultDto {
  ok: boolean;
  latencyMs: number;
  sample: string | null;           // 成功时模型回的一小段文本
  error: string | null;            // 失败原因
}

// ---------- AI 生成课件(teacher)· 大纲→确认→逐页生图→落 Resource ----------
/**
 * 整套课件的 PPT 风格:内置风格只传 id;id='custom' 时 customText 为教师描述的视觉主题。
 * 风格清单与提示词模板由服务端 ai 配置持有(前端只传 id)。
 */
export interface CoursewareStyleInput {
  id: string;
  customText?: string;
}
/** 逐页大纲的一页(文本 LLM 产出,教师可编辑后再提交生图) */
export interface CoursewareOutlinePageDto {
  title: string;       // 页标题
  body: string;        // 该页要点文字
  imagePrompt: string; // 画面描述(传给 GPT Image 的提示词)
}
/** 生图任务的逐页进度 */
export interface CoursewareJobPageDto {
  seq: number;
  title: string;
  status: 'pending' | 'done' | 'failed';
  imageUrl?: string | null;  // 生成完成的整页幻灯片图片直链(未完成时缺省/为 null)
}
/**
 * 生图任务运行态:jobId 为 Redis 运行态字符串(任务状态不落库),供教师端轮询进度。
 * 全部页成功后成品落 Resource(type=ppt),resourceId 才有值。
 */
export interface CoursewareJobDto {
  jobId: string;
  status: 'queued' | 'running' | 'done' | 'failed';
  total: number;
  done: number;
  pages: CoursewareJobPageDto[];
  resourceId?: number | null;
}

// ---------- 内测区与功能分级(E1,2026-08-27 批准) ----------
/** 功能阶段:off=全员不可见(仅管理端登记);beta=白名单可见可用;ga=按角色全量可见 */
export type FeatureStage = 'off' | 'beta' | 'ga';
/** GET /features/my 下发项(off 不下发,故 stage 仅 beta/ga) */
export interface MyFeatureDto {
  key: string;
  name: string;
  stage: 'beta' | 'ga';
  description: string;
}
export interface AdminFeatureWhitelistItemDto {
  userId: number;
  name: string;
  role: Role;
}
/** GET /admin/features 条目:目录全量 + 当前生效 stage + 白名单 */
export interface AdminFeatureDto {
  key: string;
  name: string;
  description: string;
  audienceRole: Role;
  defaultStage: FeatureStage;
  stage: FeatureStage;
  whitelist: AdminFeatureWhitelistItemDto[];
  knownIssues: string[];
  acceptance: string[];
}

// ---------- 同源双模课堂与讲题讲解(Stage 3 C-3,2026-11-26 批准) ----------
/** 八大 K12 动态 HTML PPT 版式母版(T1–T8) */
export type SlideTemplateCode =
  | 'hook_prereq'
  | 'formula_anatomy'
  | 'split_live_lab'
  | 'derivation_chain'
  | 'misconception_duel'
  | 'problem_3color'
  | 'active_checkpoint'
  | 'four_quadrant_summary';

/** 学生/教师右上角自选幻灯片视觉皮肤 */
export type SlideSkin = 'academic' | 'chalk' | 'paper';
/** 当前节拍焦点引导方式(严禁压暗已展示块,保持 100% 清晰可读) */
export type SlideGuideStyle = 'circle' | 'laser' | 'accent_bar';
/** 播放器双模视图:动态 PPT / AI 演算白板 / 左右同屏对照 */
export type DualViewMode = 'ppt' | 'board' | 'split';
/** 实时课堂视图策略:跟随教师画面 / 学生自由切换 */
export type ClassroomViewPolicy = 'follow_teacher' | 'student_free';
export type DualContentStatus = 'draft' | 'published';

export interface SlideBlockDto {
  id: string;
  /** 第几个子节拍起浮现(0 起);已浮现内容保持 100% 清晰不压暗 */
  revealAtBeat: number;
  label?: string;
  bodyLatex: string;
  noteLatex?: string;
  tone?: 'primary' | 'green' | 'orange' | 'red' | 'violet';
  /** T6 审题三色高亮标记(可选) */
  marks?: { text: string; kind: 'key' | 'data' | 'hidden' }[];
}

export interface SlideAnimEmbedDto {
  /** 教学动画库模板 ID(如 phys-buoyancy-archimedes / math-plot-functions) */
  templateId: string;
  title: string;
  params?: Record<string, unknown>;
  /** 各子节拍驱动实验跳到的阶段/数值 */
  stepByBeat?: (string | number)[];
}

export interface SlideCheckpointDto {
  stemLatex: string;
  options: { label: string; contentLatex: string }[];
  correctLabel: string;
  explanationLatex: string;
}

export interface BoardBeatCardDto {
  id: string;
  kind: 'heading' | 'formula' | 'points' | 'mistake' | 'summary';
  label: string;
  bodyLatex: string;
  /** 当前拍用红圈圈出的关键子串(可选,其余卡片保持清晰不压暗) */
  circleSnippet?: string | null;
}

export interface UnifiedLessonBeatDto {
  seq: number;
  narration: string;
  speechText?: string;
  focusBlockId?: string | null;
  guideStyle?: SlideGuideStyle;
  boardCard: BoardBeatCardDto;
}

export interface UnifiedLessonSlideDto {
  seq: number;
  template: SlideTemplateCode;
  title: string;
  subtitle?: string | null;
  boardColumnTitle: string;
  prereqChips?: { nodeId?: number; code: string; name: string; crossSubject?: boolean }[];
  formulaHeroLatex?: string | null;
  blocks: SlideBlockDto[];
  anim?: SlideAnimEmbedDto | null;
  checkpoint?: SlideCheckpointDto | null;
  beats: UnifiedLessonBeatDto[];
}

export type DualLessonSource = 'llm' | 'template';

export interface UnifiedLessonScriptDto {
  version: 1;
  kind: 'kp_lesson' | 'question_explainer';
  source?: DualLessonSource;
  title: string;
  subject: string;
  kpCode?: string | null;
  kpName?: string | null;
  questionId?: number | null;
  defaultSkin: SlideSkin;
  slides: UnifiedLessonSlideDto[];
}

export interface KpLessonDto {
  id: number;
  kpNodeId: number;
  version: number;
  status: DualContentStatus;
  title: string;
  defaultSkin: SlideSkin;
  script: UnifiedLessonScriptDto;
  publishedAt: string | null;
  updatedAt: string;
}

export interface QuestionExplainerDto {
  id: number;
  questionId: number;
  version: number;
  status: DualContentStatus;
  script: UnifiedLessonScriptDto;
  publishedAt: string | null;
  updatedAt: string;
}

export interface StudentKpCatalogItemDto {
  nodeId: number;
  code: string;
  name: string;
  subject: string;
  grade: string | null;
  chapter: string | null;
  section: string | null;
  category: string | null;
  stars: number | null;
  hasPublishedLesson: boolean;
  mastery: number | null;
}

export interface StudentKpChapterSummaryDto {
  grade: string | null;
  chapter: string;
  count: number;
}

export interface CheckKpExampleResultDto {
  questionId: number;
  judged: boolean;
  isCorrect: boolean | null;
  correctAnswer: QuestionAnswer | null;
  analysisLatex: string | null;
  analysisBriefLatex?: string;
  analysisDetailLatex?: string;
  analysisFigures?: QuestionFigure[];
}

export interface StudentKpHubDto {
  node: KpNodeDto;
  lesson: KpLessonDto | null;
  prereqs: {
    nodeId: number;
    code: string;
    name: string;
    subject: string;
    crossSubject: boolean;
    mastery: number | null;
  }[];
  nextNodes: {
    nodeId: number;
    code: string;
    name: string;
    subject: string;
  }[];
  examples: AttemptQuestionView[];
  mastery: number | null;
}

// ---------- 图谱二分自适应诊断(C-4)与出版级纸质讲义 PDF(C-5)(Stage 4,2026-11-26 批准) ----------
export type DiagnosisStatus = 'in_progress' | 'completed';
export type MasteryBand = 'mastered' | 'partial' | 'weak' | 'gap' | 'untested';

export interface DiagnosisScopeDto {
  subject: string;
  grade?: string | null;
  chapter?: string | null;
  maxQuestions: number;
  candidateNodeCount: number;
}

export interface DiagnosisStepRecordDto {
  step: number;
  questionId: number;
  kpNodeId: number;
  kpCode: string;
  kpName: string;
  isCorrect: boolean;
  skipped?: boolean;
  timeSpentSec: number | null;
}

export interface DiagnosisNodeStateDto {
  nodeId: number;
  code: string;
  name: string;
  chapter: string | null;
  prob: number; // 0..100 整数后验掌握概率
  band: MasteryBand;
  testedDirect: boolean;
}

export interface DiagnosisRootGapDto {
  rootNodeId: number;
  rootCode: string;
  rootName: string;
  prob: number;
  affectedNodes: { nodeId: number; code: string; name: string }[];
  reason: string;
}

export interface DiagnosisPathItemDto {
  seq: number;
  nodeId: number;
  code: string;
  name: string;
  prob: number;
  hasDualLesson: boolean;
}

export interface DiagnosisSessionSummaryDto {
  id: number;
  studentId: number;
  subject: string;
  status: DiagnosisStatus;
  answeredCount: number;
  correctCount: number;
  maxQuestions: number;
  rootGapCount: number;
  startedAt: string;
  completedAt: string | null;
}

export interface DiagnosisQuestionView extends AttemptQuestionView {
  kpNodeId: number;
  kpCode: string;
  kpName: string;
}

export interface DiagnosisNextStateDto {
  sessionId: number;
  status: DiagnosisStatus;
  subject: string;
  answeredCount: number;
  maxQuestions: number;
  estimatedMasteryAvg: number;
  currentQuestion: DiagnosisQuestionView | null;
  lastFeedback?: {
    questionId: number;
    isCorrect: boolean;
    skipped?: boolean;
    /** 诊断进行中恒为 null 防作弊;答案留到完卷报告复盘 */
    correctAnswer?: QuestionAnswer | null;
    analysisLatex?: string | null;
  } | null;
}

export interface DiagnosisReportDto {
  sessionId: number;
  studentId: number;
  studentName: string;
  subject: string;
  status: DiagnosisStatus;
  scope: DiagnosisScopeDto;
  answeredCount: number;
  correctCount: number;
  totalDurationSec: number;
  overallScore: number;
  startedAt: string;
  completedAt: string | null;
  nodes: DiagnosisNodeStateDto[];
  rootGaps: DiagnosisRootGapDto[];
  recommendedPath: DiagnosisPathItemDto[];
  history: DiagnosisStepRecordDto[];
}

export type HandoutKind =
  | 'lesson_student_blank'
  | 'lesson_teacher_key'
  | 'diagnosis_report'
  | 'student_wrong_booklet';

export type HandoutPaperSize = 'A4' | 'B5';

export interface GenerateHandoutReq {
  kind: HandoutKind;
  kpNodeIds?: number[];
  paperId?: number;
  diagnosisSessionId?: number;
  studentId?: number;
  subject?: string;
  paperSize?: HandoutPaperSize;
}

export interface HandoutPdfResultDto {
  downloadUrl: string;
  ossKey: string;
  filename: string;
  pageCount: number;
  kind: HandoutKind;
  paperSize: HandoutPaperSize;
  qrAnchorCode: string;
  degraded: boolean;
  degradedQuestionIds?: number[];
}

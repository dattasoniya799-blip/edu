import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { KpEdgeDto, KpGraphDto, KpNodeDto, KpNodeMetaDto } from '@jingyun/contracts';
import { PrismaService } from '../prisma/prisma.service';
import { KpEdgesQueryDto, KpNodesQueryDto } from './kp.dto';

/** 知识图谱只读查询(任务卡 A3 + Stage 2 C-1)。所有访问走租户注入 client,他 org 图谱天然不可见。 */
@Injectable()
export class KpService {
  constructor(private readonly prisma: PrismaService) {}

  /** GET /kp/graphs:本机构图谱列表 + 节点数 */
  async graphs(): Promise<KpGraphDto[]> {
    const rows = await this.prisma.client.kpGraph.findMany({
      orderBy: { id: 'asc' },
      include: { _count: { select: { nodes: true } } },
    });
    return rows.map((g) => ({
      id: Number(g.id),
      code: g.code,
      graphType: g.graphType,
      subject: g.subject,
      nodeCount: g._count.nodes,
    }));
  }

  /**
   * GET /kp/nodes:graphId 必填;grade 精确匹配,chapter/keyword 包含匹配。
   * graphId 指向他 org 或不存在 → 404(宪法 §7 跨租户)。
   */
  async nodes(q: KpNodesQueryDto): Promise<KpNodeDto[]> {
    const graph = await this.prisma.client.kpGraph.findFirst({ where: { id: BigInt(q.graphId) } });
    if (!graph) throw new NotFoundException('图谱不存在');

    const rows = await this.prisma.client.kpNode.findMany({
      where: {
        graphId: graph.id,
        ...(q.grade ? { grade: q.grade } : {}),
        ...(q.chapter ? { chapter: { contains: q.chapter } } : {}),
        ...(q.keyword ? { name: { contains: q.keyword } } : {}),
      },
      orderBy: { id: 'asc' },
    });
    return rows.map((n) => {
      const dto: KpNodeDto = {
        id: Number(n.id),
        graphId: Number(n.graphId),
        code: n.code,
        name: n.name,
        parentCode: n.parentCode,
        level: n.level,
        category: n.category,
        grade: n.grade,
        chapter: n.chapter,
        section: n.section,
        difficulty: n.difficulty,
        examWeight: n.examWeight === null ? null : Number(n.examWeight),
        summary: n.summary,
        content: n.content, // C3-back #A:DB 既有 content 列透出(教材正文)
      };
      if (
        n.meta !== null &&
        typeof n.meta === 'object' &&
        !Array.isArray(n.meta) &&
        Object.keys(n.meta as Record<string, unknown>).length > 0
      ) {
        dto.meta = n.meta as KpNodeMetaDto;
      }
      return dto;
    });
  }

  /**
   * GET /kp/edges:查询图谱关系边(先修/用到/树形/跨学科先修)。
   * - graphId 指向他 org 或不存在 → 404(宪法 §7 跨租户)。
   * - includeCrossSubject 默认 true:包含两端任一节点属于本图谱的跨学科边;
   *   为 false 时仅返回两端节点都在本 graphId 内的边。
   */
  async edges(q: KpEdgesQueryDto): Promise<KpEdgeDto[]> {
    const graph = await this.prisma.client.kpGraph.findFirst({ where: { id: BigInt(q.graphId) } });
    if (!graph) throw new NotFoundException('图谱不存在');

    const includeCross = q.includeCrossSubject ?? true;
    const where: Prisma.KpEdgeWhereInput = {
      ...(q.relation ? { relation: q.relation } : {}),
      ...(includeCross
        ? {
            OR: [
              { graphId: graph.id },
              { fromNode: { graphId: graph.id } },
              { toNode: { graphId: graph.id } },
            ],
          }
        : {
            graphId: graph.id,
            fromNode: { graphId: graph.id },
            toNode: { graphId: graph.id },
          }),
    };

    const rows = await this.prisma.client.kpEdge.findMany({
      where,
      include: {
        fromNode: {
          select: { id: true, graphId: true, code: true, name: true, graph: { select: { subject: true } } },
        },
        toNode: {
          select: { id: true, graphId: true, code: true, name: true, graph: { select: { subject: true } } },
        },
      },
      orderBy: { id: 'asc' },
    });

    return rows.map((e) => ({
      id: Number(e.id),
      graphId: Number(e.graphId),
      fromNodeId: Number(e.fromNodeId),
      fromCode: e.fromNode.code,
      fromName: e.fromNode.name,
      fromSubject: e.fromNode.graph.subject,
      toNodeId: Number(e.toNodeId),
      toCode: e.toNode.code,
      toName: e.toNode.name,
      toSubject: e.toNode.graph.subject,
      relation: e.relation,
      confidence: e.confidence === null ? null : Number(e.confidence),
      rationale: e.rationale,
      crossSubject: e.fromNode.graph.subject !== e.toNode.graph.subject,
    }));
  }
}

/**
 * 双轨知识图谱(2026-09-19,db:import-kp:v2):
 * - /kp/graphs 含教材轨 v2 三张 + 中考轨 zk53 三张,节点数与源 JSON 一致
 * - 中考轨三级节点 category 四类计数与源 JSON 一致;content 为字符串(53 凝练正文)
 * - 教材轨节点 content 为字符串(对象已由导入器渲染成 markdown)
 * - 跨租户:他 org 的教师查 org1 的 graphId → 404(宪法 §7)
 */
import { INestApplication } from '@nestjs/common';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import request from 'supertest';
import { A3_PASSWORD, A3Fixture, createA3Org, dropA3Org } from './fixtures/a3.fixtures';
import { createApp, raw } from './fixtures/setup';

const SEED_TEACHER = { phone: '13800000002', password: 'Teacher@123' };
const KG = resolve(__dirname, '../../../data/knowledge-graphs');
const V2 = ['math_junior_pep_v2', 'physics_junior_pep_v2', 'chemistry_junior_kyb_v2'];
const ZK = ['math_junior_zk53_v1', 'physics_junior_zk53_v1', 'chemistry_junior_zk53_v1'];
const src = (dir: string, code: string) =>
  JSON.parse(readFileSync(resolve(KG, dir, `${code}.json`), 'utf8')) as { nodes: { level: number; category?: string }[] };

describe('双轨知识图谱(v2 + zk53)', () => {
  let app: INestApplication;
  let http: any;
  let teacherAt: string;
  let fx: A3Fixture;
  let fxTeacherAt: string;
  let graphs: Record<string, { id: number; nodeCount: number }>;

  const login = async (phone: string, password: string) =>
    (await request(http).post('/api/v1/auth/login').send({ phone, password }).expect(200)).body.data.accessToken as string;

  beforeAll(async () => {
    app = await createApp();
    http = app.getHttpServer();
    teacherAt = await login(SEED_TEACHER.phone, SEED_TEACHER.password);
    fx = await createA3Org();
    fxTeacherAt = await login(fx.teacherAPhone, A3_PASSWORD);
    const res = await request(http).get('/api/v1/kp/graphs').set('Authorization', `Bearer ${teacherAt}`).expect(200);
    graphs = Object.fromEntries(res.body.data.map((g: any) => [g.code, g]));
  });

  afterAll(async () => {
    await dropA3Org(fx.orgId);
    await raw.$disconnect();
    await app.close();
  });

  it('六张新图谱都在且节点数与源文件一致', () => {
    for (const c of V2) expect(graphs[c]?.nodeCount).toBe(src('v2', c).nodes.length);
    for (const c of ZK) expect(graphs[c]?.nodeCount).toBe(src('zk53', c).nodes.length);
  });

  it('中考轨:三级 category 四类计数一致,content 为字符串', async () => {
    const code = 'physics_junior_zk53_v1';
    const nodes = (
      await request(http).get('/api/v1/kp/nodes').query({ graphId: graphs[code].id }).set('Authorization', `Bearer ${teacherAt}`).expect(200)
    ).body.data as any[];
    const count = (xs: any[]) =>
      xs.filter((n) => n.level === 3).reduce((m: Record<string, number>, n) => ((m[n.category] = (m[n.category] ?? 0) + 1), m), {});
    expect(count(nodes)).toEqual(count(src('zk53', code).nodes));
    const kp = nodes.find((n) => n.level === 3 && n.category === '知识点');
    expect(typeof kp.content).toBe('string');
    expect(kp.content.length).toBeGreaterThan(10);
  });

  it('教材轨:对象 content 已渲染为 markdown 字符串', async () => {
    const nodes = (
      await request(http)
        .get('/api/v1/kp/nodes')
        .query({ graphId: graphs['physics_junior_pep_v2'].id, keyword: '长度' })
        .set('Authorization', `Bearer ${teacherAt}`)
        .expect(200)
    ).body.data as any[];
    const n = nodes.find((x) => x.level === 3);
    expect(typeof n.content).toBe('string');
    expect(n.content).toContain('**会做什么**');
  });

  it('跨租户:他 org 教师查 org1 的中考轨 graphId → 404', async () => {
    await request(http)
      .get('/api/v1/kp/nodes')
      .query({ graphId: graphs['math_junior_zk53_v1'].id })
      .set('Authorization', `Bearer ${fxTeacherAt}`)
      .expect(404);
  });
});

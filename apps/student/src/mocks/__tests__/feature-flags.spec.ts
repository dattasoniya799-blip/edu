/**
 * 内测区与功能分级(E1)· 学生侧 mock 数据层:
 * photo_pregrade 默认 off → /features/my 对学生下发空表;切 beta 后按白名单下发。
 * 另断言讲次时间线报文已不含 mock 自造的 resources 字段(「回看课件」入口连同该字段一并删除)。
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { setupServer } from 'msw/node';
import { createClient } from '@jingyun/contracts';
import { handlers } from '../handlers';
import * as D from '../data';
import * as F from '../features';

const server = setupServer(...handlers);
let token: string | null = null;
const api = createClient({
  baseUrl: 'http://localhost/api/v1',
  getToken: () => token,
  fetchImpl: (...args: Parameters<typeof fetch>) => globalThis.fetch(...args),
});

beforeAll(async () => {
  server.listen({ onUnhandledRequest: 'error' });
  const r = await api.post('/auth/student/login', { body: { studentNo: 'S-0001', password: 'Student@123' } });
  token = r.data.accessToken;
});
afterAll(() => server.close());
beforeEach(() => F.resetFeatures());

const myFeatures = async () => (await api.get('/features/my')).data.features;

describe('拍照预批门禁(photo_pregrade)', () => {
  it('默认 off → 学生拿不到 photo_pregrade(仅下发默认 ga 的闪卡与自适应诊断)', async () => {
    const list = await myFeatures();
    expect(list.some((f) => f.key === 'photo_pregrade')).toBe(false);
    expect(list.map((f) => f.key)).toEqual(['flashcard_fsrs', 'graph_diagnosis']);
  });

  it('切 beta 但不在白名单 → photo_pregrade 仍不下发', async () => {
    F.featureStages.photo_pregrade = 'beta';
    expect((await myFeatures()).some((f) => f.key === 'photo_pregrade')).toBe(false);
  });

  it('切 beta 且在白名单 → 下发 photo_pregrade,stage=beta', async () => {
    F.featureStages.photo_pregrade = 'beta';
    F.featureWhitelist.photo_pregrade = [D.ME_STUDENT.id];
    const list = await myFeatures();
    const pre = list.find((f) => f.key === 'photo_pregrade')!;
    expect(pre).toMatchObject({ key: 'photo_pregrade', name: '拍照预批', stage: 'beta' });
  });

  it('教师向的 ai_courseware / dual_classroom / handout_typst 不会漏给学生', async () => {
    F.featureStages.ai_courseware = 'ga';
    const keys = (await myFeatures()).map((f) => f.key);
    expect(keys).not.toContain('ai_courseware');
    expect(keys).not.toContain('dual_classroom');
    expect(keys).not.toContain('handout_typst');
  });
});

describe('讲次时间线报文', () => {
  it('不再带 mock 自造的 resources 字段(契约本无此字段)', async () => {
    const timeline = (await api.get('/student/courses/{id}/lessons', { params: { id: 1 } })).data as unknown[];
    expect(timeline.length).toBeGreaterThan(0);
    for (const item of timeline) {
      expect(Object.keys(item as object)).toEqual(['lesson', 'myHomework', 'sessionId']);
    }
  });
});

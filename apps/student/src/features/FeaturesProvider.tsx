/**
 * 内测功能目录(E1)· 进 app 后拉一次 GET /features/my,内存缓存到退出登录为止。
 *
 * 学生端目前只有「拍照预批」一个门禁项(默认 off = 对所有人隐藏预批展示)。
 * 拉取失败按「无内测条目」处理:入口少了不影响作答,真正的边界在服务端。
 * 注意:被门禁的只是「AI 预批」这层展示,拍照上传作为作答附件的能力始终可用。
 */
import type { ReactNode } from 'react';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { MyFeatureDto } from '@jingyun/contracts';
import { api } from '../api';
import { useAuth } from '../auth/AuthProvider';

export const FEATURE_PHOTO_PREGRADE = 'photo_pregrade';
export const FEATURE_FLASHCARD_FSRS = 'flashcard_fsrs';
export const FEATURE_GRAPH_DIAGNOSIS = 'graph_diagnosis';

let cache: MyFeatureDto[] | null = null;
let cachedUserId: number | null = null;

export function resetFeaturesCache(): void {
  cache = null;
  cachedUserId = null;
}

interface FeaturesCtx {
  /** null = 目录还没到 */
  features: MyFeatureDto[] | null;
  has: (key: string) => boolean;
}

const Ctx = createContext<FeaturesCtx | null>(null);

const DEFAULT_UNMOUNTED_KEYS = new Set<string>([FEATURE_FLASHCARD_FSRS, FEATURE_GRAPH_DIAGNOSIS]);
const FALLBACK_CTX: FeaturesCtx = {
  features: null,
  has: (key: string) => DEFAULT_UNMOUNTED_KEYS.has(key),
};

export function FeaturesProvider({ children }: { children: ReactNode }) {
  const { me } = useAuth();
  const [features, setFeatures] = useState<MyFeatureDto[] | null>(() =>
    me && cachedUserId === me.id ? cache : null,
  );

  useEffect(() => {
    if (!me) {
      cache = null;
      cachedUserId = null;
      setFeatures(null);
      return;
    }
    if (cachedUserId !== me.id) {
      cache = null;
      cachedUserId = null;
      setFeatures(null);
    } else if (cache) {
      setFeatures(cache);
      return;
    }
    const uid = me.id;
    let alive = true;
    api.get('/features/my')
      .then((r) => {
        if (!alive) return;
        cache = r.data.features;
        cachedUserId = uid;
        setFeatures(cache);
      })
      .catch(() => {
        if (!alive) return;
        cache = [];
        cachedUserId = uid;
        setFeatures([]);
      });
    return () => { alive = false; };
  }, [me?.id]);

  const value = useMemo<FeaturesCtx>(() => ({
    features,
    has: (key: string) => (features ?? []).some((f) => f.key === key),
  }), [features]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useFeatures(): FeaturesCtx {
  return useContext(Ctx) ?? FALLBACK_CTX;
}

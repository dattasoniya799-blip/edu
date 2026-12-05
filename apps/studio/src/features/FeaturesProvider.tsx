/**
 * 智学工坊功能目录上下文：拉取 GET /features/my，供诊断、闪卡等能力优雅降级提示。
 */
import type { ReactNode } from 'react';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { MyFeatureDto } from '@jingyun/contracts';
import { api } from '../api';
import { useAuth } from '../auth/AuthProvider';

export const FEATURE_FLASHCARD_FSRS = 'flashcard_fsrs';
export const FEATURE_GRAPH_DIAGNOSIS = 'graph_diagnosis';

interface FeaturesCtx {
  features: MyFeatureDto[] | null;
  has: (key: string) => boolean;
}

const Ctx = createContext<FeaturesCtx | null>(null);

const FALLBACK_CTX: FeaturesCtx = {
  features: null,
  has: () => true,
};

export function FeaturesProvider({ children }: { children: ReactNode }) {
  const { me } = useAuth();
  const [features, setFeatures] = useState<MyFeatureDto[] | null>(null);

  useEffect(() => {
    if (!me) {
      setFeatures(null);
      return;
    }
    let alive = true;
    api.get('/features/my')
      .then((r) => {
        if (alive) setFeatures(r.data.features);
      })
      .catch(() => {
        if (alive) setFeatures([]);
      });
    return () => { alive = false; };
  }, [me?.id]);

  const value = useMemo<FeaturesCtx>(() => ({
    features,
    has: (key: string) => features == null || features.some((f) => f.key === key),
  }), [features]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useFeatures(): FeaturesCtx {
  return useContext(Ctx) ?? FALLBACK_CTX;
}

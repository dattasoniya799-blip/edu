/** 平台设置(原型 a-settings,按裁剪表:只留「引导模式开关」可改,其余固定默认值;学生端使用时段 2026-09-29 已取消) */
import type { ReactNode } from 'react';
import { useCallback, useEffect, useState } from 'react';
import type { OrgSettings } from '@jingyun/contracts';
import { Button, Card, EmptyState, Skeleton, Switch, Tag, useToast } from '@jingyun/ui';
import { api } from '../api';
import { PageHead } from './Shell';

export function Settings() {
  const [settings, setSettings] = useState<OrgSettings | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const r = await api.get('/admin/settings');
      setSettings(r.data.orgSettings);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const toggleGuideOnly = async (next: boolean) => {
    if (!settings) return;
    setSaving(true);
    const prev = settings;
    setSettings({ ...settings, ai: { ...settings.ai, qaGuideOnly: next } }); // 乐观更新
    try {
      await api.put('/admin/settings', { body: { qaGuideOnly: next } });
      toast(next ? '已开启「仅引导不报答案」模式,对全机构生效' : '已关闭引导模式,AI 可直接讲解答案');
    } catch {
      setSettings(prev);
      toast('保存失败,请重试');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHead title="平台设置" sub="AI 能力开关与安全策略 · 变更对全机构生效" />
      {failed ? (
        <Card><EmptyState text="设置加载失败" hint="请检查后端或 mock 是否就绪" action={<Button onClick={() => void load()}>重试</Button>} /></Card>
      ) : !settings ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <Skeleton className="h-[260px] w-full !rounded-lg" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <Card title={<span className="flex items-center gap-2">AI 能力 <Tag tone="violet">AI</Tag></span>}>
            {/* [2026-08-31 假功能下线] 伴学旁白/预批/诊断三项的原开关已移除:
                伴学旁白服务端已不下发(开关无消费);预批被 photo_pregrade=off 硬门禁挡住(开关无效);
                诊断当前为模板文案实现,开启即恢复假功能。统一改为「已下线」登记态,
                重启条件见 jingyun/docs/需求文档/2026-08-31-下线功能需求留档.md。 */}
            <div className="flex flex-col gap-4">
              <SettingRow title="课堂 AI 伴学旁白" desc="已下线:曾为模板拼句,待真实 LLM 伴学落地后重启">
                <Tag tone="orange">已下线</Tag>
              </SettingRow>
              <SettingRow title="AI 答疑助教" desc="做题时可向 AI 提问;开启后「仅引导不报答案」">
                <span className="flex items-center gap-2.5">
                  {settings.ai.qaGuideOnly ? <Tag tone="orange">仅引导模式</Tag> : <Tag tone="green">已开启</Tag>}
                  <Switch checked={settings.ai.qaGuideOnly} disabled={saving} label="仅引导不报答案" onChange={(v) => void toggleGuideOnly(v)} />
                </span>
              </SettingRow>
              <SettingRow title="公式题 AI 预批" desc="已下线:等真实 OCR 接入(拍照预批同此),由实验室功能分级重启">
                <Tag tone="orange">已下线</Tag>
              </SettingRow>
              <SettingRow title="AI 学情诊断" desc="已下线:曾为模板文案,接真实 LLM 诊断并验收后重启" last>
                <Tag tone="orange">已下线</Tag>
              </SettingRow>
            </div>
          </Card>
          {/* [2026-09-29] 「账号与安全 · 学生端使用时段」已移除:学习时段整体取消,学生任何时间可登录。 */}
        </div>
      )}
    </div>
  );
}

function SettingRow({ title, desc, last, children }: { title: string; desc: string; last?: boolean; children: ReactNode }) {
  return (
    <div className={`flex items-center gap-3 ${last ? '' : 'border-b border-line pb-4'}`}>
      <div className="flex-1 text-sm">
        <b className="text-ink">{title}</b>
        <div className="mt-0.5 text-xs text-ink-3">{desc}</div>
      </div>
      {children}
    </div>
  );
}

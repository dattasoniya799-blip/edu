import type { ReactNode } from 'react';

/** 兼容常量保留(供历史尺寸测算参考);容器已升级为电脑浏览器与平板双端原生自适应布局 */
export const STAGE_W = 1180;
export const STAGE_H = 820;

export function Stage({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen w-full flex-col bg-bg font-sans text-ink">
      {children}
    </div>
  );
}

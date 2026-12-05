import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ErrorBoundary, purgeStaleMockWorker, ToastProvider } from '@jingyun/ui';
import { App } from './App';
import './index.css';

async function prepare(): Promise<void> {
  const mockOn = import.meta.env.VITE_USE_MOCK === 'true';
  if (import.meta.env.PROD && mockOn) {
    console.error('[安全] 生产构建检测到 VITE_USE_MOCK=true,已拒绝启动 MSW mock。请移除该变量后重新构建。');
    throw new Error('生产构建不得开启 VITE_USE_MOCK mock');
  }
  if (mockOn) {
    const { worker } = await import('./mocks/browser');
    await worker.start({
      onUnhandledRequest: 'bypass',
      serviceWorker: {
        url: `${import.meta.env.BASE_URL}mockServiceWorker.js`,
      },
    });
    return;
  }
  await purgeStaleMockWorker();
}

prepare().then(() => {
  const routerBase = import.meta.env.BASE_URL.replace(/\/$/, '') || '/';
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <ErrorBoundary>
        <BrowserRouter basename={routerBase}>
          <ToastProvider>
            <App />
          </ToastProvider>
        </BrowserRouter>
      </ErrorBoundary>
    </React.StrictMode>,
  );
});

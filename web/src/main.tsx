import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import {
  createHttpRetrievalAdapter,
  createIndexedDbStorageAdapter,
  createReaderEngine,
} from '@/features/reader';
import { App } from './app/App';
import './index.css';

let engineRef: ReturnType<typeof createReaderEngine> | null = null;

const retrieval = createHttpRetrievalAdapter(() => {
  if (!engineRef) return null;
  return engineRef.getSnapshot().settings.proxyBaseUrl;
});

const storage = createIndexedDbStorageAdapter();

const engine = createReaderEngine({
  retrieval,
  storage,
});
engineRef = engine;

// Register the generated service worker in production builds without pulling in workbox-window.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {
      // Ignore registration failures in unsupported environments.
    });
  });
}

const rootElement = document.getElementById('root');
if (rootElement) {
  createRoot(rootElement).render(
    <StrictMode>
      <App engine={engine} />
    </StrictMode>,
  );
}

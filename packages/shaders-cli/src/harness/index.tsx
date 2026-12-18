import type React from 'react';

import { setReducedMotionPolicy } from '@camp-dev/shaders';
import { createRoot } from 'react-dom/client';

import { installFrameReadyWatcher } from './frameReady.js';

declare const __SHADERS_USER_MODULE_PATH: string;
declare const __SHADERS_EXPORT_NAME: string;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isReactComponent(value: unknown): value is React.ComponentType<unknown> {
  return typeof value === 'function';
}

const rawModule: unknown = await import(/* @vite-ignore */ __SHADERS_USER_MODULE_PATH);
const userModule: Record<string, unknown> = isRecord(rawModule) ? rawModule : {};

const rawExport: unknown = userModule[__SHADERS_EXPORT_NAME];

if (!isReactComponent(rawExport)) {
  const message = document.createElement('pre');
  const available = Object.keys(userModule).join(', ');

  message.style.color = '#fff';
  message.style.padding = '1rem';
  message.textContent = `shaders poster: export "${__SHADERS_EXPORT_NAME}" is not a React component (got ${typeof rawExport}). Available exports: ${available}`;
  document.body.replaceChildren(message);
  throw new Error(`export "${__SHADERS_EXPORT_NAME}" is not a component`);
}

const Component = rawExport;

const rootEl = document.getElementById('root');

if (!rootEl) throw new Error('shaders poster: #root missing from harness HTML');

const root = createRoot(rootEl);

setReducedMotionPolicy('paused');

root.render(<Component />);

installFrameReadyWatcher();

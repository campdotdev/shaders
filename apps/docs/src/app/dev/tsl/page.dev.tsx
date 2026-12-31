import { readFileSync } from 'node:fs';

import { Client } from './client';

export default function TslPage() {
  const source = readFileSync('src/app/dev/tsl/material.ts', 'utf8').replace(
    "'./candidate'",
    "'@camp-dev/shaders'",
  );

  return <Client source={source} />;
}

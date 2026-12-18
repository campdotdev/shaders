# Shaders

React shader components powered by WebGPU and Three.js TSL.

## What is Shaders?

Shaders is a React component library for shader-driven backgrounds and interactive surfaces. It ships drop-in components like `<LinearGradient>`, `<Aurora>`, and `<DotField>` for developers who don't want to write shaders, alongside the TSL primitives they are built from for those who do.

```bash
pnpm add @camp-dev/shaders three
```

```tsx
import { LinearGradient, ShaderScene } from '@camp-dev/shaders'

export function Hero() {
  return (
    <ShaderScene style={{ height: '60vh' }}>
      <LinearGradient />
    </ShaderScene>
  )
}
```

## Repository structure

| Directory | Contents |
| --- | --- |
| `apps/docs` | `@shaders/docs`, the Next.js docs site |
| `apps/docs-tests` | `@shaders/docs-tests`, the Playwright visual and accessibility suites |
| `packages/shaders` | `@camp-dev/shaders`, the React components, TSL primitives, and renderer |
| `packages/shaders-cli` | `@camp-dev/shaders-cli`, the `poster` command |
| `tooling/tsconfig` | Shared TypeScript configs |

## Development

Requires Node 22 and pnpm 10. `.node-version` pins the exact Node release, and every `pnpm` script runs under it.

```bash
pnpm install
pnpm build
pnpm typecheck
pnpm lint
pnpm test

pnpm dev:docs
```

`pnpm dev:docs` serves the docs at http://localhost:3000. To use another port, set `PORT`, as in `PORT=3001 pnpm dev:docs`.

## Releasing

Releases go through [Changesets](https://github.com/changesets/changesets). Add a changeset with `pnpm changeset` in the PR that makes the change. Merging to `main` opens or updates a "chore: version packages" PR, and merging that PR publishes both packages to npm and tags the release.

## License

MIT — see [`LICENSE`](./LICENSE).

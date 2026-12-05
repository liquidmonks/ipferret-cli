# Contributing to `ipferret-cli`

1. **Zero runtime dependencies**: `ipferret-cli` uses Node.js 18+ built-in modules (`fetch`, `BigInt`, `node:test`) exclusively — do not add npm runtime dependencies.
2. **Verify before opening a PR**:
   ```bash
   npm test
   npm run build
   ```
3. **AI-assisted contributions**: Welcome when personally verified, minimal in scope, and accompanied by `node:test` coverage.

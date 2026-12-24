---
"@marko/webpack": patch
---

Lazily loaded templates share a webpack runtime with their page, whatever `optimization.runtimeChunk` is.

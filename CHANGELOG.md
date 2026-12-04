# @runnerty/trigger-server changelog

## 4.0.0 (unreleased)

Version for Runnerty 4.

- **`@runnerty/module-core` 4** (interpreter 4): its params are interpreted with `@runnerty/interpreter-core` 4. The expressions keep their meaning; a param that is only an expression keeps the type of its result (`"@ADD(2,3)"` is the number `5`).
- **Written in TypeScript.** The package is compiled to CommonJS (`dist/`) and published with its declarations. It needs Runnerty 4, which loads a module by the `main` of its package.
- It has tests now (`npm test`).

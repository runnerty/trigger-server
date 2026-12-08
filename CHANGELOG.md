# @runnerty/trigger-server changelog

## 4.0.0-alpha.0 (unreleased)

Version for Runnerty 4.

- **Node.js 24.15.0 or later** (`^24.15.0 || >=26.0.0`), as Runnerty 4: the package declares it in `engines`, so npm warns when it is installed on an older Node.
- **`@runnerty/module-core` 4** (interpreter 4): its params are interpreted with `@runnerty/interpreter-core` 4. The expressions keep their meaning; a param that is only an expression keeps the type of its result (`"@ADD(2,3)"` is the number `5`).
- **Written in TypeScript.** The package is compiled to CommonJS (`dist/`) and published with its declarations. It needs Runnerty 4, which loads a module by the `main` of its package.
- It has tests now (`npm test`).
- **What `@runnerty/module-core` 4 changes for this trigger:** the `method` of the route is checked (an HTTP method, or `all`): a trigger with another one is not started, with an error that names its chain (with `"use"` it answered every request under the path, whatever its method); two chains on the same method and path of a server are refused (only the first one was ever started, without a word); each request is answered with its own response; and the `method` and `path` of a chain are not left in the config of the trigger for the next chain; a request is answered once its chain is queued, and with the durable scheduler of Runnerty 4 one whose execution cannot be registered is answered `503` and starts nothing (it was answered `200` and ran without being registered, lost if Runnerty stopped).
- **Paths with the syntax of Express 5**: Runnerty 4 serves the servers with Express 5, so a wildcard needs a name (`/files/*path`), an optional part goes between braces (`/items{/:id}`) and a regular expression in the path is not taken. `runnerty validate` reports such a path and Runnerty does not start with one; the README has the equivalences.
- **Values whose name is one of the values of Runnerty or of a global value are not taken from the request** (Runnerty 4 leaves them out, and logs it): a request with `CHAIN_ID` or a `PROCESS_...` value in its body replaced it.

### Bug fixes

- **A body that is a JSON list is answered with 400**, `{ "error": "..." }`, and the chain is not started: the list became the custom values of the chain (an object is expected, whose fields are the values).
- **schema.json describes `server`** (`id`, `path` and `method`: the id and the method are needed, in the plan or in the server of the trigger in the config) and `calendars`. `server` was any object: a trigger without `server.id` or `method` was accepted when the plan was loaded, and failed when it started.
- **A request whose chain does not start is not answered `200`** (with `@runnerty/module-core` 4): `409` when a calendar excludes the date or the chain is not queued (`ignore_on_concurrence`, Runnerty stopping), `500` when the calendars cannot be checked or the chain cannot be queued, `503` when the execution cannot be registered, with `{ "error": "..." }`. The request was answered `200` in every case, before it was known whether the chain started. The README says what each answer means.

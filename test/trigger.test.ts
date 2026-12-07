import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
// (a devDependency: it is only used by these tests, to check params as Runnerty does)
import Ajv from 'ajv';
import type { TriggerArgs } from '@runnerty/module-core';
import TriggerServer = require('../src/index');

function build(params: Record<string, unknown> = {}, checkCalendar: TriggerArgs['checkCalendar'] = () => true) {
  const queued: unknown[][] = [];
  const logs: unknown[][] = [];
  const chain = { id: 'CHAIN', values: () => ({}), error: () => {} };
  const trigger = new TriggerServer({
    chain,
    params: { id: 'server_default', config: {}, ...params },
    runtime: {},
    logger: { log: (...args: unknown[]) => logs.push(args) },
    queue: { queueChain: (...args: unknown[]) => queued.push(args) },
    checkCalendar
  });
  return { trigger, chain, queued, logs };
}

describe('trigger server', () => {
  it('starts the chain with the body and the query of the request as custom values', async () => {
    const { trigger, chain, queued } = build();
    await trigger.on_request({ body: { a: 1, b: 'body' }, query: { b: 'query', c: 3 } });
    assert.equal(queued.length, 1);
    assert.equal(queued[0][0], chain);
    assert.deepEqual(queued[0][1], {});
    assert.deepEqual(queued[0][2], { a: 1, b: 'query', c: 3 });
  });

  it('a calendar that excludes the date does not start the chain', async () => {
    const { trigger, queued } = build({ calendars: { allow: 'workdays' } }, () => false);
    await trigger.on_request({ body: {}, query: {} });
    assert.equal(queued.length, 0);
  });

  it('logs the error when the chain cannot be started, without rejecting', async () => {
    const { trigger, queued, logs } = build({ calendars: { allow: 'workdays' } }, () => {
      throw new Error('calendar not loaded');
    });
    await trigger.on_request({ body: {}, query: {} });
    assert.equal(queued.length, 0);
    const error = logs.find(entry => entry[0] === 'error');
    assert.ok(error, 'the error was not logged');
    assert.match(
      String(error[1]),
      /Chain CHAIN not started: its calendars cannot be checked: Error: calendar not loaded/
    );
  });
});

type Handler = (req: unknown, res: unknown) => unknown;

/**
 * A server of Runnerty, as the trigger sees it: a router as the one of express (router.post(path, handler)) on
 * an HTTP server of 127.0.0.1, whose requests have their body (JSON) and their query, and whose responses have
 * status() and json(). (Runnerty makes it with express: createServerApp.)
 */
async function runnertyServer() {
  const routes = new Map<string, Handler>();
  const router: Record<string, (path: string, handler: Handler) => void> = {};
  for (const method of ['get', 'post', 'put', 'patch', 'delete']) {
    router[method] = (route, handler) => void routes.set(`${method.toUpperCase()} ${route}`, handler);
  }
  const server = http.createServer((req, res) => {
    let data = '';
    req.on('data', chunk => (data += chunk));
    req.on('end', () => {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      const handler = routes.get(`${req.method} ${url.pathname}`);
      if (!handler) {
        res.writeHead(404).end();
        return;
      }
      const request = { body: data ? JSON.parse(data) : {}, query: Object.fromEntries(url.searchParams) };
      const response = {
        status(code: number) {
          res.statusCode = code;
          return response;
        },
        json(body: unknown) {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(body) ?? '');
        }
      };
      void handler(request, response);
    });
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const close = (): Promise<void> => new Promise(resolve => server.close(() => resolve()));
  return { servers: { srv: { id: 'srv', router } }, port, close };
}

/** A request to the server: its status and its body. */
function request(port: number, route: string, body?: string): Promise<{ status?: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port, method: 'POST', path: route, headers: { 'Content-Type': 'application/json' } },
      res => {
        let data = '';
        res.on('data', chunk => (data += chunk));
        res.on('end', () => resolve({ status: res.statusCode, body: data }));
      }
    );
    req.on('error', reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

/** A trigger started as Runnerty starts it (init, start), on a route of the server. */
async function started(
  servers: Record<string, unknown>,
  params: Record<string, unknown> = {},
  checkCalendar: TriggerArgs['checkCalendar'] = () => true
) {
  const queued: unknown[][] = [];
  const logs: unknown[][] = [];
  const trigger = new TriggerServer({
    chain: { id: 'CHAIN', values: () => ({}), error: () => {} },
    params: {
      id: 'server_default',
      config: { id: 'server_default', type: '@runnerty-trigger-server' },
      server: { id: 'srv', path: '/test', method: 'post' },
      ...params
    },
    runtime: { config: {}, servers: servers as TriggerArgs['runtime']['servers'] },
    logger: { log: (...args: unknown[]) => logs.push(args) },
    queue: { queueChain: (...args: unknown[]) => queued.push(args) },
    checkCalendar
  });
  await trigger.init();
  await trigger.start();
  return { trigger, queued, logs };
}

describe('requests to the server', () => {
  it('two requests at once: each one gets its own response, and starts the chain with its own values', async () => {
    const { servers, port, close } = await runnertyServer();
    try {
      // (the calendar takes a while: the second request arrives while the first one waits for it)
      const { queued } = await started(servers, { calendars: { allow: 'workdays' } }, async () => {
        await new Promise(resolve => setTimeout(resolve, 50));
        return true;
      });
      const answers = await Promise.all([
        request(port, '/test?who=first', '{"n":1}'),
        request(port, '/test?who=second', '{"n":2}')
      ]);
      await new Promise(resolve => setTimeout(resolve, 100));
      assert.deepEqual(answers, [
        { status: 200, body: '' },
        { status: 200, body: '' }
      ]);
      const values = queued.map(entry => entry[2]);
      assert.deepEqual(
        values.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
        [
          { n: 1, who: 'first' },
          { n: 2, who: 'second' }
        ]
      );
    } finally {
      await close();
    }
  });

  it('a body that is a JSON list is refused with 400: the custom values are an object', async () => {
    const { servers, port, close } = await runnertyServer();
    try {
      const { queued } = await started(servers);
      for (const body of ['[1,2]', '[{"n":1}]', '[]']) {
        const answer = await request(port, '/test', body);
        assert.equal(answer.status, 400, body);
        assert.match(JSON.parse(answer.body).error, /object/, body);
      }
      await new Promise(resolve => setTimeout(resolve, 20));
      assert.equal(queued.length, 0);
      // (an object still starts the chain)
      assert.equal((await request(port, '/test', '{"n":1}')).status, 200);
      await new Promise(resolve => setTimeout(resolve, 20));
      assert.equal(queued.length, 1);
    } finally {
      await close();
    }
  });

  it('a calendar that excludes the date is answered 409, and the chain is not started', async () => {
    const { servers, port, close } = await runnertyServer();
    try {
      const { queued } = await started(servers, { calendars: { allow: 'workdays' } }, () => false);
      // (it was answered 200, as a chain that started: module-core 4 says that it did not)
      assert.deepEqual(await request(port, '/test', '{"n":1}'), {
        status: 409,
        body: JSON.stringify({ error: 'The chain CHAIN has not been started: its calendars exclude this date.' })
      });
      await new Promise(resolve => setTimeout(resolve, 20));
      assert.equal(queued.length, 0);
    } finally {
      await close();
    }
  });
});

describe('schema', () => {
  const schema = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'schema.json'), 'utf8'));
  const validate = new Ajv({ strict: false, allErrors: true, allowUnionTypes: true }).compile(
    schema.definitions.params
  );
  // (Runnerty checks the params with the config of the trigger and its type in them)
  const valid = (params: Record<string, unknown>, config: Record<string, unknown> = {}): boolean =>
    validate({
      id: 'server_default',
      type: '@runnerty-trigger-server',
      config: { id: 'server_default', type: '@runnerty-trigger-server', ...config },
      ...params
    }) as boolean;

  it('the params of the README are valid', () => {
    assert.ok(
      valid({ server: { id: 'my_srv_sample', path: '/test', method: 'post' } }),
      JSON.stringify(validate.errors)
    );
    assert.ok(valid({ server: { id: 'srv', path: '/test', method: 'post' }, calendars: { allow: 'workdays' } }));
    // (the server of the trigger in the config is the one of every chain: the plan says the rest)
    assert.ok(valid({ server: { path: '/test' } }, { server: { id: 'srv', method: 'post' } }));
  });

  it('a server without its id or its method, or with ones that are not texts, is refused', () => {
    assert.ok(!valid({}));
    assert.ok(!valid({ server: { path: '/test', method: 'post' } }));
    assert.ok(!valid({ server: { id: 'srv', path: '/test' } }));
    assert.ok(!valid({ server: { id: 5, path: '/test', method: 'post' } }));
    assert.ok(!valid({ server: { id: 'srv', path: ['/test'], method: 'post' } }));
    assert.ok(!valid({ server: { id: 'srv', path: '/test', method: true } }));
    assert.ok(!valid({ server: { id: 'srv', path: '/test', method: 'post' }, calendars: 'workdays' }));
  });
});

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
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
    assert.match(String(error[1]), /startChain error \(triggerServer\)/);
  });
});

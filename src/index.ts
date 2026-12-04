import { Trigger } from '@runnerty/module-core';

/** A request to the server of the trigger: its body and its query are the custom values of the execution. */
interface ServerRequest {
  body?: unknown;
  query?: Record<string, unknown>;
}

/** The response of express to a request. */
interface ServerResponse {
  status(code: number): { json(body: unknown): unknown };
}

class triggerServer extends Trigger {
  override on_request(req: ServerRequest): Promise<void> {
    // The response of this request: module-core leaves it in server.res just before it calls on_request (read it
    // before any wait: another request would leave its own there).
    const res = this.params.server?.res as ServerResponse | undefined;
    const body = req.body ?? {};
    // The custom values are an object: a list (or a text) as the body is refused as Runnerty refuses a body that
    // is not JSON, with 400.
    if (typeof body !== 'object' || Array.isArray(body)) {
      res
        ?.status(400)
        .json({ error: 'The body must be a JSON object: its fields are the custom values of the chain.' });
      return Promise.resolve();
    }

    const checkCalendar = true;
    const inputValues = {};
    const customValues = Object.assign({}, body, req.query);

    return this.startChain(checkCalendar, inputValues, customValues)
      .then(() => {})
      .catch(err => {
        this.logger.log('error', 'startChain error (triggerServer):', err);
      });
  }
}

// Runnerty loads the class that the module exports: module.exports = triggerServer.
export = triggerServer;

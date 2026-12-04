import { Trigger } from '@runnerty/module-core';

/** A request to the server of the trigger: its body and its query are the custom values of the execution. */
interface ServerRequest {
  body?: Record<string, unknown>;
  query?: Record<string, unknown>;
}

class triggerServer extends Trigger {
  override on_request(req: ServerRequest): Promise<void> {
    const checkCalendar = true;
    const inputValues = {};
    const customValues = Object.assign(req.body as object, req.query);

    return this.startChain(checkCalendar, inputValues, customValues)
      .then(() => {})
      .catch(err => {
        this.logger.log('error', 'startChain error (triggerServer):', err);
      });
  }
}

// Runnerty loads the class that the module exports: module.exports = triggerServer.
export = triggerServer;

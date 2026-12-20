export function createSerializedQuerySession(openSession) {
  if (typeof openSession !== "function") {
    throw new TypeError("openSession must be a function");
  }

  let activeSession;
  let queue = Promise.resolve();
  let resetCount = 0;

  function reset() {
    const session = activeSession;
    activeSession = undefined;
    resetCount += 1;
    session?.close();
    return {
      closed: Boolean(session),
      resetCount,
    };
  }

  function send(label, command) {
    const operation = queue.then(async () => {
      try {
        activeSession ??= await openSession();
        return await activeSession.send(label, command);
      } catch (error) {
        const resetResult = reset();
        if (error && typeof error === "object") {
          error.querySessionReset = resetResult;
        }
        throw error;
      }
    });
    queue = operation.then(
      () => undefined,
      () => undefined,
    );
    return operation;
  }

  return {
    send,
    reset,
    get resetCount() {
      return resetCount;
    },
  };
}

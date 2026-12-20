export function createChatHistoryServerIdentityState() {
  let confirmedServerUid = false;

  return {
    get hasConfirmedServerUid() {
      return confirmedServerUid;
    },

    beginConnection({ preserve = false } = {}) {
      if (!preserve) confirmedServerUid = false;
      return confirmedServerUid;
    },

    confirmServerUid(serverUid) {
      if (serverUid) confirmedServerUid = true;
      return confirmedServerUid;
    },

    endpointHistoryTrusted(scopeSource) {
      return scopeSource === "endpoint" && !confirmedServerUid;
    },
  };
}

(function exposeServerEventModel(root, factory) {
  const model = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = model;
  }
  if (root) {
    root.TeamSpeakServerEventModel = model;
  }
})(typeof globalThis === "object" ? globalThis : this, function createServerEventModel() {
  "use strict";

  const EVENT_TYPE_NAMES = Object.freeze([
    "None",
    "ClientConnected",
    "ClientDisconnected",
    "ClientKicked",
    "ClientBanned",
    "ClientMoved",
    "ClientRenamed",
    "ChannelCreated",
    "ChannelDeleted",
    "ChannelEdited",
    "ChannelMoved",
    "ServerGroupAdded",
    "ServerGroupRemoved",
    "ChannelGroupAssigned",
    "ServerEdited",
    "ServerMessage",
  ]);

  const EVENT_TYPE = Object.freeze(EVENT_TYPE_NAMES.reduce((result, name, id) => {
    result[name] = id;
    result[id] = name;
    return result;
  }, {}));

  const DEFAULT_FILTER_TYPES = Object.freeze(
    EVENT_TYPE_NAMES.slice(1).map((_, index) => index + 1),
  );
  const PAGE_SIZES = Object.freeze([10, 25, 50, 100, 250, 500, 1000]);
  const DEFAULT_PAGE_SIZE = 50;
  const SCROLL_TOP_THRESHOLD = 6;
  const MENTION_DRAG_THRESHOLD = 6;
  const QUERY_CLIENT_TYPE = "SERVERQUERY";
  const CLIENT_MOVE_TYPE = Object.freeze({
    Timeout: 3,
    KickFromChannel: 4,
    KickFromServer: 5,
    BanFromServer: 6,
  });
  const SERVER_LOG_FILTER_VERSION = 1;
  function resolveEventType(value) {
    if (Number.isInteger(value) && value >= 0 && value < EVENT_TYPE_NAMES.length) {
      return value;
    }
    if (typeof value === "string" && Object.hasOwn(EVENT_TYPE, value)) {
      const resolved = EVENT_TYPE[value];
      return Number.isInteger(resolved) ? resolved : null;
    }
    return null;
  }

  function normalizeFilterTypes(filterTypes) {
    if (filterTypes == null) {
      return new Set(DEFAULT_FILTER_TYPES);
    }

    const values = typeof filterTypes === "string" || Number.isInteger(filterTypes)
      ? [filterTypes]
      : [...filterTypes];
    const normalized = new Set();
    for (const value of values) {
      const eventType = resolveEventType(value);
      if (eventType !== null) normalized.add(eventType);
    }
    return normalized;
  }

  function normalizePageSize(pageSize) {
    return PAGE_SIZES.includes(pageSize) ? pageSize : DEFAULT_PAGE_SIZE;
  }

  function filterTypesFromStored(value) {
    if (value && typeof value === "object" && !Array.isArray(value) &&
        value.version === SERVER_LOG_FILTER_VERSION && Array.isArray(value.data)) {
      const filters = new Set(DEFAULT_FILTER_TYPES);
      for (const entry of value.data) {
        const eventType = resolveEventType(entry?.eventId);
        if (eventType === null || eventType === 0) continue;
        if (entry.showEvent === false) filters.delete(eventType);
        else filters.add(eventType);
      }
      return filters;
    }

    if (Array.isArray(value)) {
      const filters = normalizeFilterTypes(value);
      return filters.size ? filters : new Set(DEFAULT_FILTER_TYPES);
    }

    return new Set(DEFAULT_FILTER_TYPES);
  }

  function serializeServerLogFilter(filterTypes, options = {}) {
    const filters = normalizeFilterTypes(filterTypes);
    const showQueryClients = options.showQueryClients !== false;
    const filterNames = Array.isArray(options.filterNames) ? options.filterNames : [];
    return {
      version: SERVER_LOG_FILTER_VERSION,
      data: DEFAULT_FILTER_TYPES.map((eventId) => ({
        eventId,
        showEvent: filters.has(eventId),
        showQueryClients,
        filterName: String(filterNames[eventId - 1] ?? ""),
      })),
    };
  }

  function clampPageIndex(pageIndex, totalPages) {
    if (totalPages <= 0) return 0;
    if (!Number.isInteger(pageIndex) || pageIndex < 0) return 0;
    return Math.min(pageIndex, totalPages - 1);
  }

  function searchIdentityValues(event) {
    const invoker = event?.invoker;
    const victim = event?.victim;
    return [
      invoker?.uid,
      victim?.uid,
      invoker?.properties?.myteamspeakId,
      victim?.properties?.myteamspeakId,
      invoker?.properties?.metaData,
      victim?.properties?.metaData,
    ].filter(value => value != null);
  }

  function matchesSearch(event, rawSearch) {
    const search = String(rawSearch ?? "");
    if (!search) return true;

    const normalizedSearch = search.toLowerCase();
    if (String(event?.title ?? "").toLowerCase().includes(normalizedSearch)) {
      return true;
    }

    return searchIdentityValues(event).some(value => String(value) === search);
  }

  function eventFilterColor(value) {
    if (value === -1) return "global";
    const type = resolveEventType(value);
    if ([1, 7, 11].includes(type)) return "green";
    if ([2, 3, 4, 5, 8, 12].includes(type)) return "red";
    if ([6, 9, 10, 13, 14].includes(type)) return "orange";
    if (type === 15) return "white";
    return "cyan";
  }

  function eventRowColor(value) {
    const type = resolveEventType(value);
    if ([1, 7, 11].includes(type)) return "green";
    if ([2, 3, 4, 8, 12].includes(type)) return "red";
    if ([6, 9, 10, 13, 14].includes(type)) return "orange";
    if (type === 15) return "turquoise";
    return "cyan";
  }

  function matchesTypeAndQueryFilters(event, filterTypes, showQueries) {
    const eventType = resolveEventType(event?.type);
    if (eventType === null || !filterTypes.has(eventType)) return false;
    if (!showQueries && event?.invoker?.properties?.type === QUERY_CLIENT_TYPE) return false;
    return true;
  }

  const recentTypes = new Set([
    EVENT_TYPE.ClientConnected, EVENT_TYPE.ClientDisconnected, EVENT_TYPE.ClientKicked,
    EVENT_TYPE.ClientBanned, EVENT_TYPE.ClientMoved, EVENT_TYPE.ClientRenamed, EVENT_TYPE.ServerMessage,
  ]);

  function isRecentServerEvent(event) {
    return matchesTypeAndQueryFilters(event, recentTypes, false);
  }

  function classifyClientMove(options = {}) {
    if (!options.type) return null;

    const reasonTemplate = options.reason
      ? "kickedChannelReason"
      : "kickedChannel";
    const disconnectedTemplate = options.reason
      ? "disconnectedReason"
      : "disconnected";
    const hasOldChannel = options.hasOldChannel === true;
    const hasNewChannel = options.hasNewChannel === true;
    const hasInvoker = options.hasInvoker === true;

    if (options.isOwnClient === true && options.isSubscription !== true) {
      if (
        options.pendingScrollToTempChannel === true &&
        !hasInvoker &&
        hasOldChannel &&
        hasNewChannel
      ) {
        return { event: EVENT_TYPE.ClientMoved, template: "switched" };
      }
      if (options.type === CLIENT_MOVE_TYPE.KickFromChannel) {
        return {
          event: EVENT_TYPE.ClientKicked,
          template: reasonTemplate,
        };
      }
      if (hasNewChannel) {
        return { event: EVENT_TYPE.ClientMoved, template: "movedBy" };
      }
      return null;
    }

    if (hasInvoker) {
      if (options.type === CLIENT_MOVE_TYPE.KickFromChannel) {
        return {
          event: EVENT_TYPE.ClientKicked,
          template: reasonTemplate,
        };
      }
      if (options.type === CLIENT_MOVE_TYPE.KickFromServer) {
        return {
          event: EVENT_TYPE.ClientKicked,
          template: options.reason ? "kickedServerReason" : "kickedServer",
        };
      }
      if (options.type === CLIENT_MOVE_TYPE.BanFromServer) {
        return {
          event: EVENT_TYPE.ClientBanned,
          template: options.reason ? "bannedReason" : "banned",
        };
      }
      if (hasNewChannel) {
        return { event: EVENT_TYPE.ClientMoved, template: "movedBy" };
      }
      return null;
    }

    if (hasOldChannel && hasNewChannel) {
      return { event: EVENT_TYPE.ClientMoved, template: "switchedTo" };
    }
    if (hasOldChannel && options.type === CLIENT_MOVE_TYPE.Timeout) {
      return { event: EVENT_TYPE.ClientDisconnected, template: "timeout" };
    }
    if (hasOldChannel) {
      return {
        event: EVENT_TYPE.ClientDisconnected,
        template: disconnectedTemplate,
      };
    }
    return { event: EVENT_TYPE.ClientConnected, template: "connected" };
  }

  function classifyClientLeave(options = {}) {
    const reasonID = Number(options.reasonID);
    const hasReason = Boolean(String(options.reason ?? "").trim());

    if (reasonID === CLIENT_MOVE_TYPE.BanFromServer) {
      return {
        event: EVENT_TYPE.ClientBanned,
        template: hasReason ? "bannedReason" : "banned",
      };
    }
    if (reasonID === CLIENT_MOVE_TYPE.KickFromChannel) {
      return {
        event: EVENT_TYPE.ClientKicked,
        template: hasReason ? "kickedChannelReason" : "kickedChannel",
      };
    }
    if (reasonID === CLIENT_MOVE_TYPE.KickFromServer) {
      return {
        event: EVENT_TYPE.ClientKicked,
        template: hasReason ? "kickedServerReason" : "kickedServer",
      };
    }
    if (reasonID === CLIENT_MOVE_TYPE.Timeout) {
      return { event: EVENT_TYPE.ClientDisconnected, template: "timeout" };
    }
    return {
      event: EVENT_TYPE.ClientDisconnected,
      template: hasReason ? "disconnectedReason" : "disconnected",
    };
  }

  function selectEventInvoker(explicitInvoker, victim) {
    const hasIdentity = explicitInvoker && (
      explicitInvoker.id != null ||
      Boolean(explicitInvoker.nickname) ||
      Boolean(explicitInvoker.uid)
    );
    return hasIdentity ? explicitInvoker : victim ?? null;
  }

  function mentionMovementExceeded(start, end, threshold = MENTION_DRAG_THRESHOLD) {
    if (!start || !end) return false;
    const limit = Number.isFinite(threshold) && threshold >= 0
      ? threshold
      : MENTION_DRAG_THRESHOLD;
    return Math.abs(Number(end.clientX) - Number(start.clientX)) >= limit ||
      Math.abs(Number(end.clientY) - Number(start.clientY)) >= limit;
  }

  function filterServerEvents(events, options = {}) {
    const filterTypes = normalizeFilterTypes(options.filterTypes);
    const showQueries = options.showQueries !== false;
    const search = String(options.search ?? "");

    return (Array.isArray(events) ? events : [])
      .slice()
      .reverse()
      .filter(event => search
        ? matchesSearch(event, search)
        : matchesTypeAndQueryFilters(event, filterTypes, showQueries));
  }

  function selectServerLogPage(events, options = {}) {
    const pageSize = normalizePageSize(options.pageSize);
    const filteredEvents = filterServerEvents(events, options);
    const totalItems = filteredEvents.length;
    const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / pageSize);
    const currentIndex = clampPageIndex(options.pageIndex, totalPages);
    const start = currentIndex * pageSize;
    const end = Math.min(start + pageSize, totalItems);
    const pageEvents = filteredEvents.slice(start, end).reverse();

    return {
      events: pageEvents,
      pageEvents,
      currentIndex,
      pageSize,
      totalItems,
      totalPages,
      firstItemNumber: totalItems === 0 ? 0 : start + 1,
      lastItemNumber: end,
      hasPreviousPage: currentIndex > 0,
      hasNextPage: currentIndex + 1 < totalPages,
    };
  }

  return Object.freeze({
    EVENT_TYPE_NAMES,
    EVENT_TYPE,
    DEFAULT_FILTER_TYPES,
    PAGE_SIZES,
    DEFAULT_PAGE_SIZE,
    SCROLL_TOP_THRESHOLD,
    MENTION_DRAG_THRESHOLD,
    QUERY_CLIENT_TYPE,
    CLIENT_MOVE_TYPE,
    SERVER_LOG_FILTER_VERSION,
    resolveEventType,
    normalizeFilterTypes,
    normalizePageSize,
    filterTypesFromStored,
    serializeServerLogFilter,
    clampPageIndex,
    matchesSearch,
    classifyClientMove,
    classifyClientLeave,
    selectEventInvoker,
    mentionMovementExceeded,
    filterServerEvents,
    isRecentServerEvent,
    selectServerLogPage,
    eventFilterColor,
    eventRowColor,
  });
});

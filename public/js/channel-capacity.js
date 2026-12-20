(function exposeChannelCapacity(root, factory) {
  const model = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = model;
  }
  if (root) {
    root.TeamSpeakChannelCapacity = model;
  }
})(typeof globalThis === "object" ? globalThis : this, function createChannelCapacity() {
  "use strict";

  function finiteLimit(value) {
    const numeric = Number(value);
    return Number.isInteger(numeric) && numeric >= 0 ? numeric : null;
  }

  function countChannelOccupants(clients) {
    if (!Array.isArray(clients)) return 0;
    return clients.reduce(
      (count, client) => count + (Number(client?.type) === 0 ? 1 : 0),
      0,
    );
  }

  function normalizeOccupancy(value) {
    const numeric = Number(value);
    return Number.isInteger(numeric) && numeric >= 0 ? numeric : 0;
  }

  function describeChannelCapacity(channel = {}, occupancy = 0) {
    const clientCount = normalizeOccupancy(occupancy);
    const directLimit = finiteLimit(channel.maxClients);
    const directUnlimited =
      channel.maxClientsUnlimited === true || directLimit === null || channel.maxClients === -1;
    const full =
      !directUnlimited &&
      directLimit !== null &&
      clientCount >= directLimit;

    const familyLimit = finiteLimit(channel.maxFamilyClients);
    const familyUnlimited =
      channel.maxFamilyClientsUnlimited === true || channel.maxFamilyClients === -1;
    const familyInherited =
      !familyUnlimited && channel.maxFamilyClientsInherited === true;

    const clients = Object.freeze({
      count: clientCount,
      limit: directLimit,
      unlimited: directUnlimited,
      full,
    });
    const family = Object.freeze({
      limit: familyUnlimited || familyInherited ? null : familyLimit,
      unlimited: familyUnlimited,
      inherited: familyInherited,
    });

    return Object.freeze({
      count: clientCount,
      full,
      clients,
      family,
      primaryIcon: channelPrimaryIcon(channel, { full }),
      iconLayers: channelIconLayers(channel, { full }),
    });
  }

  function channelPrimaryIcon(channel = {}, capacity = {}) {
    return channelIconLayers(channel, capacity)[0].id;
  }

  function channelIconLayers(channel = {}, capacity = {}) {
    const icon = (id, nativeName) => Object.freeze({ id, nativeName });
    if (channel.passwordProtected === true) {
      return Object.freeze([
        icon("channel_locked", "channel-yellow"),
        icon("channel_status_restricted", "channel-status-restricted"),
      ]);
    }
    if (capacity.full === true) {
      return Object.freeze([
        icon("channel_red", "channel-red"),
        icon("channel_status_full", "channel-status-full"),
      ]);
    }
    if (channel.isDefault === true) {
      return Object.freeze([icon("channel_default", "channel-default")]);
    }
    return Object.freeze([icon("channel", "channel-green")]);
  }

  function formatChannelCapacity(capacity, labels = {}) {
    const state = capacity && typeof capacity === "object" ? capacity : {};
    const clients = state.clients ?? {};
    const family = state.family ?? {};
    const count = normalizeOccupancy(state.count ?? clients.count);
    const unlimitedLabel = String(labels.unlimited ?? "Unlimited");
    const users = clients.unlimited === true
      ? `${count} / ${unlimitedLabel}`
      : clients.limit == null
        ? String(count)
        : `${count} / ${clients.limit}`;
    const familyText = family.unlimited === true
      ? unlimitedLabel
      : family.inherited === true
        ? String(labels.inherited ?? "Inherited")
        : family.limit == null
          ? ""
          : String(family.limit);

    return Object.freeze({
      users,
      family: familyText,
      directTitle: clients.unlimited === true
        ? unlimitedLabel
        : clients.limit == null
          ? ""
          : String(clients.limit),
    });
  }

  return Object.freeze({
    countChannelOccupants,
    describeChannelCapacity,
    channelPrimaryIcon,
    channelIconLayers,
    formatChannelCapacity,
  });
});

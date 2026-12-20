export const CLIENT_LIST_PAGE_SIZES = Object.freeze([10, 25, 50, 100, 200]);
export const DEFAULT_CLIENT_LIST_PAGE_SIZE = 25;

export function clientListOffsetAfterLimitChange(currentIndex, previousLimit, nextLimit, total) {
  if (!CLIENT_LIST_PAGE_SIZES.includes(previousLimit) || !CLIENT_LIST_PAGE_SIZES.includes(nextLimit)) {
    throw new TypeError("Invalid TeamSpeak client-list page size");
  }
  const index = Math.max(0, Number(currentIndex) || 0);
  const count = Math.max(0, Number(total) || 0);
  let offset = index - (index % nextLimit);
  if (nextLimit > previousLimit && index + previousLimit >= count) offset -= nextLimit;
  if (offset < 0) offset = 0;
  else if (offset >= count) offset -= nextLimit;
  return Math.max(0, offset);
}

export function clientListPageLabel(offset, limit, total) {
  const count = Math.max(0, Number(total) || 0);
  const start = count > 0 ? Math.max(0, Number(offset) || 0) + 1 : 0;
  const end = count > 0 ? Math.min(count, (Number(offset) || 0) + limit) : 0;
  return { start, end, total: count };
}

export function clientListHasHomebase(client) {
  return client?.homebaseMember === true;
}

export function clientListCopyText(client, labels) {
  const lines = [
    `${labels.nickname}: ${client.lastNickname}`,
    `${labels.uid}: ${client.uid}`,
    `${labels.ip}: ${client.ip}`,
    `${labels.firstConnected}: ${labels.formatDate(client.created)}`,
    `${labels.lastConnected}: ${labels.formatDate(client.lastConnected)}`,
  ];
  if (client.homebaseSince) {
    lines.push(`${labels.homebase}: ${labels.formatDate(client.homebaseSince)}`);
  }
  lines.push(`${labels.totalConnections}: ${client.totalConnections}`);
  return lines.join("\n");
}

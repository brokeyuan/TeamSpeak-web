export function createChannelItemAction(channel, options = {}) {
  const mode = options.mode === "root" || options.mode === "below" ? options.mode : "child";
  const channelId = mode === "root" ? undefined : String(channel.id);
  const parentId = mode === "root"
    ? "0"
    : mode === "below"
      ? String(channel.parentID ?? "0")
      : channelId;
  const order = mode === "root"
    ? options.placement === "top" ? "0" : undefined
    : mode === "below"
      ? channelId
      : options.placement === "inside" ? "0" : undefined;

  const args = {
    parentId,
    name: options.name,
    password: options.password || "",
    permanent: options.permanent === true,
    semiPermanent: options.semiPermanent === true,
  };
  // Bottom creation relies on TeamSpeak's default append position. Keep the
  // existing child request shape while making the root Bottom wire object omit
  // the property rather than serializing an explicit undefined value.
  if (mode !== "root" || order !== undefined) {
    args.order = order;
  }

  return {
    action: "createChannel",
    args,
  };
}

function dropOptions(payload) {
  return {
    name: String(payload?.name ?? ""),
    password: payload?.isPassword === true ? String(payload?.password ?? "") : "",
    permanent: payload?.permanent === true,
    semiPermanent: payload?.semiPermanent === true,
  };
}

export function createChannelDropAction(channel, placement, payload) {
  const options = dropOptions(payload);
  if (!channel) {
    return placement === "bottom"
      ? createChannelItemAction(undefined, { ...options, mode: "root", placement: "bottom" })
      : null;
  }
  if (placement === "inside") {
    return createChannelItemAction(channel, {
      ...options,
      mode: "child",
      placement: "inside",
    });
  }
  if (placement === "after") {
    return createChannelItemAction(channel, { ...options, mode: "below" });
  }
  if (placement === "before") {
    if (channel.order === undefined || channel.order === null) return null;
    return {
      action: "createChannel",
      args: {
        parentId: String(channel.parentID ?? "0"),
        order: String(channel.order),
        ...options,
      },
    };
  }
  return null;
}

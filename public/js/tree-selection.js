import {
  TREE_AUTO_SCROLL,
  clampTreeScrollTop,
  treeAutoScrollDirection,
} from "./tree-auto-scroll.js";

export function setupTreeSelection(root, api) {
  let anchor = null;
  let singleSelection = null;
  let selected = new Set();
  let dragged = null;
  let destination = null;
  let marker = null;
  let markerContent = null;
  let silent = false;
  let dropInProgress = false;
  let channelCreateInProgress = false;
  let autoScrollDirection = 0;
  let autoScrollFrame = 0;
  let autoScrollStartedAt = 0;
  let autoScrollStartTop = 0;
  let autoScrollClientY = Number.NaN;
  const selectionRoots = () => [
    root,
    ...(api.selectionRoots?.() ?? []),
  ].filter(container => container && typeof container.querySelectorAll === "function");
  const boundRows = () => [...new Set(
    selectionRoots().flatMap(container =>
      Array.from(container.querySelectorAll("[data-tree-key]"))),
  )];
  const visibleRows = () => boundRows().filter(row => row.getClientRects().length);
  const keys = () => {
    const logical = api.selectionKeys?.();
    if (Array.isArray(logical)) return [...new Set(logical)];
    return [...new Set(boundRows().map(row => row.dataset.treeKey).filter(Boolean))];
  };
  const memberIds = () => Array.from(selected).filter(key => key.startsWith("m:")).map(key => Number(key.slice(2)));
  const current = (key, row) => row.dataset.treeKey === key;
  const channelCreateDrag = dataTransfer =>
    Array.from(dataTransfer?.types ?? []).includes("x-ts-dnd-type/channel-create");
  const treeDrag = dataTransfer => {
    const types = Array.from(dataTransfer?.types ?? []);
    return !!dragged ||
      types.includes("x-ts-dnd-type/channel-create") ||
      types.includes("x-ts-dnd-type/channel") ||
      types.includes("x-ts-dnd-type/client");
  };

  function stopAutoScroll() {
    autoScrollDirection = 0;
    if (!autoScrollFrame) return;
    cancelAnimationFrame(autoScrollFrame);
    autoScrollFrame = 0;
  }

  function stepAutoScroll(now) {
    if (!autoScrollDirection) {
      autoScrollFrame = 0;
      return;
    }
    const elapsed = Math.max(0, now - autoScrollStartedAt);
    const progress = Math.min(1, elapsed / TREE_AUTO_SCROLL.stepDurationMs);
    root.scrollTop = clampTreeScrollTop(
      autoScrollStartTop + TREE_AUTO_SCROLL.stepPixels * autoScrollDirection * progress,
      root.scrollHeight,
      root.clientHeight,
    );
    if (progress < 1) {
      autoScrollFrame = requestAnimationFrame(stepAutoScroll);
      return;
    }
    autoScrollFrame = 0;
    const direction = treeAutoScrollDirection({
      clientY: autoScrollClientY,
      top: root.getBoundingClientRect().top,
      height: root.clientHeight,
      scrollTop: root.scrollTop,
      scrollHeight: root.scrollHeight,
    });
    if (direction === autoScrollDirection) startAutoScroll(direction);
    else stopAutoScroll();
  }

  function startAutoScroll(direction) {
    autoScrollDirection = direction;
    if (autoScrollFrame) return;
    autoScrollStartedAt = performance.now();
    autoScrollStartTop = root.scrollTop;
    autoScrollFrame = requestAnimationFrame(stepAutoScroll);
  }

  function syncAutoScroll(event) {
    if (!treeDrag(event.dataTransfer)) {
      stopAutoScroll();
      return;
    }
    autoScrollClientY = event.clientY;
    const direction = treeAutoScrollDirection({
      clientY: event.clientY,
      top: root.getBoundingClientRect().top,
      height: root.clientHeight,
      scrollTop: root.scrollTop,
      scrollHeight: root.scrollHeight,
    });
    if (!direction) {
      stopAutoScroll();
      return;
    }
    if (direction === autoScrollDirection) return;
    stopAutoScroll();
    startAutoScroll(direction);
  }

  function channelCreatePayload(dataTransfer) {
    const isPassword = dataTransfer.getData("x-ts-channel-ispassword") === "true";
    return {
      name: dataTransfer.getData("x-ts-channel-name"),
      isPassword,
      password: isPassword ? dataTransfer.getData("x-ts-channel-password") : "",
      permanent: dataTransfer.getData("x-ts-channel-ispermanent") === "true",
      semiPermanent: dataTransfer.getData("x-ts-channel-issemipermanent") === "true",
    };
  }

  function paint() {
    for (const row of boundRows()) {
      const active = selected.has(row.dataset.treeKey);
      row.classList.toggle("tree-multi-selected", active);
    }
    if (destination) {
      const row = visibleRows().find(node => current(destination.key, node));
      if (row) mark(row, destination.placement);
    }
  }

  function clear({ resetAnchor = false } = {}) {
    selected.clear();
    singleSelection = null;
    // Deselect and member drops keep the last range origin within this session.
    if (resetAnchor) anchor = null;
    paint();
  }

  function addSelected(key) {
    if (!key.startsWith("m:") || selected.has(key)) return;
    selected.add(key);
    anchor = key;
  }

  function removeSelected(key) {
    if (selected.delete(key) && anchor === key) anchor = null;
  }

  function selectRange(key) {
    const logical = keys();
    const to = logical.indexOf(key);
    if (to < 0) return;
    const origin = anchor ?? Array.from(selected).at(-1);
    // A channel origin filters out clients. Channel multi-selection is disabled.
    if (origin?.startsWith("c:")) return;
    const from = origin ? Math.max(0, logical.indexOf(origin)) : 0;
    const toggle = selected.has(key) ? removeSelected : addSelected;
    for (let index = Math.min(from, to); index <= Math.max(from, to); index++) {
      toggle(logical[index]);
    }
    // The endpoint stays selected and becomes the next range origin, even in reverse.
    if (key.startsWith("m:")) {
      removeSelected(key);
      addSelected(key);
    }
  }

  function click(event, key) {
    if (event.shiftKey) {
      selectRange(key);
    } else if (event.metaKey || event.ctrlKey) {
      const isMac = /mac/i.test(globalThis.navigator?.platform ?? "");
      if (Boolean(event.metaKey) !== isMac || !key.startsWith("m:")) return true;
      // The first additive click includes the previously opened client detail.
      if (anchor?.startsWith("m:") && api.hasActiveMemberDetail?.()) addSelected(anchor);
      if (selected.has(key)) removeSelected(key);
      else addSelected(key);
    } else {
      selected.clear();
      anchor = key;
      singleSelection = key;
      paint();
      return false;
    }
    singleSelection = null;
    paint();
    return true;
  }

  const dropClassNames = Object.freeze({
    before: "ts-dnd-treeitem-border-top",
    after: "ts-dnd-treeitem-border-bottom",
    inside: "ts-dnd-drag-into",
  });

  function mark(row, placement, content = row) {
    if (markerContent && markerContent !== content) {
      delete markerContent.dataset.treeDrop;
      markerContent.classList.remove(...Object.values(dropClassNames));
    }
    if (marker && marker !== row) delete marker.dataset.treeDrop;
    marker = row;
    markerContent = content;
    if (!row) return;
    row.dataset.treeDrop = placement;
    content.dataset.treeDrop = placement;
    content.classList.remove(...Object.values(dropClassNames));
    content.classList.add(dropClassNames[placement]);
  }

  function endDrag() {
    const wasDragging = !!dragged;
    stopAutoScroll();
    dragged = null;
    channelCreateInProgress = false;
    destination = null;
    mark(null);
    root.classList.remove("tree-dragging");
    root.classList.remove("tree-create-drop");
    if (wasDragging && !dropInProgress) api.finish();
  }

  function startDeferredDrop(operation) {
    silent = true;
    dropInProgress = true;
    Promise.resolve()
      .then(operation)
      .finally(() => {
        dropInProgress = false;
        api.finish();
        setTimeout(() => { silent = false; }, 0);
      })
      .catch(() => {});
  }

  function startDrag(event, key, dragImageNode = event.currentTarget) {
    if (event.target !== event.currentTarget) return;
    if (event.currentTarget.classList?.contains("tree-person-editing") ||
        event.currentTarget.classList?.contains("is-editing") ||
        event.currentTarget.getAttribute?.("data-renaming") === "true") {
      event.dataTransfer.effectAllowed = "none";
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const source = selected.has(key) ? Array.from(selected) : [key];
    const members = source.filter(id => id.startsWith("m:")).map(id => api.member(Number(id.slice(2)))).filter(Boolean);
    const channels = source.filter(id => id.startsWith("c:")).map(id => id.slice(2)).filter(id => api.channel(id));
    if (!event.dataTransfer || (!members.length && !channels.length)) {
      event.preventDefault();
      return;
    }
    const kind = key.startsWith("c:") ? "channel" : "member";
    const nativeKind = kind === "channel" ? "channel" : "client";
    const scHandlerId = String(api.scHandlerId?.() ?? 0);
    const primaryChannel = kind === "channel" ? key.slice(2) : null;
    const primaryMember = kind === "member" ? members.find(member => String(member.id) === key.slice(2)) : null;
    dragged = { members, channels, key, kind, primaryChannel: kind === "channel" ? key.slice(2) : null };
    api.start();
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", JSON.stringify({
      type: nativeKind,
      sc_handler_id: Number(scHandlerId),
      ...(kind === "channel"
        ? { channel_id: primaryChannel }
        : { client_id: key.slice(2), channel_id: primaryMember?.cid ?? "" }),
    }));
    event.dataTransfer.setData("x-ts-dnd-type/" + nativeKind, nativeKind);
    event.dataTransfer.setData("x-ts-dnd-type-id", nativeKind);
    event.dataTransfer.setData("x-ts-client-id", members.map(member => member.id).join(","));
    event.dataTransfer.setData("x-ts-channel-id", channels.join(","));
    if (kind === "channel") {
      event.dataTransfer.setData("x-ts-channel/" + primaryChannel, primaryChannel);
    } else if (primaryMember) {
      event.dataTransfer.setData("x-ts-client/" + primaryMember.id, primaryMember.id);
      if (primaryMember.cid) event.dataTransfer.setData("x-ts-channel/" + primaryMember.cid, primaryMember.cid);
    }
    event.dataTransfer.setData("x-ts-schandler/" + scHandlerId, scHandlerId);
    event.dataTransfer.setData("x-ts-schandler-id", scHandlerId);
    if (kind === "channel") {
      const bounds = dragImageNode.getBoundingClientRect();
      if (typeof event.dataTransfer.setDragImage === "function" && bounds.width && bounds.height) {
        event.dataTransfer.setDragImage(
          dragImageNode,
          event.clientX - bounds.left,
          event.clientY - bounds.top,
        );
      }
    }
    event.dataTransfer.setData("application/x-tsweb-tree", key);
    root.classList.add("tree-dragging");
  }

  function dropPlacement(event, content, dropZone, id) {
    const channel = api.channel(id);
    if (!channel) return null;
    const anchor = content.getBoundingClientRect();
    const targetInsideShell = event.target !== dropZone && dropZone.contains(event.target);
    const withinContent = content === event.target || content.contains(event.target) || targetInsideShell;
    const delta = event.clientY - (anchor.top + anchor.height / 2);
    const placementWithinContent = Math.abs(delta) < anchor.height / 4
      ? "inside"
      : delta < 0 ? "before" : "after";
    if (channelCreateDrag(event.dataTransfer)) {
      return withinContent ? placementWithinContent : "after";
    }
    if (!dragged) return null;
    const source = dragged.kind === "channel" ? api.channel(dragged.primaryChannel) : null;
    if (dragged.kind === "channel" && (!source || source.id === channel.id)) return null;
    const placement = source ? withinContent ? placementWithinContent : "after" : "inside";
    if (placement !== "inside" && source) {
      if (source && source.parentID === channel.parentID &&
          (placement === "before" ? channel.order === source.id : source.order === channel.id)) return null;
    }
    let ancestor = source ? placement === "inside" ? channel : api.channel(channel.parentID) : null;
    const seen = new Set();
    while (ancestor && !seen.has(ancestor.id)) {
      if (ancestor.id === source.id) return null;
      seen.add(ancestor.id);
      ancestor = api.channel(ancestor.parentID);
    }
    return placement;
  }

  function bind(row, key, dropZone, dragImageNode = row) {
    row.dataset.treeKey = key;
    row.draggable = true;
    row.addEventListener("dragstart", event => startDrag(event, key, dragImageNode));
    row.addEventListener("dragend", endDrag);
    if (!dropZone) return;
    const id = key.slice(2);
    dropZone.dataset.channelDrop = id;
    dropZone.addEventListener("dragover", event => {
      const placement = dropPlacement(event, row, dropZone, id);
      if (!placement) {
        destination = null;
        mark(null);
        return;
      }
      event.preventDefault();
      destination = { key, placement };
      mark(row, placement, dragImageNode);
    });
    dropZone.addEventListener("dragleave", event => {
      if (marker !== row || dropZone.contains(event.relatedTarget)) return;
      destination = null;
      mark(null);
    });
    dropZone.addEventListener("drop", event => {
      const placement = destination?.key === key
        ? destination.placement
        : dropPlacement(event, row, dropZone, id);
      if (!placement) return;
      event.preventDefault();
      event.stopPropagation();
      if (channelCreateDrag(event.dataTransfer)) {
        dropInProgress = true;
        endDrag();
        startDeferredDrop(() =>
          api.createChannelDrop?.(id, placement, channelCreatePayload(event.dataTransfer)));
        return;
      }
      const payload = dragged.kind === "channel"
        ? { members: [], channels: dragged.channels }
        : { members: dragged.members, channels: [] };
      dropInProgress = true;
      endDrag();
      startDeferredDrop(async () => {
        await api.drop(id, placement, payload);
        if (payload.members.length) clear();
      });
    });
  }

  root.addEventListener("dragover", event => {
    if (channelCreateDrag(event.dataTransfer)) channelCreateInProgress = true;
    syncAutoScroll(event);
    if (event.defaultPrevented || !channelCreateDrag(event.dataTransfer)) return;
    event.preventDefault();
    root.classList.add("tree-create-drop");
  });
  root.addEventListener("dragleave", event => {
    if (event.relatedTarget && root.contains(event.relatedTarget)) return;
    stopAutoScroll();
    channelCreateInProgress = false;
    root.classList.remove("tree-create-drop");
  });
  root.addEventListener("drop", event => {
    stopAutoScroll();
    if (event.defaultPrevented || !channelCreateDrag(event.dataTransfer)) return;
    event.preventDefault();
    root.classList.remove("tree-create-drop");
    dropInProgress = true;
    endDrag();
    startDeferredDrop(() =>
      api.createChannelDrop?.("0", "bottom", channelCreatePayload(event.dataTransfer)));
  });

  function remove(key) {
    selected.delete(key);
    if (singleSelection === key) singleSelection = null;
    if (anchor === key) anchor = null;
  }

  return {
    bind,
    click,
    paint,
    clear,
    remove,
    memberIds,
    selectedKeys: () => singleSelection ? [singleSelection] : Array.from(selected),
    ignoreClick: () => silent,
    isDragging: () => !!dragged || dropInProgress || channelCreateInProgress,
    endDrag,
  };
}

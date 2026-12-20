const VISIBLE_LIMIT = 5;
const DISPLAY_DURATION = 5000;
const detailByCode = { 2048: "invalidName", 2049: "invalidPermissions", 2052: "ioError" };

const text = {
  en: {
    label: "File notifications", dismiss: "Dismiss notification", dismissAll: "Dismiss All",
    pending: "Number of pending notifications",
    denied: "insufficient client permissions", password: "invalid channel password",
    missing: "file not found", exists: "file already exists", invalid: "invalid file path",
    invalidName: "invalid file name", invalidPermissions: "invalid file permissions", ioError: "file input/output error",
    unavailable: "file transfer is unavailable",
    downloadLocation: "the selected download location could not be opened",
    downloadLocationPermission: "write permission for the download location was denied",
    downloadDirectoryUnsupported: "this browser cannot save folders to a selected download location",
    rename: (name, reason) => "Couldn't rename file " + name + ": " + reason,
    delete: (name, reason, { count }) => "Couldn't delete " + (count > 1 ? count + " Files" : name) + ": [" + reason + "]",
    move: (name, reason, { path }) => "Couldn't move file/folder " + name + " to " + path + ": " + reason,
    create: (name, reason) => "Couldn't create folder " + name + ": " + reason,
    download: (name, reason) => "Couldn't download file " + name + ": " + reason,
    upload: (name, reason) => "Couldn't upload file " + name + ": " + reason,
  },
  zh: {
    label: "文件通知", dismiss: "忽略通知", dismissAll: "全部忽略", pending: "待处理通知数",
    denied: "客户端权限不足", password: "频道密码无效",
    missing: "未找到文件", exists: "文件已存在", invalid: "文件路径无效",
    invalidName: "文件名无效", invalidPermissions: "文件权限无效", ioError: "文件输入/输出错误",
    unavailable: "文件传输不可用",
    downloadLocation: "无法打开所选的下载位置",
    downloadLocationPermission: "下载位置的写入权限被拒绝",
    downloadDirectoryUnsupported: "此浏览器无法将文件夹保存到所选的下载位置",
    rename: (name, reason) => "无法重命名文件 " + name + "：" + reason,
    delete: (name, reason, { count }) => "无法删除 " + (count > 1 ? count + " 个文件： [" : name + "：[") + reason + "]",
    move: (name, reason, { path }) => "无法将文件/文件夹 " + name + " 移动到 " + path + "：" + reason,
    create: (name, reason) => "无法创建文件夹 " + name + "：" + reason,
    download: (name, reason) => "无法下载文件 " + name + "：" + reason,
    upload: (name, reason) => "无法上传文件 " + name + "：" + reason,
  },
};

export function formatChannelFileFailure(language, kind, name, result, context = {}) {
  const copy = text[language] ?? text.en;
  const code = result?.fileErrorCode;
  const reason = (kind === "rename" || kind === "delete") && Number.isSafeInteger(code)
    ? String(code)
    : copy[detailByCode[code]] || copy[result?.fileError] || copy.unavailable;
  return copy[kind](name, context.reason ?? reason, context);
}

export function setupChannelFileNotices(icon) {
  const channels = new Map();
  const overlay = document.createElement("div");
  overlay.className = "channel-file-notices";
  overlay.setAttribute("aria-live", "polite");
  overlay.hidden = true;
  let displayed;
  let timer;
  let copy = text.en;
  let swipe;

  function prune(channel, now = Date.now()) {
    const entries = (channels.get(channel) || []).filter(entry => !entry.expires || entry.expires > now);
    if (entries.length) channels.set(channel, entries);
    else channels.delete(channel);
    return entries;
  }

  function control(label, glyph, dismiss) {
    const button = document.createElement("button");
    button.type = "button";
    button.title = label;
    button.setAttribute("aria-label", label);
    button.append(icon(glyph));
    button.addEventListener("click", dismiss);
    return button;
  }

  function dismiss(entriesToRemove) {
    const remaining = prune(displayed).filter(entry => !entriesToRemove.includes(entry));
    if (remaining.length) channels.set(displayed, remaining);
    else channels.delete(displayed);
    render();
  }

  overlay.addEventListener("pointerdown", event => {
    if (event.isPrimary && event.button === 0) swipe = { id: event.pointerId, y: event.clientY };
  });
  window.addEventListener("pointerup", event => {
    if (swipe?.id !== event.pointerId) return;
    const travel = event.clientY - swipe.y;
    swipe = undefined;
    if (travel <= -25) dismiss(prune(displayed).slice(0, VISIBLE_LIMIT));
  });
  window.addEventListener("pointercancel", event => {
    if (swipe?.id === event.pointerId) swipe = undefined;
  });

  function render() {
    clearTimeout(timer);
    const now = Date.now();
    const entries = prune(displayed, now);
    const visible = entries.slice(0, VISIBLE_LIMIT);
    overlay.hidden = !visible.length;
    overlay.replaceChildren();
    if (!visible.length) return;

    for (const entry of visible) {
      entry.expires ||= now + DISPLAY_DURATION;
      const card = document.createElement("div");
      card.className = "channel-file-notice";
      if (entry.count > 1) {
        const count = document.createElement("span");
        count.className = "channel-file-notice-count";
        count.textContent = entry.count + "x";
        card.append(count);
      }
      const message = document.createElement("span");
      message.className = "channel-file-notice-message";
      message.textContent = entry.message;
      card.append(message, control(copy.dismiss, "item_close", () => dismiss([entry])));
      overlay.append(card);
    }
    if (visible.length > 1) {
      const footer = document.createElement("div");
      footer.className = "channel-file-notice-footer";
      if (entries.length > visible.length) {
        const pending = document.createElement("span");
        pending.title = copy.pending;
        pending.textContent = "+ " + (entries.length - visible.length);
        footer.append(pending);
      }
      footer.append(control(copy.dismissAll, "item_collapse_all", () => dismiss(visible)));
      overlay.append(footer);
    }
    timer = setTimeout(render, Math.min(...visible.map(entry => entry.expires)) - now);
  }

  return {
    overlay,
    open(channel, language) {
      displayed = channel;
      copy = text[language] ?? text.en;
      overlay.setAttribute("aria-label", copy.label);
      render();
    },
    close() {
      displayed = undefined;
      swipe = undefined;
      render();
    },
    clear() {
      channels.clear();
      swipe = undefined;
      render();
    },
    add(channel, message) {
      const entries = prune(channel);
      const same = entries.find(entry => entry.message === message);
      if (same) {
        same.count++;
        if (same.expires && displayed === channel) same.expires = Date.now() + DISPLAY_DURATION;
      } else {
        entries.push({ message, count: 1, expires: 0 });
        channels.set(channel, entries);
      }
      if (displayed === channel) render();
    },
  };
}

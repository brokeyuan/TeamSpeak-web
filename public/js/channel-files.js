import { createFileTransferStore, TRANSFER_PAUSE } from "./file-transfers.js";
import { setupFileTransferInspector } from "./file-transfer-inspector.js";
import { createResumableDownload } from "./resumable-download.js";
import { createResumableUpload } from "./resumable-upload.js";
import { formatChannelFileFailure, setupChannelFileNotices } from "./channel-file-notices.js";
import { captureChannelUploadItems, planChannelUpload } from "./channel-upload-plan.js";

const labels = {
  en: {
    back: "Back to the server", files: "Files", folder: "New Folder", refresh: "Refresh", search: "Search files",
    name: "Name", size: "Size", date: "Date",
    loading: "Loading files…", empty: "No files or folders in this channel", submit: "Apply", passwordLabel: "Channel password",
    folderName: "Folder name", cancel: "Cancel",
    denied: "Insufficient permissions.", password: "This channel requires a valid password.",
    missing: "The file or folder is no longer available.", invalid: "Invalid file or folder name.",
    exists: "A file or folder with this name already exists.", unavailable: "File transfer is unavailable.",
    upload: "Upload",
    download: "Download", copyUrl: "Copy URL", rename: "Rename", delete: "Delete", retry: "Retry",
    downloadLocation: "Couldn't open the selected download location.",
    downloadLocationPermission: "Couldn't get write permission for the selected download location.",
    downloadDirectoryUnsupported: "This browser can't save folders to a chosen download directory.",
    warning: "Warning", confirm: "Confirm", clipboard: "Couldn't copy the file URL.",
    deleteOne: directory => "Are you sure you want to delete this " + (directory ? "folder" : "file") + "?",
    deleteMany: count => "Are you sure you want to delete " + count + " files / folders?",
    dropTitle: "Upload File", dropHint: "Drop files here to upload them.",
    dropReadFailed: "Couldn't read the dropped files or folders.",
  },
  zh: {
    back: "返回服务器", files: "浏览文件", folder: "新建文件夹", refresh: "刷新", search: "搜索文件",
    name: "名称", size: "大小", date: "日期",
    loading: "正在加载文件…", empty: "此频道中没有任何文件或文件夹", submit: "应用", passwordLabel: "频道密码",
    folderName: "文件夹名称", cancel: "取消",
    denied: "权限不足。", password: "请输入正确的频道密码。",
    missing: "文件或文件夹已不可用。", invalid: "文件或文件夹名称无效。",
    exists: "同名文件或文件夹已存在。", unavailable: "文件传输不可用。",
    upload: "上传",
    download: "下载", copyUrl: "复制 URL", rename: "重命名", delete: "删除", retry: "重试",
    downloadLocation: "无法打开所选的下载位置。",
    downloadLocationPermission: "无法获取所选下载位置的写入权限。",
    downloadDirectoryUnsupported: "此浏览器无法将文件夹保存到所选的下载位置。",
    warning: "警告", confirm: "确认", clipboard: "无法复制文件 URL。",
    deleteOne: directory => "您确定要删除此" + (directory ? "文件夹" : "文件") + "吗？",
    deleteMany: count => "您确定要删除 " + count + " 个文件/文件夹吗？",
    dropTitle: "上传文件", dropHint: "将文件拖放到此处以上传。",
    dropReadFailed: "无法读取拖入的文件或文件夹。",
  },
};

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const use = document.createElementNS(svg.namespaceURI, "use");
  svg.setAttribute("class", "ui-icon");
  svg.setAttribute("aria-hidden", "true");
  use.setAttribute("href", "/ts-icons.svg#" + name);
  svg.append(use);
  return svg;
}

export function formatChannelFileSize(size, precision = 0) {
  const units = ["bytes", "KB", "MB", "GB", "TB"];
  if (size === 0) return "0 " + units[1];
  const power = Math.floor(Math.log(size) / Math.log(1024));
  const value = +(size / 1024 ** power + Number.EPSILON).toFixed(precision);
  return value + " " + units[power];
}

export function channelFileIcon(entry) {
  if (entry.kind === "directory") return "folder";
  const dot = entry.name.lastIndexOf(".");
  const extension = dot >= 0 ? entry.name.slice(dot + 1).toLowerCase() : "";
  if (!extension) return "empty";
  if (/^(?:gif|jpe?g|bmp|png)$/.test(extension)) return "generic_file_attachment";
  return "file_text";
}

export function settleChannelDownloadResult(result, signal) {
  if (result?.paused === true) {
    return signal?.aborted && signal.reason !== TRANSFER_PAUSE
      ? { fileError: "cancelled" }
      : result;
  }
  if (result?.ok === true || result?.untracked === true) return result;
  return signal?.aborted ? { fileError: "cancelled" } : result;
}

function action(label, run, glyph) {
  const button = node("button", "channel-files-action");
  button.type = "button";
  if (glyph) {
    button.setAttribute("aria-label", label);
    button.title = label;
    button.append(icon(glyph));
  } else button.textContent = label;
  if (run) button.addEventListener("click", run);
  return button;
}

const parentOf = path => path.slice(0, path.lastIndexOf("/")) || "/";
const childOf = (path, name) => (path === "/" ? "" : path) + "/" + name;
const validName = name => name && name !== "." && name !== ".." && !/[\\/\x00-\x1f\x7f]/.test(name);
const remoteFileDrag = "application/x-teamspeak-channel-files";
const isRemoteFileDrag = event => Array.from(event.dataTransfer?.types ?? []).includes(remoteFileDrag);

function captureFileDrag(event) {
  if (!Array.from(event.dataTransfer?.types ?? []).includes("Files")) return false;
  event.preventDefault();
  event.stopPropagation();
  return true;
}

export function setupChannelFiles(api, panel) {
  const screen = panel.closest(".screen");
  const transfers = api.fileTransfers ?? createFileTransferStore();
  const notices = setupChannelFileNotices(icon);
  const uploadPreparations = new Set();
  let connection = 0;
  let view;
  let returnFocus;
  let treeMarker;

  function markTreeDrop(item) {
    if (treeMarker === item) return;
    treeMarker?.removeAttribute("data-file-tree-drop");
    treeMarker = item;
    treeMarker?.setAttribute("data-file-tree-drop", "");
  }

  function bindTreeDrop(row, item, channel) {
    row.addEventListener("dragover", event => {
      if (!isRemoteFileDrag(event)) return;
      if (!view?.canMoveToChannel(channel.id)) {
        markTreeDrop();
        return;
      }
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      markTreeDrop(item);
    });
    row.addEventListener("dragleave", event => {
      if (treeMarker === item && !row.contains(event.relatedTarget)) markTreeDrop();
    });
    row.addEventListener("drop", event => {
      if (!isRemoteFileDrag(event) || !view?.canMoveToChannel(channel.id)) return;
      event.preventDefault();
      event.stopPropagation();
      view.moveToChannel(channel, { x: event.clientX, y: event.clientY });
    });
  }

  function close() {
    if (!view) return;
    const closing = view;
    view = undefined;
    closing.dispose();
    notices.close();
    panel.hidden = true;
    panel.replaceChildren();
    delete panel.dataset.fileDrop;
    delete screen.dataset.channelFilesOpen;
    api.updateChatHeading();
    if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
    returnFocus = undefined;
  }

  panel.addEventListener("keydown", event => {
    if (event.key === "Escape" && !event.defaultPrevented) {
      event.stopPropagation();
      close();
    }
  });
  panel.addEventListener("dragover", event => view?.dragOver(event));
  panel.addEventListener("dragleave", event => {
    if (!event.relatedTarget || !panel.contains(event.relatedTarget)) delete panel.dataset.fileDrop;
  });
  panel.addEventListener("drop", event => {
    delete panel.dataset.fileDrop;
    void view?.drop(event);
  });

  function open(channel, initialPassword = "") {
    close();
    returnFocus = document.activeElement;
    const target = { kind: "channel", id: channel.id };
    const noticeConnection = connection;
    const copy = labels[api.language()] ?? labels.en;
    const locale = api.language() === "zh" ? "zh-CN" : "en";
    let path = "/";
    let requestedPath = path;
    let password = initialPassword;
    let revision = 0;
    let list = [];
    let sortKey = "name";
    let ascending = true;
    let search = "";
    let prefix = "";
    let prefixUntil = 0;
    let anchor;
    let activePopup;
    let dragNames;
    let busy = false;
    let operation;
    const selection = new Set();
    const downloadPlans = new Set();
    const waitingForPassword = new Set();
    const inspector = setupFileTransferInspector({
      store: transfers, channelId: channel.id, language: api.language(), panel,
      showWarning, closePopup,
      skipClearWarning: api.skipTransferHistoryConfirmation,
      suppressClearWarning: api.suppressTransferHistoryConfirmation,
    });
    const identity = {
      channelId: channel.id, dragOver, drop, askTransferPassword, refreshFolder,
      canMoveToChannel: cid => canDropFile() && cid !== channel.id,
      moveToChannel(destinationChannel, point) {
        const names = dragNames;
        endFileDrag();
        void mutate("move", names, path, name => childOf("/", name), { destinationChannel, point });
      },
      dispose() {
        operation?.abort();
        for (const plan of downloadPlans) plan.abort();
        endFileDrag();
        closePopup(false);
        finishPasswordPrompt();
        inspector.destroy();
      },
    };
    view = identity;
    const current = () => view === identity;
    const canUpload = () => Boolean(api.canUploadFiles?.()) && typeof api.uploadChannelFile === "function";
    const canMutate = () => api.canMutateChannelFiles?.() === true;
    const canDropFile = () => canMutate() && !busy && requestedPath === path && !!dragNames?.length;

    function endFileDrag() {
      dragNames = undefined;
      markTreeDrop();
    }

    const heading = node("h2", "", channel.name);
    heading.id = "channel-files-title";
    heading.tabIndex = -1;
    const header = node("header", "channel-files-header");
    header.append(action(copy.back, close, "navigation_back"), icon("channel"), heading, icon("mode_files"));
    const toolbar = node("div", "channel-files-toolbar");
    const location = node("nav", "channel-files-path");
    location.setAttribute("aria-label", copy.folderName);
    const searchInput = node("input", "channel-files-search");
    searchInput.type = "search";
    searchInput.hidden = true;
    searchInput.setAttribute("aria-label", copy.search);
    searchInput.placeholder = copy.search;
    searchInput.addEventListener("input", () => {
      search = searchInput.value.trim().toLocaleLowerCase(locale);
      renderRows();
    });
    const status = node("div", "channel-files-status");
    const statusMessage = node("span", "channel-files-status-message");
    const statusActions = node("span", "channel-files-status-actions");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    const editor = node("div", "channel-files-editor");
    const passwordEditor = node("div", "channel-files-editor");
    const listArea = node("div", "channel-files-list");
    listArea.tabIndex = 0;
    listArea.addEventListener("keydown", event => {
      if (event.isComposing || event.ctrlKey || event.altKey || event.metaKey || event.key.length !== 1 ||
          event.target.closest("input, textarea, [contenteditable]") || event.key === " ") return;
      const moment = performance.now();
      if (moment > prefixUntil) prefix = "";
      const key = event.key.toLocaleLowerCase(locale);
      const repeat = prefix === key;
      if (!repeat) prefix += key;
      prefixUntil = moment + 1000;
      const rows = [...listArea.querySelectorAll('tr[data-file-name] .channel-files-entry')];
      const previous = rows.indexOf(document.activeElement);
      const from = previous + Number(repeat);
      for (let offset = 0; offset < rows.length; offset++) {
        const item = rows[(Math.max(0, from) + offset) % rows.length];
        if (item.closest("tr").dataset.fileName.toLocaleLowerCase(locale).startsWith(prefix)) {
          item.focus({ preventScroll: true });
          item.scrollIntoView({ block: "nearest" });
          break;
        }
      }
    });
    const table = node("table");
    const columns = node("colgroup");
    columns.append(node("col"), node("col", "channel-files-size-column"), node("col", "channel-files-date-column"));
    table.append(columns);
    const head = table.createTHead().insertRow();
    for (const field of ["name", "size", "date"]) {
      const th = node("th");
      th.append(action(copy[field], () => {
        ascending = sortKey === field ? !ascending : true;
        sortKey = field;
        renderRows();
      }));
      head.append(th);
    }
    const body = table.createTBody();
    listArea.append(table);
    const refresh = action(copy.refresh, () => void load(path), "refresh");
    const searchAction = action(copy.search, () => {
      searchInput.hidden = !searchInput.hidden;
      if (searchInput.hidden) {
        search = "";
        searchInput.value = "";
        renderRows();
      } else searchInput.focus();
    }, "search");
    const newFolder = action(copy.folder, () => {
      promptValue(copy.folderName, "text", async value => {
        if (!validName(value)) {
          showError("invalid");
          return;
        }
        await createFolder(childOf(path, value));
      });
    }, "folder_add");
    const filePicker = node("input", "channel-files-picker");
    let pickerDestination;
    filePicker.type = "file";
    filePicker.multiple = true;
    filePicker.hidden = true;
    filePicker.addEventListener("change", () => {
      const destination = pickerDestination ?? path;
      pickerDestination = undefined;
      const files = Array.from(filePicker.files ?? []);
      filePicker.value = "";
      startUploads(files.map(file => ({ file, directories: [] })), destination);
    });
    const uploadButton = action(copy.upload, () => {
      if (canUpload() && path === requestedPath) {
        pickerDestination = path;
        filePicker.click();
      }
    }, "upload");
    uploadButton.disabled = !canUpload();
    const breadcrumbs = node("div", "channel-files-breadcrumbs");
    breadcrumbs.append(location, searchInput, newFolder);
    toolbar.append(refresh, uploadButton, filePicker);
    toolbar.append(searchAction, breadcrumbs);
    const content = node("div", "channel-files-content");
    content.append(toolbar, status, editor, listArea);
    const dropzone = node("div", "channel-files-dropzone");
    dropzone.setAttribute("aria-hidden", "true");
    const dropRegion = node("div", "channel-files-drop-region");
    const dropTitle = node("div", "channel-files-drop-title");
    dropTitle.append(icon("chat_image"), node("span", "", copy.dropTitle));
    dropRegion.append(dropTitle, node("p", "", copy.dropHint));
    dropzone.append(dropRegion);
    panel.replaceChildren(header, passwordEditor, inspector.element, content, notices.overlay, dropzone);
    panel.hidden = false;
    screen.dataset.channelFilesOpen = channel.id;
    api.updateChatHeading();
    notices.open(channel.id, api.language());
    heading.focus({ preventScroll: true });

    function notifyFailure(kind, name, result, context) {
      if (noticeConnection !== connection || result?.fileError === "cancelled") return;
      notices.add(channel.id, formatChannelFileFailure(api.language(), kind, name, result, context));
    }

    function showStatus(message) {
      status.removeAttribute("data-error");
      statusMessage.textContent = message;
      statusActions.replaceChildren();
      if (message) status.replaceChildren(statusMessage, statusActions);
      else status.replaceChildren();
    }

    function clearStatus() {
      showStatus("");
    }

    function showError(reason, retry) {
      status.dataset.error = "";
      statusMessage.textContent = copy[reason] || copy.unavailable;
      statusActions.replaceChildren();
      if (retry) {
        statusActions.append(
          action(copy.retry, () => {
            clearStatus();
            void retry();
          }),
          action(copy.cancel, clearStatus),
        );
      }
      status.replaceChildren(statusMessage, statusActions);
    }

    function promptValue(label, type, submit, { container = editor, cancel } = {}) {
      const form = node("form");
      const input = node("input");
      input.type = type;
      input.required = true;
      input.maxLength = 256;
      input.autocomplete = type === "password" ? "off" : "on";
      input.setAttribute("aria-label", label);
      input.placeholder = label;
      const apply = action(copy.submit);
      apply.type = "submit";
      form.append(input);
      form.append(action(copy.cancel, () => {
        container.replaceChildren();
        cancel?.();
      }));
      form.append(apply);
      form.addEventListener("submit", event => {
        event.preventDefault();
        const value = input.value;
        container.replaceChildren();
        void submit(value);
      });
      container.replaceChildren(form);
      input.focus();
    }

    function handleError(result, retry) {
      const reason = result.fileError || "unavailable";
      showError(reason);
      if (reason === "password") {
        password = "";
        promptValue(copy.passwordLabel, "password", async value => {
          password = value;
          await retry();
        });
      }
    }

    function renderPath() {
      location.replaceChildren();
      const root = action("/", () => void load("/"));
      setupDropTarget(root, "/");
      location.append(root);
      if (path === "/") return;
      let partial = "";
      for (const name of path.slice(1).split("/")) {
        partial += "/" + name;
        const destination = partial;
        const crumb = action(name, () => void load(destination));
        setupDropTarget(crumb, destination);
        location.append(crumb);
      }
    }

    function dragOver(event) {
      if (!captureFileDrag(event)) return;
      const allowed = canUpload() && requestedPath === path;
      event.dataTransfer.dropEffect = allowed ? "copy" : "none";
      panel.toggleAttribute("data-file-drop", allowed);
    }

    function drop(event) {
      if (!captureFileDrag(event) || !canUpload() || path !== requestedPath) return;
      try {
        const items = captureChannelUploadItems(event.dataTransfer);
        if (items.length) void queueDroppedItems(items, path);
        else showError("dropReadFailed");
      } catch {
        showError("dropReadFailed");
      }
    }

    async function createUploadDirectory(directory, signal) {
      while (!signal.aborted && noticeConnection === connection) {
        let result;
        try {
          result = await api.createChannelFolder(target, directory, password);
        } catch {
          result = { fileError: "unavailable" };
        }
        if (signal.aborted || noticeConnection !== connection) break;
        if (result?.fileError !== "password" || view?.channelId !== channel.id) return result;
        const value = await view.askTransferPassword(signal);
        if (value === undefined) break;
        password = value;
      }
      return { fileError: "cancelled" };
    }

    async function queueDroppedItems(items, destination) {
      const controller = new AbortController();
      const { signal } = controller;
      let createdDirectory = false;
      uploadPreparations.add(controller);
      try {
        const { directories, files } = await planChannelUpload(items, signal);
        const failedDirectories = new Set();
        for (const segments of directories) {
          signal.throwIfAborted();
          const directory = segments.reduce(childOf, destination);
          if (failedDirectories.has(parentOf(directory))) {
            failedDirectories.add(directory);
            continue;
          }
          const result = await createUploadDirectory(directory, signal);
          if (result?.fileError === "cancelled") return;
          if (result?.path !== directory) {
            failedDirectories.add(directory);
            notifyFailure("create", segments.at(-1), result, { reason: "" });
          } else {
            createdDirectory = true;
          }
        }
        if (!failedDirectories.size && !signal.aborted) startUploads(files, destination);
      } catch (error) {
        if (!signal.aborted && noticeConnection === connection && error?.name !== "AbortError") {
          notices.add(channel.id, copy.dropReadFailed);
        }
      } finally {
        uploadPreparations.delete(controller);
        if (createdDirectory && noticeConnection === connection && view?.channelId === channel.id) {
          view.refreshFolder(destination);
        }
      }
    }

    function finishPasswordPrompt(value) {
      if (value !== undefined) password = value;
      for (const notify of waitingForPassword) notify(value);
      passwordEditor.replaceChildren();
    }

    function askTransferPassword(signal) {
      if (signal.aborted) return Promise.resolve(undefined);
      return new Promise(resolve => {
        const notify = value => {
          waitingForPassword.delete(notify);
          signal.removeEventListener("abort", dismiss);
          if (!waitingForPassword.size) passwordEditor.replaceChildren();
          resolve(value);
        };
        const dismiss = () => notify(undefined);
        waitingForPassword.add(notify);
        signal.addEventListener("abort", dismiss, { once: true });
        if (waitingForPassword.size === 1) {
          promptValue(copy.passwordLabel, "password", finishPasswordPrompt, {
            container: passwordEditor, cancel: () => finishPasswordPrompt(),
          });
        }
      });
    }

    function refreshFolder(folder) {
      if (current() && path === folder && requestedPath === folder) void load(folder, { reconcile: true });
    }

    async function sendUpload(filePath, file, job, resumable) {
      if (!canUpload()) return { fileError: "unavailable" };
      while (!job.signal.aborted && noticeConnection === connection) {
        const result = await api.uploadChannelFile(target, filePath, password, file, job, resumable);
        if (noticeConnection !== connection) return { fileError: "cancelled" };
        if (result?.paused) return result;
        if (result?.path === filePath) {
          if (view?.channelId === channel.id) view.refreshFolder(parentOf(filePath));
          return { ok: true };
        }
        if (job.signal.aborted) break;
        if (result?.fileError !== "password" || view?.channelId !== channel.id) return result;
        const value = await view.askTransferPassword(job.signal);
        if (value === undefined) return { fileError: "cancelled" };
        password = value;
      }
      return { fileError: "cancelled" };
    }

    function startUploads(files, destination) {
      if (noticeConnection !== connection || !canUpload()) return;
      for (const { file, directories } of files) {
        const filePath = childOf(directories.reduce(childOf, destination), file.name);
        const resumable = api.canResumeChannelUploads?.()
          ? createResumableUpload(id => api.discardPausedChannelUpload(id))
          : undefined;
        transfers.enqueue({
          name: file.name, size: file.size, direction: "up", channelId: channel.id,
          dispose: resumable?.dispose,
          run: async job => {
            const result = await sendUpload(filePath, file, job, resumable);
            if (result?.fileError && !job.signal.aborted) notifyFailure("upload", file.name, result);
            return result;
          },
        });
      }
    }

    function addRow(entry, up = false) {
      const row = body.insertRow();
      row.dataset.kind = entry.kind;
      if (!up) {
        row.dataset.fileName = entry.name;
        row.toggleAttribute("data-selected", selection.has(entry.name));
      }
      const first = row.insertCell();
      const entryPath = up ? parentOf(path) : childOf(path, entry.name);
      const activate = () => entry.kind === "file" ? download(entryPath, entry) : void load(entryPath);
      const openEntry = node("button", "channel-files-entry");
      openEntry.type = "button";
      const rowIcon = up ? "folder_up" : channelFileIcon(entry);
      openEntry.append(icon(rowIcon), node("span", "", entry.name));
      const select = event => {
        if (!up) selectRow(entry.name, event);
      };
      row.addEventListener("click", event => {
        if (event.target.closest("input, form")) return;
        if (!event.detail && event.target === openEntry) {
          activate();
        } else select(event);
      });
      row.addEventListener("dblclick", event => {
        if (event.target.closest("input, form")) return;
        activate();
      });
      if (!up) {
        row.addEventListener("contextmenu", event => {
          event.preventDefault();
          event.stopPropagation();
          if (!selection.has(entry.name)) selectRow(entry.name);
          openMenu(entry, openEntry, event.clientX, event.clientY);
        });
        openEntry.addEventListener("keydown", event => {
          if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
          event.preventDefault();
          if (!selection.has(entry.name)) selectRow(entry.name);
          const rect = openEntry.getBoundingClientRect();
          openMenu(entry, openEntry, rect.left, rect.bottom);
        });
        row.draggable = canMutate();
        row.addEventListener("dragstart", event => {
          if (!event.dataTransfer || event.target.closest("input, form") || busy || requestedPath !== path) return event.preventDefault();
          if (!selection.has(entry.name)) selectRow(entry.name);
          dragNames = selectedEntries().map(item => item.name);
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData(remoteFileDrag, "");
        });
        row.addEventListener("dragend", endFileDrag);
      }
      if (entry.kind === "directory") setupDropTarget(row, entryPath);
      first.append(openEntry);
      row.insertCell().textContent = entry.kind === "file" ? formatChannelFileSize(entry.size) : "";
      const when = new Date(entry.modifiedAt);
      row.insertCell().textContent = up ? "" : when.toDateString() === new Date().toDateString()
        ? when.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
        : when.toLocaleDateString(locale);
    }

    function renderRows() {
      if (activePopup && listArea.contains(activePopup.trigger)) closePopup(false);
      body.replaceChildren();
      if (path !== "/") addRow({ name: "..", kind: "directory" }, true);
      const visible = search ? list.filter(entry => entry.name.toLocaleLowerCase(locale).includes(search)) : list;
      const empty = visible.length === 0;
      const headerCells = head.cells;
      headerCells[0].colSpan = empty ? 3 : 1;
      headerCells[1].hidden = empty;
      headerCells[2].hidden = empty;
      for (const entry of [...visible].sort((a, b) => {
        if (a.kind !== b.kind) return a.kind === "directory" ? -1 : 1;
        const value = sortKey === "size" ? a.size - b.size : sortKey === "date" ? a.modifiedAt - b.modifiedAt
          : a.name.localeCompare(b.name, locale);
        return ascending ? value : -value;
      })) addRow(entry);
      if (empty) {
        const row = body.insertRow();
        row.className = "channel-files-empty-row";
        const cell = row.insertCell();
        cell.colSpan = 3;
        const emptyState = node("div", "channel-files-empty");
        emptyState.append(icon("empty"), node("span", "", copy.empty));
        cell.append(emptyState);
      }
    }

    function selectRow(name, event) {
      const rows = [...body.querySelectorAll("[data-file-name]")];
      const names = rows.map(row => row.dataset.fileName);
      const toggle = event?.ctrlKey || event?.metaKey;
      const start = names.indexOf(anchor);
      if (event?.shiftKey && start >= 0) {
        const end = names.indexOf(name);
        if (!toggle) selection.clear();
        for (const value of names.slice(Math.min(start, end), Math.max(start, end) + 1)) selection.add(value);
      } else {
        if (!toggle) selection.clear();
        if (toggle && selection.has(name)) selection.delete(name);
        else selection.add(name);
        anchor = name;
      }
      for (const row of rows) row.toggleAttribute("data-selected", selection.has(row.dataset.fileName));
    }

    function selectedEntries() {
      const entries = new Map(list.map(entry => [entry.name, entry]));
      return Array.from(body.querySelectorAll("[data-selected]"), row => entries.get(row.dataset.fileName))
        .filter(Boolean);
    }

    function closePopup(restore = true) {
      if (!activePopup) return;
      const { element, trigger, dismiss } = activePopup;
      activePopup = undefined;
      document.removeEventListener("pointerdown", dismiss, true);
      element.remove();
      if (restore && trigger.isConnected) trigger.focus({ preventScroll: true });
    }

    function showPopup(element, trigger, x, y) {
      closePopup(false);
      const dismiss = event => {
        if (!element.contains(event.target)) closePopup(false);
      };
      activePopup = { element, trigger, dismiss };
      panel.append(element);
      const { width, height } = element.getBoundingClientRect();
      element.style.left = Math.max(4, Math.min(x, window.innerWidth - width - 4)) + "px";
      element.style.top = Math.max(4, Math.min(y, window.innerHeight - height - 4)) + "px";
      document.addEventListener("pointerdown", dismiss, true);
      element.addEventListener("keydown", event => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          closePopup();
        } else if (element.getAttribute("role") === "menu" && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
          event.preventDefault();
          const buttons = [...element.querySelectorAll("button:not(:disabled)")];
          const index = buttons.indexOf(document.activeElement);
          const step = event.key === "ArrowDown" ? 1 : -1;
          buttons[(index + step + buttons.length) % buttons.length]?.focus();
        }
      });
      (element.querySelector("button:not(:disabled)") || element).focus({ preventScroll: true });
    }

    function copyLink(entry, directory) {
      const endpoint = api.channelFileLinkTarget?.();
      if (!endpoint?.address || !endpoint.uid) return;
      let address;
      try {
        address = new URL("http://" + endpoint.address);
      } catch {
        return;
      }
      if (address.username || address.password || address.pathname !== "/" || address.search || address.hash) return;
      const parameters = new URLSearchParams({
        port: address.port || "9987", serverUID: endpoint.uid, channel: target.id,
        path: directory === "/" ? "/" : directory + "/", filename: entry.name,
        isDir: entry.kind === "directory" ? "1" : "0", size: String(entry.size),
        fileDateTime: String(Math.floor(entry.modifiedAt / 1000)),
      });
      return "ts3file://" + address.hostname + "?" + parameters;
    }

    function openMenu(entry, trigger, x, y) {
      if (requestedPath !== path) return;
      const items = selectedEntries();
      if (!items.length) return;
      const directory = path;
      const menu = node("div", "channel-files-menu");
      menu.tabIndex = -1;
      menu.setAttribute("role", "menu");
      function option(label, glyph, disabled, run) {
        const button = action(label, event => {
          closePopup();
          if (current() && path === directory && requestedPath === directory) run(event);
        });
        button.prepend(icon(glyph));
        button.disabled = disabled;
        button.setAttribute("role", "menuitem");
        menu.append(button);
        return button;
      }
      option(copy.download, "download", false, () => {
        void downloadSelection(items.map(item => ({ ...item, path: childOf(directory, item.name) })));
      });
      if (items.length === 1) {
        const url = copyLink(entry, directory);
        option(copy.copyUrl, "item_copy", !url || !navigator.clipboard, async () => {
          try {
            await navigator.clipboard.writeText(url);
          } catch {
            if (current() && path === directory) {
              showError("clipboard");
            }
          }
        });
        if (canMutate()) option(copy.rename, "item_edit", busy, () => beginRename(entry, trigger, directory));
      }
      if (canMutate()) option(copy.delete, "item_close", busy, event => {
        confirmDelete(items, trigger, directory, event.detail ? event.clientX : x, event.detail ? event.clientY : y);
      }).classList.add("is-destructive");
      showPopup(menu, trigger, x, y);
    }

    function beginRename(entry, trigger, directory) {
      const form = node("form", "channel-files-rename");
      const input = node("input");
      input.type = "text";
      input.value = entry.name;
      input.setAttribute("aria-label", copy.rename);
      form.append(trigger.firstElementChild.cloneNode(true), input);
      const row = trigger.closest("tr");
      row.draggable = false;
      let editing = true;
      trigger.replaceWith(form);
      function closeEditor(restore = true) {
        if (!editing) return;
        editing = false;
        form.replaceWith(trigger);
        row.draggable = canMutate();
        if (restore) trigger.focus({ preventScroll: true });
      }
      function commit() {
        const name = input.value;
        if (!validName(name)) return showError("invalid");
        closeEditor();
        if (entry.name !== name) void mutate("rename", [entry.name], directory, () => childOf(directory, name));
      }
      form.addEventListener("submit", event => {
        event.preventDefault();
        commit();
      });
      form.addEventListener("keydown", event => {
        if (event.isComposing || (event.key !== "Escape" && event.key !== "Enter")) return;
        event.preventDefault();
        event.stopPropagation();
        if (event.key === "Enter") commit();
        else closeEditor();
      });
      input.addEventListener("blur", () => { if (form.isConnected) closeEditor(false); });
      input.focus();
      const extension = entry.name.lastIndexOf(".");
      input.setSelectionRange(0, extension >= 0 ? extension : entry.name.length);
    }

    function showWarning({ message, trigger, x, y, skipLabel, confirm: run }) {
      const confirmation = node("div", "channel-files-delete");
      confirmation.setAttribute("role", "alertdialog");
      confirmation.setAttribute("aria-labelledby", "channel-file-warning-title");
      confirmation.setAttribute("aria-describedby", "channel-file-warning-text");
      const heading = node("strong", "", copy.warning);
      heading.id = "channel-file-warning-title";
      const text = node("p", "", message);
      text.id = "channel-file-warning-text";
      const cancel = action(copy.cancel, () => closePopup());
      cancel.prepend(icon("item_close"));
      confirmation.append(cancel, heading, text);
      let skip;
      if (skipLabel) {
        const label = node("label", "channel-file-warning-option");
        skip = node("input");
        skip.type = "checkbox";
        label.append(node("span", "", skipLabel), skip);
        confirmation.append(label);
      }
      const confirm = action(copy.confirm, () => {
        closePopup();
        run(Boolean(skip?.checked));
      });
      confirmation.append(confirm);
      showPopup(confirmation, trigger, x, y);
    }

    function confirmDelete(entries, trigger, directory, x, y) {
      const message = entries.length === 1 ? copy.deleteOne(entries[0].kind === "directory") : copy.deleteMany(entries.length);
      showWarning({ message, trigger, x, y,
        confirm: () => void mutate("delete", entries.map(entry => entry.name), directory),
      });
    }

    function setupDropTarget(element, destination) {
      const eligible = event => isRemoteFileDrag(event) && canDropFile() && destination !== path &&
        dragNames.some(name => destination !== childOf(path, name));
      element.addEventListener("dragover", event => {
        if (!eligible(event)) return;
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = "move";
        element.setAttribute("data-remote-drop", "");
      });
      element.addEventListener("dragleave", event => {
        if (!element.contains(event.relatedTarget)) element.removeAttribute("data-remote-drop");
      });
      element.addEventListener("drop", event => {
        element.removeAttribute("data-remote-drop");
        if (!eligible(event)) return;
        event.preventDefault();
        event.stopPropagation();
        const source = path;
        const names = dragNames.filter(name => destination !== childOf(source, name));
        endFileDrag();
        void mutate("move", names, source, name => childOf(destination, name));
      });
    }

    async function mutate(kind, names, directory, destination, { destinationChannel, point } = {}) {
      if (!names?.length || !current() || busy || path !== directory || requestedPath !== directory) return;
      busy = true;
      const controller = new AbortController();
      operation = controller;
      const inFolder = () => current() && path === directory && requestedPath === directory;
      const active = () => inFolder() && !controller.signal.aborted;
      let destinationPassword = "";
      let moved = 0;
      const failures = [];
      const batch = kind === "delete" && names.length > 1 && api.canBatchDeleteChannelFiles?.();
      const additionalPaths = batch ? names.slice(1).map(name => childOf(directory, name)) : undefined;
      clearStatus();
      try {
        for (const name of batch ? names.slice(0, 1) : names) {
          if (!active()) break;
          const source = childOf(directory, name);
          const next = destination?.(name);
          const execute = () => kind === "delete"
            ? api.deleteChannelFile(target, source, password, additionalPaths)
            : api.moveChannelFile(target, source, next, password, destinationChannel?.id,
              destinationChannel ? destinationPassword : undefined);
          let result;
          try {
            result = await execute();
            if (destinationChannel) {
              while (result?.fileError === "password" && active()) {
                const replacement = await api.askMovePassword(destinationChannel, point, controller.signal);
                if (replacement === undefined || !active()) break;
                destinationPassword = replacement;
                result = await execute();
              }
            } else if (result?.fileError === "password" && active()) {
              password = "";
              const replacement = await askTransferPassword(controller.signal);
              if (replacement === undefined || !active()) break;
              result = await execute();
            }
          } catch {
            result = { fileError: "unavailable" };
          }
          if (result?.path === (next ?? source)) {
            moved += batch ? names.length : 1;
          } else {
            if (!destinationChannel || result?.fileError !== "password") {
              failures.push({ name, path: next, result });
            }
            if (destinationChannel) break;
          }
        }
        const showDestination = destinationChannel && active() && (moved === names.length || failures.length);
        if (showDestination) {
          open(destinationChannel, destinationPassword);
        }
        if (failures.length) {
          if (kind === "delete") {
            const first = failures[0];
            notifyFailure(kind, names[0], first.result, { count: names.length });
            if (batch) return;
          } else {
            for (const failure of failures) notifyFailure(kind, failure.name, failure.result, { path: failure.path });
          }
        }
        if (showDestination || !inFolder() || (destinationChannel && !moved && !failures.length)) return;
        await load(directory, { reconcile: true });
      } finally {
        if (operation === controller) operation = undefined;
        busy = false;
      }
    }

    async function load(destination, { reconcile = false } = {}) {
      const issued = ++revision;
      requestedPath = destination;
      if (!reconcile) {
        if (destination !== path) {
          operation?.abort();
          endFileDrag();
        }
        delete status.dataset.error;
        showStatus(copy.loading);
        editor.replaceChildren();
        closePopup(false);
      }
      let result;
      try {
        result = await api.readChannelFiles(target, destination, password);
      } catch {
        result = { fileError: "unavailable" };
      }
      if (!current() || issued !== revision) return;
      if (!result?.files || (reconcile && result.path !== destination)) {
        if (!reconcile) return handleError(result ?? {}, () => load(destination));
        if (!status.hasAttribute("data-error")) showError(result?.fileError || "unavailable");
        return;
      }
      if (!reconcile) {
        if (path !== result.path) {
          prefix = "";
          anchor = undefined;
          selection.clear();
        }
        path = result.path;
        requestedPath = path;
        renderPath();
      }
      list = result.files;
      const names = new Set(list.map(entry => entry.name));
      for (const name of selection) if (!names.has(name)) selection.delete(name);
      if (!reconcile || !status.hasAttribute("data-error")) clearStatus();
      renderRows();
    }

    function download(filename, file) {
      void downloadSelection([{ ...file, path: filename }]);
    }

    async function downloadSelection(entries) {
      const controller = new AbortController();
      const { signal } = controller;
      const hasDirectory = entries.some(item => item.kind === "directory");
      const directoryAtSelection = path;
      const present = () => current() && path === directoryAtSelection && requestedPath === path;
      downloadPlans.add(controller);
      try {
        const location = await api.chooseChannelDownloadDestination?.({
          filename: entries[0].name, hasDirectory, multiple: entries.length > 1,
        });
        signal.throwIfAborted();
        if (!location?.directory) {
          if (hasDirectory) {
            if (present()) {
              notifyFailure("download", entries[0]?.name || copy.download,
                { fileError: "downloadDirectoryUnsupported" });
              showError("downloadDirectoryUnsupported", () => downloadSelection(entries));
            }
            return;
          }
          for (const item of entries) enqueueDownload(item.path, item, location?.file);
          return;
        }
        const { planChannelDownloads, createChannelDownloadDestination } = await import("./download-location.js");
        const files = await planChannelDownloads(entries, listDownloadDirectory, signal);
        signal.throwIfAborted();
        for (const item of files) {
          const destination = createChannelDownloadDestination(location.directory, item.directories, item.name);
          enqueueDownload(item.path, item, destination);
        }
      } catch (error) {
        if (!signal.aborted && error?.name !== "AbortError" && present()) {
          const reason = error?.fileError || (error?.name === "NotAllowedError"
            ? "downloadLocationPermission"
            : "downloadLocation");
          notifyFailure("download", entries[0]?.name || copy.download, { fileError: reason });
          showError(reason, () => downloadSelection(entries));
        }
      } finally {
        downloadPlans.delete(controller);
      }
      async function listDownloadDirectory(directory) {
        while (!signal.aborted) {
          const response = await api.readChannelFiles(target, directory, password);
          signal.throwIfAborted();
          if (response?.path === directory && Array.isArray(response.files)) return response.files;
          if (response?.fileError !== "password") {
            const failure = new Error("Could not list the selected download folder");
            failure.fileError = response?.fileError || "unavailable";
            throw failure;
          }
          if (await askTransferPassword(signal) === undefined) throw new DOMException("Download cancelled", "AbortError");
        }
        signal.throwIfAborted();
      }
    }

    function enqueueDownload(filename, file, destination) {
      const resumable = destination && api.canResumeChannelDownloads?.()
        ? createResumableDownload(destination)
        : undefined;
      transfers.enqueue({
        name: file.name, size: file.size, direction: "down", channelId: channel.id,
        dispose: resumable?.dispose,
        run: async job => {
          const issued = revision;
          while (!job.signal.aborted && noticeConnection === connection) {
            let result;
            if (api.downloadChannelFile) {
              result = await api.downloadChannelFile(target, filename, password, job, destination, resumable);
            } else {
              result = await api.prepareChannelDownload(target, filename, password);
              if (result.url && !job.signal.aborted && noticeConnection === connection) {
                const link = node("a");
                link.href = result.url;
                link.download = file.name;
                link.rel = "noreferrer";
                link.click();
                return { untracked: true };
              }
            }
            if (noticeConnection !== connection) return { fileError: "cancelled" };
            result = settleChannelDownloadResult(result, job.signal);
            if (result?.fileError !== "password" || !current() || revision !== issued) {
              if (result?.fileError && !job.signal.aborted) notifyFailure("download", file.name, result);
              return result;
            }
            const value = await askTransferPassword(job.signal);
            if (value === undefined) return { fileError: "cancelled" };
          }
          return { fileError: "cancelled" };
        },
      });
    }

    async function createFolder(folderPath) {
      const issued = revision;
      const directory = parentOf(folderPath);
      if (path !== directory || requestedPath !== directory) return;
      let result;
      try {
        result = await api.createChannelFolder(target, folderPath, password);
      } catch {
        result = { fileError: "unavailable" };
      }
      if (!current() || issued !== revision) return;
      if (!result?.path) {
        if (result?.fileError === "password") return handleError(result, () => createFolder(folderPath));
        notifyFailure("create", folderPath.slice(folderPath.lastIndexOf("/") + 1), result);
        return;
      }
      await load(directory);
    }

    void load(path);
  }

  function reset() {
    close();
    connection++;
    for (const preparation of uploadPreparations) preparation.abort();
    uploadPreparations.clear();
    notices.clear();
  }

  return { open, close, reset, bindTreeDrop };
}

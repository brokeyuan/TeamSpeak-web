const copy = {
  en: {
    title: "Open Source Licenses",
    loading: "Loading the original license catalog…",
    loaded: "{count} licenses",
    filtered: "Showing {visible} of {total} licenses",
    empty: "No license entries are available.",
    noResults: "No licenses match this search.",
    error: "The license catalog could not be loaded.",
    detailHeading: "License",
    licenseLabel: "License",
    repositoryLabel: "Repository",
    unknownLicense: "Not specified",
    unknownRepository: "No repository link",
    back: "Back",
    search: "Search names, repositories, or licenses",
    documentTitle: "Open Source Licenses · TeamSpeak",
  },
  zh: {
    title: "开源许可证",
    loading: "正在读取原版许可证清单…",
    loaded: "共 {count} 个许可证",
    filtered: "显示 {visible} 个，共 {total} 个许可证",
    empty: "许可证清单为空。",
    noResults: "没有匹配的许可证。",
    error: "无法加载许可证目录。",
    detailHeading: "许可证",
    licenseLabel: "许可证",
    repositoryLabel: "存储库",
    unknownLicense: "未注明",
    unknownRepository: "无仓库链接",
    back: "返回",
    search: "搜索名称、存储库或许可证",
    documentTitle: "开源许可证 · TeamSpeak",
  },
};

const language = document.documentElement.dataset.language === "en" ? "en" : "zh";
const labels = copy[language];

const elements = {
  windowRoot: document.querySelector(".ts-license-window"),
  back: document.querySelector("[data-back]"),
  title: document.querySelector("[data-title]"),
  count: document.querySelector("[data-count]"),
  toolbar: document.querySelector("[data-catalog-toolbar]"),
  search: document.querySelector("[data-license-search]"),
  status: document.querySelector("[data-license-status]"),
  main: document.querySelector("[data-main]"),
  list: document.querySelector("[data-license-list]"),
  detail: document.querySelector("[data-license-detail]"),
  detailHeading: document.querySelector("[data-detail-heading]"),
  detailName: document.querySelector("[data-detail-name]"),
  detailRepository: document.querySelector("[data-detail-repository]"),
  detailLicense: document.querySelector("[data-detail-license]"),
  detailText: document.querySelector("[data-license-text]"),
  rowTemplate: document.querySelector("[data-license-template]"),
};

const missingNodes = Object.entries(elements)
  .filter(([, node]) => !node)
  .map(([name]) => name);

if (missingNodes.length) {
  document.body.textContent = labels.error;
  throw new Error(`Missing license page nodes: ${missingNodes.join(", ")}`);
}

let entries = [];
let filteredEntries = [];
let showingDetail = false;

function format(template, values) {
  return template.replace(/\{(\w+)\}/g, (_, key) =>
    Object.hasOwn(values, key) ? String(values[key]) : "",
  );
}

function setStatus(message) {
  elements.status.textContent = message;
}

function safeExternalUrl(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.href
      : "";
  } catch {
    return "";
  }
}

function safeIconSource(value) {
  const source = String(value || "");
  if (source.length > 2_000_000) return "";
  return /^data:image\/(?:gif|jpeg|png|webp);base64,[a-z0-9+/=\s]+$/i.test(
    source,
  )
    ? source
    : "";
}

function normalizeLicenseType(record) {
  for (const value of [record.licenses, record.licences, record.licenseUrl]) {
    if (typeof value === "string" && value.trim()) return value.trim();
    if (Array.isArray(value)) {
      const joined = value.filter((item) => typeof item === "string").join(", ");
      if (joined.trim()) return joined.trim();
    }
  }
  return labels.unknownLicense;
}

function normalizeRecord(name, record) {
  const source =
    record && typeof record === "object" && !Array.isArray(record) ? record : {};
  const repository = safeExternalUrl(source.repository);
  const licenseText =
    typeof source.licenseText === "string" && source.licenseText.trim()
      ? source.licenseText
      : "";
  return {
    name: String(name),
    icon: safeIconSource(source.icon),
    repository,
    repositoryText:
      typeof source.repository === "string" && source.repository.trim()
        ? source.repository.trim()
        : labels.unknownRepository,
    license: normalizeLicenseType(source),
    licenseText,
    searchText: [
      name,
      source.repository,
      source.licenses,
      source.licences,
      source.licenseUrl,
      source.licenseText,
    ]
      .filter((value) => typeof value === "string")
      .join("\n")
      .toLocaleLowerCase(),
  };
}

function createRow(entry) {
  const row = elements.rowTemplate.content.firstElementChild.cloneNode(true);
  const spacer = row.querySelector(".ts-about-oss-license-spacer");
  const icon = row.querySelector(".ts-about-oss-license-icon");
  const name = row.querySelector(".ts-about-oss-license-name");
  const repository = row.querySelector(".ts-about-oss-license-link");
  const license = row.querySelector(".ts-about-oss-license-kind");

  if (entry.icon) {
    icon.src = entry.icon;
    icon.hidden = false;
    spacer.hidden = true;
  } else {
    icon.removeAttribute("src");
    icon.hidden = true;
    spacer.hidden = false;
  }

  name.textContent = entry.name;
  repository.textContent = entry.repositoryText;
  license.textContent = `${labels.licenseLabel}: ${entry.license}`;
  row.setAttribute("aria-label", entry.name);
  row.addEventListener("click", () => showDetail(entry));
  return row;
}

function renderList() {
  const fragment = document.createDocumentFragment();
  filteredEntries.forEach((entry) => fragment.append(createRow(entry)));

  if (!filteredEntries.length) {
    const message = document.createElement("p");
    message.className = "ts-license-empty";
    message.textContent = entries.length ? labels.noResults : labels.empty;
    fragment.append(message);
  }

  elements.list.replaceChildren(fragment);
  elements.list.setAttribute("aria-busy", "false");
  elements.count.textContent = String(filteredEntries.length);
  setStatus(
    entries.length === filteredEntries.length
      ? format(labels.loaded, { count: entries.length })
      : format(labels.filtered, {
          visible: filteredEntries.length,
          total: entries.length,
        }),
  );
}

function applySearch() {
  const query = elements.search.value.trim().toLocaleLowerCase();
  filteredEntries = query
    ? entries.filter((entry) => entry.searchText.includes(query))
    : entries;
  elements.title.textContent = labels.title;
  elements.detail.hidden = true;
  elements.list.hidden = false;
  elements.toolbar.hidden = false;
  elements.main.scrollTop = 0;
  showingDetail = false;
  renderList();
}

function showCatalog() {
  showingDetail = false;
  elements.detail.hidden = true;
  elements.list.hidden = false;
  elements.toolbar.hidden = false;
  elements.title.textContent = labels.title;
  elements.toolbar.removeAttribute("aria-hidden");
  elements.main.scrollTop = 0;
  elements.search.focus({ preventScroll: true });
}

function showDetail(entry) {
  showingDetail = true;
  elements.title.textContent = entry.name;
  elements.detailName.textContent = entry.name;
  elements.detailLicense.textContent =
    `${labels.licenseLabel}: ${entry.license}`;
  elements.detailText.textContent =
    entry.licenseText || labels.unknownLicense;

  if (entry.repository) {
    elements.detailRepository.hidden = false;
    elements.detailRepository.textContent =
      `${labels.repositoryLabel}: ${entry.repositoryText}`;
    elements.detailRepository.href = entry.repository;
  } else {
    elements.detailRepository.hidden = false;
    elements.detailRepository.textContent =
      `${labels.repositoryLabel}: ${labels.unknownRepository}`;
    elements.detailRepository.removeAttribute("href");
  }

  elements.list.hidden = true;
  elements.detail.hidden = false;
  elements.toolbar.hidden = true;
  elements.main.scrollTop = 0;
  elements.detailHeading.focus({ preventScroll: true });
}

function showLoadError() {
  elements.list.setAttribute("aria-busy", "false");
  elements.list.replaceChildren();
  const message = document.createElement("p");
  message.className = "ts-license-empty";
  message.textContent = labels.error;
  elements.list.append(message);
  elements.count.textContent = "0";
  setStatus(labels.error);
}

async function loadCatalog() {
  setStatus(labels.loading);
  try {
    const response = await fetch("./licenses.json", {
      cache: "no-cache",
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const data = await response.json();
    if (!data || Array.isArray(data) || typeof data !== "object") {
      throw new TypeError("Invalid license catalog");
    }

    entries = Object.entries(data).map(([name, record]) =>
      normalizeRecord(name, record),
    );
    filteredEntries = entries;
    renderList();
  } catch (error) {
    console.error("Failed to load the TeamSpeak license catalog", error);
    showLoadError();
  }
}

elements.windowRoot.dataset.language = language;
document.title = labels.documentTitle;
elements.title.textContent = labels.title;
elements.count.textContent = "";
elements.back.setAttribute("aria-label", labels.back);
elements.back.title = labels.back;
elements.search.placeholder = labels.search;
elements.search.setAttribute("aria-label", labels.search);
elements.detailHeading.textContent = labels.detailHeading;
elements.detailHeading.tabIndex = -1;
elements.list.setAttribute("aria-busy", "true");

elements.search.addEventListener("input", applySearch);
elements.back.addEventListener("click", () => {
  if (showingDetail) {
    showCatalog();
    return;
  }
  if (window.history.length > 1) window.history.back();
  else window.location.assign("/");
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !showingDetail) return;
  event.preventDefault();
  showCatalog();
});

loadCatalog();

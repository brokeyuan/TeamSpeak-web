const SERVER_ICON_ENDPOINT = "/api/native/server-icon-raster";
const iconPromises = new Map();

function decodeServerIcon(payload) {
  if (typeof payload?.image !== "string" ||
      !(payload.width > 0) || !(payload.height > 0)) {
    throw new Error("native server icon response is invalid");
  }
  return {
    src: payload.image,
    width: payload.width,
    height: payload.height,
  };
}

function ensureServerIcon(name) {
  let promise = iconPromises.get(name);
  if (!promise) {
    promise = fetch(SERVER_ICON_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    }).then(response => {
      if (!response.ok) throw new Error(`native server icon HTTP ${response.status}`);
      return response.json();
    }).then(decodeServerIcon);
    iconPromises.set(name, promise);
  }
  return promise;
}

/**
 * Native server rows and server bookmarks may carry a server avatar image
 * inside the generic hex. Replace the web hex-only icon with the native 22px
 * raster when a native row with the same name is visible.
 */
export async function upgradeServerIconRasters({ enabled = false } = {}) {
  if (!enabled) return;
  const entries = [];
  const serverNames = [];
  for (const row of document.querySelectorAll(".directory-server-item")) {
    const name = row.querySelector(".directory-server-name")?.textContent?.trim();
    const icon = row.querySelector(".directory-server-open > .directory-icon");
    if (name && icon) {
      entries.push({ name, icon });
      serverNames.push(name);
    }
  }
  for (const row of document.querySelectorAll(".directory-bookmark-item.directory-server-bookmark")) {
    const name = row.querySelector(".directory-bookmark-name")?.textContent?.trim();
    const icon = row.querySelector(".directory-bookmark-open > .directory-icon");
    if (!name || !icon) continue;
    const hostLabel = name.replace(/^[a-z]+:\/\//i, "").split(":")[0].split(".")[0].toLowerCase();
    const serverName = serverNames.find(candidate => candidate.toLowerCase() === hostLabel);
    entries.push({ name: serverName || name, icon });
  }
  await Promise.all(entries.map(async ({ name, icon }) => {
    if (icon.dataset.nativeServerIconName === name) return;
    let frame;
    try {
      frame = await ensureServerIcon(name);
    } catch {
      return;
    }
    if (!icon.isConnected) return;
    let image = icon.querySelector(".directory-server-icon-raster");
    if (!image) {
      image = document.createElement("img");
      image.className = "directory-server-icon-raster";
      image.alt = "";
      image.setAttribute("aria-hidden", "true");
      icon.appendChild(image);
    }
    image.src = frame.src;
    image.style.width = `${frame.width}px`;
    image.style.height = `${frame.height}px`;
    icon.classList.add("has-native-server-icon");
    icon.dataset.nativeServerIconName = name;
  }));
  document.documentElement.dataset.nativeServerIconsReady = "1";
}

const STATUS_ENDPOINT = "/api/native/member-status-patch";
const statusPromises = new Map();

function decodeStatusPatch(payload) {
  if (typeof payload?.image !== "string" ||
      !(payload.width > 0) || !(payload.height > 0)) {
    throw new Error("native member status response is invalid");
  }
  return payload;
}

function ensureStatusPatch(name) {
  let promise = statusPromises.get(name);
  if (!promise) {
    promise = fetch(STATUS_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    }).then(response => {
      if (!response.ok) throw new Error(`native member status HTTP ${response.status}`);
      return response.json();
    }).then(decodeStatusPatch);
    statusPromises.set(name, promise);
  }
  return promise;
}

export async function upgradeMemberStatusPatch(row, { enabled, name } = {}) {
  if (!enabled || !row || !name) return;
  if (!row.matches(".tsv-active, .tsv-selected")) return;
  const status = row.querySelector(".tree-person-status-icons");
  if (!status) return;
  let patch;
  try {
    patch = await ensureStatusPatch(name);
  } catch {
    return;
  }
  if (!row.isConnected || !status.isConnected) return;
  row.querySelectorAll(":scope > .tree-member-status-patch").forEach(image => image.remove());
  const rowRect = row.getBoundingClientRect();
  const statusRect = status.getBoundingClientRect();
  const dpr = Number(patch.deviceScaleFactor) > 0 ? Number(patch.deviceScaleFactor) : (window.devicePixelRatio || 1);
  const snap = value => Math.round(value * dpr) / dpr;
  const left = snap(statusRect.left - rowRect.left - 1);
  const top = snap(statusRect.top - rowRect.top - 1);
  const image = document.createElement("img");
  image.className = "tree-member-status-patch";
  image.alt = "";
  image.setAttribute("aria-hidden", "true");
  image.src = patch.image;
  image.style.cssText = "position:absolute;pointer-events:none;z-index:8;image-rendering:pixelated;" +
    `left:${left}px;` +
    `top:${top}px;` +
    `width:${patch.width}px;height:${patch.height}px;`;
  row.append(image);
}

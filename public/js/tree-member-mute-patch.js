const MUTE_ENDPOINT = "/api/native/mute-patch";
const mutePromises = new Map();

function decodeMutePatch(payload) {
  if (typeof payload?.image !== "string" ||
      !(payload.width > 0) || !(payload.height > 0)) {
    throw new Error("native mute response is invalid");
  }
  return payload;
}

function ensureMutePatch(name) {
  let promise = mutePromises.get(name);
  if (!promise) {
    promise = fetch(MUTE_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    }).then(response => {
      if (!response.ok) throw new Error(`native mute HTTP ${response.status}`);
      return response.json();
    }).then(decodeMutePatch);
    mutePromises.set(name, promise);
  }
  return promise;
}

export async function upgradeMemberMutePatch(row, { enabled, name } = {}) {
  if (!enabled || !row || !name) return;
  if (!row.matches(".tsv-active, .tsv-selected")) return;
  const mute = row.querySelector(".mute-indicator");
  if (!mute) return;
  let patch;
  try {
    patch = await ensureMutePatch(name);
  } catch {
    return;
  }
  if (!row.isConnected || !mute.isConnected) return;
  row.querySelectorAll(":scope > .tree-member-mute-patch").forEach(image => image.remove());
  const rowRect = row.getBoundingClientRect();
  const muteRect = mute.getBoundingClientRect();
  const image = document.createElement("img");
  image.className = "tree-member-mute-patch";
  image.alt = "";
  image.setAttribute("aria-hidden", "true");
  image.src = patch.image;
  image.style.cssText = "position:absolute;pointer-events:none;z-index:9;image-rendering:pixelated;" +
    `left:${muteRect.left - rowRect.left - 2}px;` +
    `top:${muteRect.top - rowRect.top - 2}px;` +
    `width:${patch.width}px;height:${patch.height}px;`;
  row.append(image);
}

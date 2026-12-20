const NICK_ENDPOINT = "/api/native/nick-patch";
const nickPromises = new Map();

function decodeNickPatch(payload) {
  if (typeof payload?.image !== "string" ||
      !(payload.width > 0) || !(payload.height > 0)) {
    throw new Error("native nickname response is invalid");
  }
  return payload;
}

function ensureNickPatch(name) {
  let promise = nickPromises.get(name);
  if (!promise) {
    promise = fetch(NICK_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    }).then(response => {
      if (!response.ok) throw new Error(`native nickname HTTP ${response.status}`);
      return response.json();
    }).then(decodeNickPatch);
    nickPromises.set(name, promise);
  }
  return promise;
}

export async function upgradeMemberNickPatch(row, { enabled, name } = {}) {
  if (!enabled || !row || !name) return;
  if (!row.matches(".tsv-active, .tsv-selected")) return;
  const span = [...row.querySelectorAll(".tree-person-nickname")]
    .find(element => element.getBoundingClientRect().width > 0);
  if (!span) return;
  let patch;
  try {
    patch = await ensureNickPatch(name);
  } catch {
    return;
  }
  if (!row.isConnected || !span.isConnected) return;
  row.querySelectorAll(":scope > .tree-member-nick-patch").forEach(image => image.remove());
  const rowRect = row.getBoundingClientRect();
  const spanRect = span.getBoundingClientRect();
  const image = document.createElement("img");
  image.className = "tree-member-nick-patch";
  image.alt = "";
  image.setAttribute("aria-hidden", "true");
  image.src = patch.image;
  image.style.cssText = "position:absolute;pointer-events:none;z-index:5;image-rendering:pixelated;" +
    `left:${spanRect.left - rowRect.left - 2}px;` +
    `top:${spanRect.top - rowRect.top - 2}px;` +
    `width:${patch.width}px;height:${patch.height}px;`;
  row.append(image);
}

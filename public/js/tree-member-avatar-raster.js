const AVATAR_ENDPOINT = "/api/native/avatar-raster";
const avatarPromises = new Map();

function decodeAvatarFrame(payload) {
  if (typeof payload?.image !== "string" ||
      !(payload.width > 0) || !(payload.height > 0)) {
    throw new Error("native avatar response is invalid");
  }
  return {
    src: payload.image,
    width: payload.width,
    height: payload.height,
  };
}

function ensureAvatarFrame(name) {
  let promise = avatarPromises.get(name);
  if (!promise) {
    promise = fetch(AVATAR_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    }).then(response => {
      if (!response.ok) throw new Error(`native avatar HTTP ${response.status}`);
      return response.json();
    }).then(decodeAvatarFrame);
    avatarPromises.set(name, promise);
  }
  return promise;
}

export async function upgradeMemberAvatarRaster(row, { enabled, name } = {}) {
  if (!enabled || !row || !name) return;
  const image = row.querySelector("img.tree-person-avatar-image");
  const avatar = image?.closest(".tree-person-avatar");
  if (!image || !avatar) return;
  let frame;
  try {
    frame = await ensureAvatarFrame(name);
  } catch {
    return;
  }
  if (!image.isConnected) return;
  const avatarWidth = avatar.clientWidth;
  const avatarHeight = avatar.clientHeight;
  image.src = frame.src;
  image.style.width = `${frame.width}px`;
  image.style.height = `${frame.height}px`;
  image.style.left = `${(avatarWidth - frame.width) / 2}px`;
  image.style.top = `${(avatarHeight - frame.height) / 2}px`;
  image.style.objectFit = "fill";
  image.style.imageRendering = "pixelated";
  // The native 50x50 raster already contains the masked circle; keeping the
  // web mask would clip it a second time and reintroduce edge AA.
  avatar.style.setProperty("-webkit-mask", "none", "important");
  avatar.style.setProperty("mask", "none", "important");
}

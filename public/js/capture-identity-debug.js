function readActiveIdentity() {
  const raw = localStorage.getItem("tsweb_identity_store_v1");
  if (raw) {
    try {
      const store = JSON.parse(raw);
      const identities = Array.isArray(store?.identities) ? store.identities : [];
      const active = identities.find(item => item?.uuid === store?.activeUuid) ||
        identities.find(item => item?.isDefault) ||
        identities[0];
      if (typeof active?.identity === "string" && active.identity) return active.identity;
    } catch {}
  }
  return localStorage.getItem("tsweb_identity") || "";
}

globalThis.__tswebCaptureIdentity = readActiveIdentity;

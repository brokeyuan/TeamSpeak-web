export function classifyAvatarStoredFileLookupError(error) {
  if (Number(error?.code) === 2051) {
    return { missing: true, error: null };
  }
  return {
    missing: false,
    error: {
      code: error?.code ?? null,
      message: error?.message ?? String(error),
    },
  };
}

function normalizeAvatarFilePath(value) {
  return String(value ?? "").replace(/\\/g, "/").replace(/^\/+/, "");
}

export function findAvatarStoredFileEntry(rows, storedName) {
  const expected = normalizeAvatarFilePath(storedName);
  return rows.find(row => normalizeAvatarFilePath(row?.name) === expected) ?? null;
}

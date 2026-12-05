// Thin client for the admin/catalog endpoints. Cookies (session) are
// sent automatically with same-origin requests.

async function asJson(res) {
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* no body */
  }
  if (!res.ok) {
    const err = new Error(data?.error || `Ошибка запроса (${res.status})`);
    err.status = res.status;
    // 'catalog' | 'settings' | 'guide' | 'slug' on a 409: saved from elsewhere
    // since it was loaded, or (`slug`) an article already has that address.
    err.conflict = data?.conflict ?? null;
    throw err;
  }
  return data;
}

export function getAuthStatus() {
  return fetch('/api/admin/login', { method: 'GET' }).then(asJson);
}

export function login(password) {
  return fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password }),
  }).then(asJson);
}

export function logout() {
  return fetch('/api/admin/login', { method: 'DELETE' }).then(asJson);
}

export function changePassword(currentPassword, newPassword) {
  return fetch('/api/admin/change-password', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ currentPassword, newPassword }),
  }).then(asJson);
}

export function fetchCatalog() {
  return fetch('/api/catalog', { method: 'GET' }).then(asJson);
}

/**
 * Saves the whole catalog; resolves to `{ categories, revision }`.
 * `baseRevision` is the revision it was loaded at — the server answers 409 if it
 * has been saved from elsewhere since. Left out, the save is not checked.
 */
export function saveCatalog(categories, baseRevision) {
  return fetch('/api/catalog', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ categories, baseRevision }),
  }).then(asJson);
}

export function fetchSettings() {
  return fetch('/api/settings', { method: 'GET' }).then(asJson);
}

/** As saveCatalog, for the settings; resolves to `{ settings, revision }`. */
export function saveSettings(settings, baseRevision) {
  return fetch('/api/settings', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ settings, baseRevision }),
  }).then(asJson);
}

/** Upload an image file; resolves to { url }. */
export function uploadImage(file) {
  return fetch('/api/upload', {
    method: 'POST',
    headers: { 'content-type': file.type },
    body: file,
  }).then(asJson);
}

/**
 * Загрузка скриншота отзыва. Отличается от uploadImage одним: сервер выбросит
 * оригинал, оставив только WebP-версии. Оригиналы товарных фото хранятся ради
 * фида Meta, который требует JPEG/PNG, — отзывы ни в один фид не попадают, и
 * держать рядом с каждым ещё по мегабайту незачем.
 */
export function uploadReviewImage(file) {
  return fetch('/api/upload?original=discard', {
    method: 'POST',
    headers: { 'content-type': file.type },
    body: file,
  }).then(asJson);
}

/** Upload a video file (mp4/webm/mov, max 200 MB); resolves to { url }. */
export function uploadVideo(file) {
  return fetch('/api/upload', {
    method: 'POST',
    headers: { 'content-type': file.type },
    body: file,
  }).then(asJson);
}

/** Upload a music track (mp3/m4a/ogg, max 30 MB); resolves to { url }. */
export function uploadAudio(file) {
  // Some systems report an .mp3 with an empty type; the server needs one.
  const type = file.type || (/\.m4a$/i.test(file.name) ? 'audio/mp4' : 'audio/mpeg');
  return fetch('/api/upload', {
    method: 'POST',
    headers: { 'content-type': type },
    body: file,
  }).then(asJson);
}

/** List catalog snapshots (newest first). */
export function listVersions() {
  return fetch('/api/versions', { method: 'GET' }).then(asJson);
}

/** Restore a snapshot by id; resolves to the restored catalog. */
export function restoreVersion(id) {
  return fetch('/api/versions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id }),
  }).then(asJson);
}

/** List cart order requests (newest first). */
export function fetchOrders() {
  return fetch('/api/orders', { method: 'GET' }).then(asJson);
}

/**
 * Set an order's status and/or note — `{ status, note }`, either or both.
 * Saved on its own, not with «Сохранить». Returns `{ order }` as stored.
 */
export function updateOrder(id, patch) {
  return fetch(`/api/orders/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  }).then(asJson);
}

/**
 * What the customer did on the site before an order, from the server's access
 * log: `{ visit }`, or `{ visit: null, reason }` when the log has nothing.
 */
export function fetchOrderVisit(id) {
  return fetch(`/api/orders/${id}/visit`, { method: 'GET' }).then(asJson);
}

/**
 * Visits and reservation clicks between two days (both included) of the time
 * zone `tz`: `{ from, to, tz, clicks: [...], visits: { total, list } }`.
 */
export function fetchStats({ from, to, tz }) {
  const query = new URLSearchParams({ from, to, tz });
  return fetch(`/api/stats?${query}`, { method: 'GET' }).then(asJson);
}

/** One visit, step by step: `{ visit: { id, steps: [...], others: [...] } }`. */
export function fetchStatsVisit(id) {
  return fetch(`/api/stats/visits/${encodeURIComponent(id)}`, { method: 'GET' }).then(asJson);
}

/** Delete an order request by id. */
export function deleteOrder(id) {
  return fetch(`/api/orders/${id}`, { method: 'DELETE' }).then(asJson);
}

/** Start a full rebuild + deploy (runs on GitHub Actions, not the VPS). */
export function triggerRebuild() {
  return fetch('/api/admin/rebuild', { method: 'POST' }).then(asJson);
}

/** `{ configured, run: { status, conclusion, url, createdAt } | null }` */
export function fetchRebuildStatus() {
  return fetch('/api/admin/rebuild/status', { method: 'GET' }).then(asJson);
}

/** Every «Guías» article, drafts included (the admin is signed in): `{ guides }`. */
export function fetchGuides() {
  return fetch('/api/guides', { method: 'GET' }).then(asJson);
}

/** A new article; resolves to `{ guide }` as stored. 409 `slug`: the address is taken. */
export function createGuide(guide) {
  return fetch('/api/guides', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ guide }),
  }).then(asJson);
}

/**
 * Save one article; resolves to `{ guide }` as stored. 409 `guide`: it was
 * saved from elsewhere since `baseRevision` — left out, the save is not checked.
 */
export function saveGuide(id, guide, baseRevision) {
  return fetch(`/api/guides/${id}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ guide, baseRevision }),
  }).then(asJson);
}

/** The order of the articles, as ids; resolves to `{ guides }`. */
export function reorderGuides(ids) {
  return fetch('/api/guides/order', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ids }),
  }).then(asJson);
}

/** Delete an article for good. */
export function deleteGuide(id) {
  return fetch(`/api/guides/${id}`, { method: 'DELETE' }).then(asJson);
}

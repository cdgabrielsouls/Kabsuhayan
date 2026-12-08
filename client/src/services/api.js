const API_URL = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "");
const AUTH_STORAGE_KEYS = ["kabsuhayan-token", "kabsuhayan-user"];

function getStoredAuthValue(key) {
  return sessionStorage.getItem(key) || localStorage.getItem(key);
}

export function getAuthToken() {
  return getStoredAuthValue("kabsuhayan-token");
}

async function request(path, options = {}) {
  const token = getAuthToken();
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = data.skipped?.[0]?.message;
    throw new Error([data.message, detail].filter(Boolean).join(" ") || "The request could not be completed. Please try again.");
  }
  return data;
}

function withId(product) {
  return { ...product, id: product._id || product.id };
}

export async function getProducts() {
  const products = await request("/products");
  return products.map(withId);
}

export async function getSellerListings(sellerId) {
  const products = await request(`/products/seller/${encodeURIComponent(sellerId)}`);
  return products.map(withId);
}

export async function getSellerReviews(sellerId) {
  return request(`/products/seller/${encodeURIComponent(sellerId)}/reviews`);
}

export async function createProduct(product) {
  return withId(await request("/products", {
    method: "POST",
    body: JSON.stringify(product),
  }));
}

export async function updateProduct(id, updates) {
  return withId(await request(`/products/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(updates),
  }));
}

export async function markProductAsSold(id) {
  return withId(
    await request(`/products/${encodeURIComponent(id)}/sold`, {
      method: "PATCH",
    })
  );
}

export async function deleteProduct(id) {
  return request(`/products/${encodeURIComponent(id)}`, { method: "DELETE" });
}

function saveAuthSession(data, rememberMe = false) {
  const storage = rememberMe ? localStorage : sessionStorage;
  const otherStorage = rememberMe ? sessionStorage : localStorage;
  AUTH_STORAGE_KEYS.forEach((key) => otherStorage.removeItem(key));
  storage.setItem("kabsuhayan-token", data.token);
  storage.setItem("kabsuhayan-user", JSON.stringify(data.user));
  return data;
}

export async function registerAccount(account) {
  const data = await request("/auth/register", {
    method: "POST",
    body: JSON.stringify(account),
  });
  return saveAuthSession(data);
}

export async function loginAccount({ rememberMe = false, ...credentials }) {
  const data = await request("/auth/login", {
    method: "POST",
    body: JSON.stringify(credentials),
  });
  return saveAuthSession(data, rememberMe);
}

export async function requestPasswordReset(email) {
  return request("/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function resetPassword(token, password) {
  return request("/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ token, password }),
  });
}

export async function resetPasswordWithCode(email, code, password) {
  return request("/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ email, code, password }),
  });
}

export function clearAuthSession() {
  sessionStorage.removeItem("kabsuhayan-token");
  sessionStorage.removeItem("kabsuhayan-user");
  sessionStorage.removeItem("kabsuhayan-demo-user");
  localStorage.removeItem("kabsuhayan-token");
  localStorage.removeItem("kabsuhayan-user");
  localStorage.removeItem("kabsuhayan-demo-user");
}

export function getStoredUser() {
  try {
    return JSON.parse(getStoredAuthValue("kabsuhayan-user") || "null");
  } catch {
    return null;
  }
}

export async function getCurrentUser() {
  const token = getAuthToken();
  if (!token) throw new Error("Please log in first.");
  return request("/auth/me", { headers: { Authorization: `Bearer ${token}` } });
}

export async function updateCurrentUser(updates) {
  const token = getAuthToken();
  if (!token) throw new Error("Please log in first.");
  return request("/auth/me", {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(updates),
  });
}

export async function getOrders() {
  return request("/orders");
}

export async function createOrders(items) {
  return request("/orders", {
    method: "POST",
    body: JSON.stringify({ items }),
  });
}

export async function updateOrder(orderId, updates) {
  return request(`/orders/${encodeURIComponent(orderId)}`, {
    method: "PATCH",
    body: JSON.stringify(updates),
  });
}

export async function deleteOrder(orderId) {
  return request(`/orders/${encodeURIComponent(orderId)}`, {
    method: "DELETE",
  });
}

export async function submitOrderReview(orderId, { rating, review }) {
  return request(`/orders/${encodeURIComponent(orderId)}/review`, {
    method: "POST",
    body: JSON.stringify({ rating, review }),
  });
}

export async function getProductReviews(productId) {
  return request(`/products/${encodeURIComponent(productId)}/reviews`);
}

export async function getAdminListings(status = "pending") {
  return request(`/admin/listings?status=${encodeURIComponent(status)}`);
}

export async function reviewAdminListing(id, moderationStatus, moderationNote = "") {
  return request(`/admin/listings/${encodeURIComponent(id)}/review`, {
    method: "PATCH",
    body: JSON.stringify({ moderationStatus, moderationNote }),
  });
}

export async function getAdminSummary() {
  return request("/admin/summary");
}

export async function getAdminUsers() {
  return request("/admin/users");
}

export async function updateAdminUserStatus(id, status) {
  return request(`/admin/users/${encodeURIComponent(id)}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export async function updateAdminUserRole(id, role) {
  return request(`/admin/users/${encodeURIComponent(id)}/role`, {
    method: "PATCH",
    body: JSON.stringify({ role }),
  });
}

export async function deleteAdminUser(id) {
  return request(`/admin/users/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function getAdminReports(status = "open") {
  return request(`/admin/reports?status=${encodeURIComponent(status)}`);
}

export async function reviewAdminReport(id, status, adminNote = "") {
  return request(`/admin/reports/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ status, adminNote }),
  });
}

export async function submitListingReport({ productId, reason, details }) {
  return request("/reports", {
    method: "POST",
    body: JSON.stringify({ productId, reason, details }),
  });
}

export async function getNotifications() {
  return request("/notifications");
}

export async function markNotificationRead(id) {
  return request(`/notifications/${encodeURIComponent(id)}/read`, { method: "PATCH" });
}

export async function markAllNotificationsRead() {
  return request("/notifications/read-all", { method: "PATCH" });
}

export async function getMessages() {
  return request("/messages");
}

export async function getMessageThread(userId, productId) {
  const params = new URLSearchParams({ with: userId, product: productId });
  return request(`/messages/thread?${params.toString()}`);
}

export async function sendMessage({ recipientId, productId, body, attachment }) {
  return request("/messages", {
    method: "POST",
    body: JSON.stringify({ recipientId, productId, body, ...(attachment ? { attachment } : {}) }),
  });
}

export async function getMessageAttachment(messageId) {
  const token = getAuthToken();
  const response = await fetch(`${API_URL}/messages/${encodeURIComponent(messageId)}/attachment`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.message || "Could not load this attachment.");
  }
  return response.blob();
}

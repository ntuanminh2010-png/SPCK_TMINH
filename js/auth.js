import { createAccount, signIn, signOut, getCurrentUser } from "./storage.js";

export async function register({ name, email, password }) {
  return createAccount({ name: name, email: email, password: password });
}

export async function login({ email, password }) {
  return signIn({ email: email, password: password });
}

export function logout() {
  signOut();
  window.location.href = "index.html";
}

export function currentUser() {
  return getCurrentUser();
}

export function requireAuthentication() {
  const user = getCurrentUser();
  if (!user) {
    window.location.href = "auth.html?mode=login&next=profile.html";
    return null;
  }
  return user;
}

export function safeReturnPath() {
  const requested = new URLSearchParams(window.location.search).get("next");
  if (requested === "profile.html" || requested === "jobs.html") return requested;
  if (requested && requested.indexOf("job-detail.html?id=") === 0) return requested;
  return "profile.html";
}

const USERS_KEY = "remotee.users.v1";
const SESSION_KEY = "remotee.session.v1";
const SEED_URL = new URL("../data/users.json", import.meta.url);
const PASSWORD_ITERATIONS = 150000;

function readJson(key, fallback) {
  const value = localStorage.getItem(key);
  if (value === null) return fallback;

  try {
    return JSON.parse(value);
  } catch (error) {
    throw new Error("Dữ liệu lưu trong trình duyệt không hợp lệ. Hãy xóa dữ liệu Remotee để thử lại.");
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    throw new Error("Không thể lưu dữ liệu. Kiểm tra dung lượng hoặc quyền lưu trữ của trình duyệt.");
  }
}

function encodeBytes(bytes) {
  return btoa(String.fromCharCode.apply(null, bytes));
}

function decodeBytes(value) {
  return Uint8Array.from(atob(value), function (character) {
    return character.charCodeAt(0);
  });
}

async function passwordHash(password, salt) {
  if (!crypto.subtle) {
    throw new Error("Xác thực cần chạy trên localhost hoặc HTTPS để bật Web Crypto.");
  }

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const result = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: decodeBytes(salt),
      iterations: PASSWORD_ITERATIONS,
      hash: "SHA-256"
    },
    key,
    256
  );
  return encodeBytes(new Uint8Array(result));
}

function toPublicUser(user) {
  return { id: user.id, name: user.name, email: user.email };
}

export async function initializeStorage() {
  const existing = localStorage.getItem(USERS_KEY);
  if (existing !== null) {
    const users = readJson(USERS_KEY, []);
    if (!Array.isArray(users)) throw new Error("Danh sách tài khoản trong trình duyệt không đúng định dạng.");
    return users;
  }

  const response = await fetch(SEED_URL);
  if (!response.ok) throw new Error("Không đọc được data/users.json. Hãy mở website qua localhost hoặc HTTPS.");

  const initialUsers = await response.json();
  if (!Array.isArray(initialUsers)) throw new Error("data/users.json cần chứa một mảng JSON.");
  writeJson(USERS_KEY, initialUsers);
  return initialUsers;
}

export function getCurrentUser() {
  return readJson(SESSION_KEY, null);
}

export async function createAccount({ name, email, password }) {
  const users = readJson(USERS_KEY, []);
  const normalizedEmail = email.trim().toLowerCase();
  if (users.some(function (user) { return user.email === normalizedEmail; })) {
    throw new Error("Email này đã được đăng ký.");
  }

  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const salt = encodeBytes(saltBytes);
  const user = {
    id: crypto.randomUUID(),
    name: name.trim(),
    email: normalizedEmail,
    passwordSalt: salt,
    passwordHash: await passwordHash(password, salt),
    createdAt: new Date().toISOString()
  };
  users.push(user);
  writeJson(USERS_KEY, users);
  const publicUser = toPublicUser(user);
  writeJson(SESSION_KEY, publicUser);
  return publicUser;
}

export async function signIn({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const users = readJson(USERS_KEY, []);
  const user = users.find(function (item) { return item.email === normalizedEmail; });
  if (!user || !user.passwordSalt || !user.passwordHash) {
    throw new Error("Email hoặc mật khẩu chưa chính xác.");
  }

  const candidate = await passwordHash(password, user.passwordSalt);
  if (candidate !== user.passwordHash) throw new Error("Email hoặc mật khẩu chưa chính xác.");

  const publicUser = toPublicUser(user);
  writeJson(SESSION_KEY, publicUser);
  return publicUser;
}

export function signOut() {
  localStorage.removeItem(SESSION_KEY);
}

export function updateCurrentUserName(name) {
  const session = getCurrentUser();
  if (!session) throw new Error("Vui lòng đăng nhập để cập nhật hồ sơ.");

  const users = readJson(USERS_KEY, []);
  const user = users.find(function (item) { return item.id === session.id; });
  if (!user) throw new Error("Không tìm thấy tài khoản hiện tại.");

  user.name = name.trim();
  writeJson(USERS_KEY, users);
  const updatedSession = toPublicUser(user);
  writeJson(SESSION_KEY, updatedSession);
  return updatedSession;
}

async function requestApplications(url, options) {
  let response;
  try {
    response = await fetch(url, options);
  } catch (error) {
    throw new Error("Không kết nối được máy chủ lưu hồ sơ. Hãy chạy `node server.js` từ thư mục dự án.");
  }

  let payload;
  try {
    payload = await response.json();
  } catch (error) {
    throw new Error("Máy chủ chưa bật API lưu hồ sơ. Hãy chạy `node server.js` thay vì máy chủ tĩnh.");
  }
  if (!response.ok) throw new Error(payload.error || "Máy chủ không thể xử lý hồ sơ ứng tuyển.");
  return payload;
}

export async function getApplications() {
  const session = getCurrentUser();
  if (!session) return [];
  const url = "/api/applications?email=" + encodeURIComponent(session.email);
  const payload = await requestApplications(url);
  if (!Array.isArray(payload.applications)) throw new Error("Máy chủ trả về danh sách hồ sơ không hợp lệ.");
  return payload.applications;
}

export async function submitApplication(job, salaryText) {
  const session = getCurrentUser();
  if (!session) throw new Error("Vui lòng đăng nhập để gửi hồ sơ ứng tuyển.");

  return requestApplications("/api/applications", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      applicant: session,
      job: {
        id: job.id,
        title: job.title,
        company: job.company,
        location: job.location,
        salaryText: salaryText || job.salaryText,
        url: job.url
      }
    })
  });
}

"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");

const ROOT = __dirname;
const APPLICATIONS_FILE = path.join(ROOT, "data", "applications.json");
const MAX_BODY_BYTES = 64 * 1024;
const PORT = Number(process.env.PORT) || 8000;
const PUBLIC_HTML_FILES = new Set([
  "auth.html",
  "index.html",
  "job-detail.html",
  "jobs.html",
  "login.html",
  "profile.html",
  "register.html",
  "trangchu.html"
]);

const CONTENT_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp"
};

let applicationWrites = Promise.resolve();

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff"
  });
  response.end(JSON.stringify(payload));
}

async function readJsonBody(request) {
  const chunks = [];
  let size = 0;
  let tooLarge = false;

  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      tooLarge = true;
    } else {
      chunks.push(chunk);
    }
  }

  if (tooLarge) throw httpError(413, "Dữ liệu hồ sơ vượt quá giới hạn cho phép.");
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch (error) {
    throw httpError(400, "Nội dung gửi lên không phải JSON hợp lệ.");
  }
}

function textField(value, label, maxLength, minLength) {
  if (typeof value !== "string") throw httpError(400, label + " không hợp lệ.");
  const cleanValue = value.trim();
  if (cleanValue.length < (minLength || 1) || cleanValue.length > maxLength) {
    throw httpError(400, label + " không hợp lệ.");
  }
  return cleanValue;
}

function normalizeApplication(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw httpError(400, "Hồ sơ ứng tuyển không hợp lệ.");
  }

  const applicant = body.applicant;
  const job = body.job;
  if (!applicant || typeof applicant !== "object" || !job || typeof job !== "object") {
    throw httpError(400, "Thiếu thông tin ứng viên hoặc việc làm.");
  }

  const email = textField(applicant.email, "Email", 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw httpError(400, "Email không hợp lệ.");

  const jobId = textField(String(job.id || ""), "Mã việc làm", 32);
  if (!/^\d+$/.test(jobId)) throw httpError(400, "Mã việc làm không hợp lệ.");

  let jobUrl;
  try {
    jobUrl = new URL(job.url);
  } catch (error) {
    throw httpError(400, "Liên kết việc làm không hợp lệ.");
  }
  if (jobUrl.protocol !== "https:" || jobUrl.hostname !== "jobicy.com") {
    throw httpError(400, "Liên kết việc làm phải thuộc Jobicy.");
  }

  const accountId = typeof applicant.id === "string" ? applicant.id.slice(0, 100) : "";

  return {
    id: crypto.randomUUID(),
    applicant: {
      id: accountId,
      name: textField(applicant.name, "Tên ứng viên", 100, 2),
      email: email
    },
    job: {
      id: jobId,
      title: textField(job.title, "Tên việc làm", 200),
      company: textField(job.company, "Tên công ty", 150),
      location: typeof job.location === "string" ? job.location.trim().slice(0, 150) : "",
      salaryText: typeof job.salaryText === "string" ? job.salaryText.trim().slice(0, 100) : "",
      url: jobUrl.href
    },
    status: "pending",
    submittedAt: new Date().toISOString()
  };
}

async function readApplications() {
  const contents = await fs.readFile(APPLICATIONS_FILE, "utf8");
  let applications;
  try {
    applications = JSON.parse(contents);
  } catch (error) {
    throw new Error("data/applications.json không chứa JSON hợp lệ.");
  }
  if (!Array.isArray(applications)) throw new Error("data/applications.json phải là một mảng JSON.");
  return applications;
}

async function writeApplications(applications) {
  const tempFile = APPLICATIONS_FILE + "." + crypto.randomUUID() + ".tmp";
  await fs.writeFile(tempFile, JSON.stringify(applications, null, 2) + "\n", {
    encoding: "utf8",
    flag: "wx"
  });
  try {
    await fs.rename(tempFile, APPLICATIONS_FILE);
  } catch (error) {
    await fs.rm(tempFile, { force: true });
    throw error;
  }
}

function updateApplications(update) {
  const task = applicationWrites.then(async function () {
    const applications = await readApplications();
    const result = update(applications);
    if (result.created) await writeApplications(applications);
    return result;
  });
  applicationWrites = task.then(function () {}, function () {});
  return task;
}

async function handleApplicationsApi(request, response, url) {
  if (request.method === "GET") {
    const email = (url.searchParams.get("email") || "").trim().toLowerCase();
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw httpError(400, "Cần cung cấp email hợp lệ để xem hồ sơ ứng tuyển.");
    }

    const applications = await readApplications();
    const matchingApplications = applications
      .filter(function (application) {
        return application.applicant && application.applicant.email === email;
      })
      .sort(function (a, b) {
        return String(b.submittedAt).localeCompare(String(a.submittedAt));
      });
    sendJson(response, 200, { applications: matchingApplications });
    return;
  }

  if (request.method !== "POST") {
    response.setHeader("Allow", "GET, POST");
    throw httpError(405, "Phương thức này không được hỗ trợ.");
  }

  const application = normalizeApplication(await readJsonBody(request));
  const result = await updateApplications(function (applications) {
    const existing = applications.find(function (item) {
      return item.applicant &&
        item.applicant.email === application.applicant.email &&
        item.job &&
        item.job.id === application.job.id &&
        item.status === "pending";
    });
    if (existing) return { application: existing, created: false };

    applications.unshift(application);
    return { application: application, created: true };
  });
  sendJson(response, result.created ? 201 : 200, result);
}

async function serveStatic(request, response, url) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.setHeader("Allow", "GET, HEAD");
    throw httpError(405, "Phương thức này không được hỗ trợ.");
  }

  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch (error) {
    throw httpError(400, "Đường dẫn không hợp lệ.");
  }
  const requestedPath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  const filePath = path.resolve(ROOT, requestedPath);
  const relativePath = path.relative(ROOT, filePath);
  if (relativePath.startsWith("..") || path.isAbsolute(relativePath)) {
    throw httpError(403, "Không được phép truy cập đường dẫn này.");
  }
  const publicPath = relativePath.split(path.sep).join("/").toLowerCase();
  const isPublicAsset = PUBLIC_HTML_FILES.has(publicPath) ||
    /^css\/[^/]+\.css$/.test(publicPath) ||
    /^js\/[^/]+\.js$/.test(publicPath) ||
    publicPath === "data/users.json";
  if (!isPublicAsset || filePath.toLowerCase() === APPLICATIONS_FILE.toLowerCase()) {
    throw httpError(404, "Không tìm thấy tệp.");
  }

  let file;
  try {
    file = await fs.readFile(filePath);
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "EISDIR") throw httpError(404, "Không tìm thấy tệp.");
    throw error;
  }

  response.writeHead(200, {
    "Cache-Control": "no-store",
    "Content-Length": file.length,
    "Content-Type": CONTENT_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream",
    "X-Content-Type-Options": "nosniff"
  });
  response.end(request.method === "HEAD" ? undefined : file);
}

async function handleRequest(request, response) {
  let url;
  try {
    url = new URL(request.url, "http://127.0.0.1");
    if (url.pathname === "/api/applications") {
      await handleApplicationsApi(request, response, url);
      return;
    }
    if (url.pathname.startsWith("/api/")) throw httpError(404, "Không tìm thấy API.");
    await serveStatic(request, response, url);
  } catch (error) {
    if (response.headersSent) {
      response.destroy();
      return;
    }
    const statusCode = error.statusCode || 500;
    if (statusCode === 500) console.error(error);
    sendJson(response, statusCode, {
      error: statusCode === 500 ? "Máy chủ không thể xử lý yêu cầu." : error.message
    });
  }
}

const server = http.createServer(function (request, response) {
  handleRequest(request, response);
});

server.listen(PORT, "127.0.0.1", function () {
  console.log("Remotee đang chạy tại http://127.0.0.1:" + PORT);
});

const API_URL = "https://jobicy.com/api/jobs";
const CACHE_KEY = "remotee.jobs.cache.v1";
const CACHE_LIFETIME = 6 * 60 * 60 * 1000;
const DEFAULT_IT_INDUSTRIES = "engineering,admin,data-science,cybersecurity,qa-testing,web-app-design";

function numberOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function parseSalaryRange(value) {
  if (!value) return { min: null, max: null };
  const numbers = String(value).match(/\d[\d,.]*(?:\s?[kK])?/g) || [];
  const parsed = numbers.slice(0, 2).map(function (item) {
    const compact = item.replace(/,/g, "").trim();
    const multiplier = /k$/i.test(compact) ? 1000 : 1;
    return Number(compact.replace(/k$/i, "")) * multiplier;
  }).filter(Number.isFinite);
  return { min: parsed[0] || null, max: parsed[1] || parsed[0] || null };
}

function cleanExternalUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : "";
  } catch (error) {
    return "";
  }
}

function guessCategory(job) {
  const text = [job.jobTitle, job.jobIndustry, job.jobTags, job.tags].flat().join(" ").toLowerCase();
  if (/design|ux|ui|product/.test(text)) return "Design";
  if (/devops|cloud|infrastructure|platform/.test(text)) return "DevOps";
  if (/frontend|front-end|react|vue|angular|javascript/.test(text)) return "Frontend";
  if (/backend|back-end|api|server|software|engineer|developer/.test(text)) return "Backend";
  return "Other";
}

function normalizeJob(job, includeDescription) {
  const salaryText = job.salaryText || job.salary || "";
  const parsedSalary = parseSalaryRange(salaryText);
  const salaryMin = numberOrNull(job.salaryMin) ?? parsedSalary.min;
  const salaryMax = numberOrNull(job.salaryMax) ?? parsedSalary.max;
  const currency = String(
    job.salaryCurrency ||
      (salaryText.match(/\b(USD|EUR|GBP|CAD|AUD)\b/i) || [])[0] ||
      "USD"
  ).toUpperCase();
  const period = String(job.salaryPeriod || "").toLowerCase();
  let annualSalaryMin = null;
  if (salaryMin !== null && currency === "USD") {
    annualSalaryMin = period.indexOf("month") >= 0 ? salaryMin * 12 :
      period.indexOf("hour") >= 0 ? salaryMin * 2080 :
        period.indexOf("year") >= 0 || !period ? salaryMin : null;
  }
  const industries = Array.isArray(job.jobIndustry) ? job.jobIndustry : [];
  const tags = Array.isArray(job.jobTags) ? job.jobTags :
    Array.isArray(job.tags) ? job.tags : industries;

  return {
    id: String(job.id || job.jobSlug || ""),
    title: String(job.jobTitle || job.title || "Vị trí IT"),
    company: String(job.companyName || job.company_name || "Công ty"),
    companyLogo: cleanExternalUrl(job.companyLogo || job.company_logo),
    location: String(job.jobGeo || job.candidate_required_location || "Từ xa"),
    level: String(job.jobLevel || job.jobLevelName || ""),
    levelSlug: String((job.jobLevelSlugs || [])[0] || ""),
    type: String((job.jobType || [])[0] || job.job_type || ""),
    typeSlug: String((job.jobTypeSlugs || [])[0] || ""),
    category: guessCategory({
      jobTitle: job.jobTitle || job.title,
      jobIndustry: industries,
      jobTags: tags
    }),
    tags: tags.map(function (tag) { return String(tag); }).slice(0, 8),
    excerpt: String(job.jobExcerpt || job.job_excerpt || job.title || ""),
    description: includeDescription ? String(job.jobDescription || job.job_description || job.jobExcerpt || "") : "",
    salaryText: salaryText ? String(salaryText) : "",
    salaryMin: salaryMin,
    salaryMax: salaryMax,
    salaryCurrency: currency,
    salaryPeriod: period,
    annualSalaryMinUsd: annualSalaryMin,
    publishedAt: String(job.pubDate || job.publication_date || ""),
    url: cleanExternalUrl(job.url || job.job_url),
    source: "Jobicy"
  };
}

function buildUrl(filters) {
  const params = new URLSearchParams({ count: "100" });
  const searchTerms = [filters.query, filters.stack]
    .filter(Boolean)
    .map(function (value) {
      return value.trim();
    })
    .filter(Boolean);
  const query = searchTerms.join(" ");
  if (query.length >= 2) params.set("tag", query.slice(0, 140));
  if (filters.geo) params.set("geo", filters.geo);
  if (filters.industry) params.set("industry", filters.industry);
  if (filters.level) params.set("level", filters.level);
  if (filters.type) params.set("type", filters.type);
  if (filters.cursor) params.set("cursor", filters.cursor);
  return API_URL + "?" + params.toString();
}

function readCache(key) {
  const raw = localStorage.getItem(CACHE_KEY);
  if (!raw) return null;

  let cache;
  try {
    cache = JSON.parse(raw);
  } catch (error) {
    localStorage.removeItem(CACHE_KEY);
    return null;
  }

  if (!cache || typeof cache !== "object") {
    localStorage.removeItem(CACHE_KEY);
    return null;
  }
  const entry = cache[key];
  if (!entry || Date.now() - entry.savedAt > (entry.lifetime || CACHE_LIFETIME)) return null;
  return entry.value;
}

function writeCache(key, value, lifetime) {
  let cache = {};
  const raw = localStorage.getItem(CACHE_KEY);
  if (raw) {
    try {
      cache = JSON.parse(raw);
    } catch (error) {
      cache = {};
    }
  }
  if (!cache || typeof cache !== "object" || Array.isArray(cache)) cache = {};
  cache[key] = { savedAt: Date.now(), lifetime: lifetime || CACHE_LIFETIME, value: value };
  const entries = Object.entries(cache).sort(function (a, b) { return b[1].savedAt - a[1].savedAt; });
  localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(entries.slice(0, 6))));
}

async function requestJobs(filters, includeDescription) {
  const url = buildUrl(filters);
  const cached = readCache(url);
  if (cached) return cached.map(function (job) {
    return includeDescription ? job : Object.assign({}, job, { description: "" });
  });

  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) {
    const retryAfter = response.headers.get("Retry-After");
    const retryMessage = response.status === 429 && retryAfter ? " Hãy thử lại sau " + retryAfter + " giây." : "";
    throw new Error("Không tải được việc làm (HTTP " + response.status + ")." + retryMessage);
  }

  const payload = await response.json();
  if (!payload || !Array.isArray(payload.jobs)) throw new Error("API việc làm trả về dữ liệu không đúng định dạng.");
  const jobs = payload.jobs
    .map(function (job) {
      return normalizeJob(job, false);
    })
    .filter(function (job) {
      return job.id && job.url;
    });
  const cacheControl = response.headers.get("Cache-Control") || "";
  const maxAge = Number((cacheControl.match(/max-age=(\d+)/i) || [])[1]);
  writeCache(url, jobs, maxAge > 0 ? Math.min(maxAge * 1000, CACHE_LIFETIME) : CACHE_LIFETIME);
  return jobs;
}

export async function getJobs(filters) {
  const query = Object.assign({}, filters || {});
  if (!Object.prototype.hasOwnProperty.call(query, "industry")) query.industry = DEFAULT_IT_INDUSTRIES;
  return requestJobs(query, false);
}

export async function getJobById(id) {
  if (!/^\d+$/.test(String(id))) throw new Error("Mã việc làm không hợp lệ.");
  const url = API_URL + "?jobId=" + encodeURIComponent(id);
  const cached = readCache(url);
  if (cached) return cached;

  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) {
    if (response.status === 404 || response.status === 410) {
      throw new Error("Việc làm này không còn tồn tại hoặc đã đóng.");
    }
    throw new Error("Không tải được chi tiết việc làm (HTTP " + response.status + ").");
  }

  const payload = await response.json();
  if (!payload || !Array.isArray(payload.jobs) || !payload.jobs[0]) throw new Error("Không tìm thấy việc làm này.");
  const job = normalizeJob(payload.jobs[0], true);
  const cacheControl = response.headers.get("Cache-Control") || "";
  const maxAge = Number((cacheControl.match(/max-age=(\d+)/i) || [])[1]);
  writeCache(url, job, maxAge > 0 ? Math.min(maxAge * 1000, CACHE_LIFETIME) : CACHE_LIFETIME);
  return job;
}

export function filterJobsLocally(jobs, filters) {
  const minSalary = Number(filters.minSalary) || 0;
  return jobs.filter(function (job) {
    const salaryMatches = !minSalary || (job.annualSalaryMinUsd !== null && job.annualSalaryMinUsd >= minSalary);
    const locationMatches = !filters.location || job.location.toLowerCase().includes(filters.location.toLowerCase());
    return salaryMatches && locationMatches;
  });
}

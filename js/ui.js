function setText(element, value) {
  if (element) element.textContent = value || "";
}

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function money(value, currency) {
  try {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: currency || "USD",
      maximumFractionDigits: 0
    }).format(value);
  } catch (error) {
    return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 }).format(value) + " " + currency;
  }
}

export function formatSalary(job) {
  if (job.salaryText) return job.salaryText;
  if (job.salaryMin === null && job.salaryMax === null) return "Lương thỏa thuận";

  const currency = job.salaryCurrency || "USD";
  const min = job.salaryMin === null ? "" : money(job.salaryMin, currency);
  const max = job.salaryMax === null ? "" : money(job.salaryMax, currency);
  let result = min && max && min !== max ? min + " – " + max : min || max;
  if (job.salaryPeriod) result += " / " + job.salaryPeriod;
  return result;
}

function createCompanyLogo(job, className) {
  const logo = document.createElement(job.companyLogo ? "img" : "span");
  logo.className = className + (job.companyLogo ? "" : " feed-company-fallback");
  if (job.companyLogo) {
    logo.src = job.companyLogo;
    logo.alt = "";
    logo.loading = "lazy";
    logo.addEventListener("error", function () {
      const fallback = createElement(
        "span",
        className + " feed-company-fallback",
        (job.company || "R").charAt(0).toUpperCase()
      );
      logo.replaceWith(fallback);
    }, { once: true });
  } else {
    logo.textContent = (job.company || "R").charAt(0).toUpperCase();
    logo.setAttribute("aria-hidden", "true");
  }
  return logo;
}

export function createJobCard(job, featured) {
  const card = createElement("article", featured ? "job-card" : "feed-job-card");
  const head = createElement("div", featured ? "job-card-top" : "feed-job-head");
  head.append(createCompanyLogo(job, featured ? "job-company-logo" : "feed-company-logo"));

  if (featured) {
    const saveButton = createElement("button", "save-job", "♡");
    saveButton.type = "button";
    saveButton.setAttribute("aria-label", "Lưu " + job.title);
    saveButton.setAttribute("aria-pressed", "false");
    saveButton.addEventListener("click", function () {
      const saved = saveButton.getAttribute("aria-pressed") === "true";
      saveButton.setAttribute("aria-pressed", String(!saved));
      saveButton.textContent = saved ? "♡" : "♥";
    });
    head.append(saveButton);
  }
  card.append(head);

  const titleRow = createElement("div", featured ? "job-title-row" : "feed-job-title");
  const title = createElement("h2");
  const titleLink = createElement("a", "", job.title);
  titleLink.href = "job-detail.html?id=" + encodeURIComponent(job.id);
  title.append(titleLink);
  const meta = createElement("p", "", job.company + " · " + job.location);
  titleRow.append(title, meta);

  if (featured && job.type) titleRow.append(createElement("span", "job-type", job.type));
  card.append(titleRow);

  const tags = createElement("div", featured ? "job-tags" : "feed-job-meta");
  const visibleTags = job.tags.length ? job.tags : [job.category, job.level].filter(Boolean);
  visibleTags.slice(0, 4).forEach(function (tag) {
    tags.append(createElement("span", "", tag));
  });
  card.append(tags);

  const footer = createElement("div", featured ? "job-card-bottom" : "feed-job-bottom");
  const salary = createElement("span", featured ? "" : "feed-salary", formatSalary(job));
  if (featured) salary.className = "";
  footer.append(salary);

  if (featured) {
    const source = document.createElement("a");
    source.className = "feed-source-link";
    source.href = job.url;
    source.target = "_blank";
    source.rel = "noopener noreferrer";
    source.textContent = "Nguồn Jobicy ↗";
    footer.append(source);
  } else {
    const source = document.createElement("a");
    source.className = "feed-source-link";
    source.href = job.url;
    source.target = "_blank";
    source.rel = "noopener noreferrer";
    source.textContent = "Xem trên Jobicy ↗";
    footer.append(source);
  }
  card.append(footer);
  return card;
}

export function renderJobList(container, jobs, options) {
  container.replaceChildren();
  if (!jobs.length) {
    container.append(
      createElement(
        "p",
        "job-list-state",
        (options && options.emptyMessage) || "Không tìm thấy việc làm phù hợp."
      )
    );
    return;
  }

  const fragment = document.createDocumentFragment();
  jobs.forEach(function (job) {
    fragment.append(createJobCard(job, options && options.featured));
  });
  container.append(fragment);
}

export function renderJobDetails(job, elements) {
  setText(elements.title, job.title);
  setText(elements.company, job.company + " · " + job.location);
  setText(elements.salary, formatSalary(job));
  setText(elements.published, job.publishedAt ? new Date(job.publishedAt).toLocaleDateString("vi-VN") : "Đang tuyển");
  setText(elements.level, job.level);
  setText(elements.type, job.type);
  setText(elements.category, job.category);
  elements.logo.replaceWith(createCompanyLogo(job, "feed-company-logo"));
  elements.applyLink.href = job.url;
  elements.applyLink.hidden = !job.url;

  const tags = elements.tags;
  tags.replaceChildren();
  job.tags.slice(0, 10).forEach(function (tag) {
    tags.append(createElement("span", "", tag));
  });

  const descriptionHtml = decodeEntities(job.description || job.excerpt);
  elements.description.replaceChildren(sanitizeDescription(descriptionHtml));
  document.title = job.title + " | Remotee";
}

function decodeEntities(value) {
  const textarea = document.createElement("textarea");
  textarea.innerHTML = value;
  return textarea.value;
}

function sanitizeDescription(html) {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  const output = document.createDocumentFragment();
  const allowed = new Set([
    "P",
    "H2",
    "H3",
    "H4",
    "UL",
    "OL",
    "LI",
    "STRONG",
    "B",
    "EM",
    "I",
    "BR",
    "A",
    "BLOCKQUOTE"
  ]);
  const blocked = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "SVG", "FORM"]);

  function copyNode(node, parent) {
    if (node.nodeType === Node.TEXT_NODE) {
      parent.append(document.createTextNode(node.textContent));
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE || blocked.has(node.tagName)) return;

    if (!allowed.has(node.tagName)) {
      Array.from(node.childNodes).forEach(function (child) { copyNode(child, parent); });
      return;
    }

    const clean = document.createElement(node.tagName.toLowerCase());
    if (node.tagName === "A") {
      const href = node.getAttribute("href");
      try {
        const url = new URL(href);
        if (url.protocol === "https:" || url.protocol === "http:") {
          clean.href = url.href;
          clean.target = "_blank";
          clean.rel = "noopener noreferrer";
        }
      } catch (error) {
        clean.removeAttribute("href");
      }
    }
    Array.from(node.childNodes).forEach(function (child) { copyNode(child, clean); });
    parent.append(clean);
  }

  Array.from(parsed.body.childNodes).forEach(function (node) { copyNode(node, output); });
  return output;
}

export function renderPagination(container, currentPage, pageCount, onChange) {
  container.replaceChildren();
  if (pageCount <= 1) return;

  const previous = createElement("button", "", "← Trước");
  previous.type = "button";
  previous.disabled = currentPage === 1;
  previous.addEventListener("click", function () { onChange(currentPage - 1); });
  container.append(previous);

  for (let page = 1; page <= pageCount; page += 1) {
    const button = createElement("button", "", String(page));
    button.type = "button";
    if (page === currentPage) button.setAttribute("aria-current", "page");
    button.addEventListener("click", function () { onChange(page); });
    container.append(button);
  }

  const next = createElement("button", "", "Sau →");
  next.type = "button";
  next.disabled = currentPage === pageCount;
  next.addEventListener("click", function () { onChange(currentPage + 1); });
  container.append(next);
}

export function showToast(message, type) {
  let region = document.querySelector(".toast-region");
  if (!region) {
    region = createElement("div", "toast-region");
    region.setAttribute("aria-live", "polite");
    document.body.append(region);
  }

  const toast = createElement("div", "toast toast-" + (type || "info"), message);
  region.append(toast);
  window.setTimeout(function () { toast.remove(); }, 5000);
}

export function showPageState(container, message, isError) {
  container.replaceChildren(createElement("p", "job-list-state" + (isError ? " error" : ""), message));
}

export function showFormMessage(element, message, type) {
  element.textContent = message;
  element.className = "notice notice-" + (type || "info");
  element.hidden = false;
}

export function hideFormMessage(element) {
  element.hidden = true;
  element.textContent = "";
}

export function renderApplications(container, applications) {
  container.replaceChildren();
  if (!applications.length) {
    container.append(createElement("p", "job-list-state", "Bạn chưa lưu việc làm đã ứng tuyển."));
    return;
  }

  applications.forEach(function (application) {
    const row = createElement("div", "profile-application");
    const info = createElement("div");
    info.append(createElement("strong", "", application.job.title));
    const submittedAt = application.submittedAt || application.appliedAt;
    const submittedDate = submittedAt ? new Date(submittedAt).toLocaleDateString("vi-VN") : "";
    info.append(createElement("small", "", application.job.company + " · Đã gửi " + submittedDate));
    const statusLabels = { local: "Lưu cục bộ" };
    const statusValue = Object.prototype.hasOwnProperty.call(statusLabels, application.status)
      ? application.status
      : "local";
    const status = createElement(
      "span",
      "application-status application-status-" + statusValue,
      statusLabels[statusValue]
    );
    const source = document.createElement("a");
    source.href = application.job.url;
    source.target = "_blank";
    source.rel = "noopener noreferrer";
    source.textContent = "Mở tin tuyển dụng ↗";
    row.append(info, status, source);
    container.append(row);
  });
}

import { getJobs, getJobById, filterJobsLocally } from "./api.js";
import {
  getApplications,
  initializeStorage,
  submitApplication,
  updateCurrentUserName
} from "./storage.js";
import {
  hideFormMessage,
  formatSalary,
  renderApplications,
  renderJobDetails,
  renderJobList,
  renderPagination,
  showFormMessage,
  showPageState,
  showToast
} from "./ui.js";
import { currentUser, login, logout, register, requireAuthentication, safeReturnPath } from "./auth.js";

const page = document.body.dataset.page;
let jobsPageItems = [];
let currentJobsPage = 1;
const pageSize = 10;

function setupNavigation() {
  const menuToggle = document.querySelector(".menu-toggle");
  const navLinks = document.querySelector(".nav-links");
  if (menuToggle && navLinks) {
    menuToggle.addEventListener("click", function () {
      const expanded = menuToggle.getAttribute("aria-expanded") === "true";
      menuToggle.setAttribute("aria-expanded", String(!expanded));
      navLinks.classList.toggle("is-open", !expanded);
    });
    navLinks.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", function () {
        menuToggle.setAttribute("aria-expanded", "false");
        navLinks.classList.remove("is-open");
      });
    });
  }

  const actions = document.querySelector("[data-user-menu]");
  let user = null;
  try {
    user = currentUser();
  } catch (error) {
    showToast(error.message, "error");
  }
  if (actions && user) {
    actions.replaceChildren();
    const profileLink = document.createElement("a");
    profileLink.className = "nav-login";
    profileLink.href = "profile.html";
    profileLink.textContent = user.name;
    const signOutButton = document.createElement("button");
    signOutButton.className = "nav-login nav-logout";
    signOutButton.type = "button";
    signOutButton.textContent = "Đăng xuất";
    signOutButton.addEventListener("click", logout);
    actions.append(profileLink, signOutButton);
  }
}

function categoryFilterMatches(job, category) {
  return !category || category === "all" || job.category === category;
}

function renderFeaturedJobs(jobs, category) {
  const container = document.querySelector("[data-job-list]");
  if (!container) return;
  const visibleJobs = jobs.filter(function (job) { return categoryFilterMatches(job, category); }).slice(0, 6);
  renderJobList(container, visibleJobs, {
    featured: true,
    emptyMessage: "Chưa tìm thấy việc làm phù hợp. Hãy xem toàn bộ danh sách."
  });
  const count = document.querySelector("[data-jobs-result]");
  if (count) count.textContent = "Đang hiển thị " + visibleJobs.length + " vị trí";
}

async function initializeHome() {
  const container = document.querySelector("[data-job-list]");
  const searchForm = document.querySelector("[data-job-search]");
  let jobs = [];
  let activeCategory = "all";

  try {
    jobs = await getJobs({});
    renderFeaturedJobs(jobs, activeCategory);
  } catch (error) {
    showPageState(container, error.message + " Vui lòng kiểm tra kết nối mạng.", true);
  }

  function applyCategory(category) {
    activeCategory = category;
    renderFeaturedJobs(jobs, activeCategory);
    document.querySelectorAll(".filter-tab").forEach(function (tab) {
      const isActive = tab.dataset.categoryFilter === category;
      tab.classList.toggle("active", isActive);
      tab.setAttribute("aria-pressed", String(isActive));
    });
  }

  document.querySelectorAll("[data-category-filter]").forEach(function (button) {
    button.addEventListener("click", function () {
      applyCategory(button.dataset.categoryFilter);
      document.querySelector("#viec-lam").scrollIntoView({ behavior: "smooth" });
    });
  });

  if (searchForm) {
    searchForm.addEventListener("submit", async function (event) {
      event.preventDefault();
      const formData = new FormData(searchForm);
      const query = String(formData.get("keyword") || "").trim();
      const location = String(formData.get("location") || "").trim();
      const geo = mapGeo(location);

      showPageState(container, "Đang tìm việc phù hợp…", false);
      try {
        const fetched = await getJobs({ query: query, geo: geo });
        jobs = filterJobsLocally(fetched, { location: geo ? "" : location });
        applyCategory("all");
      } catch (error) {
        showPageState(container, error.message + " Vui lòng thử lại sau.", true);
      }
      document.querySelector("#viec-lam").scrollIntoView({ behavior: "smooth" });
    });
  }

  document.querySelectorAll("[data-search-term]").forEach(function (button) {
    button.addEventListener("click", function () {
      if (!searchForm) return;
      searchForm.elements.keyword.value = button.dataset.searchTerm;
      searchForm.requestSubmit();
    });
  });
}

function mapGeo(location) {
  const value = location.toLowerCase();
  if (!value) return "";
  if (/anywhere|mọi nơi|toàn cầu/.test(value)) return "anywhere";
  if (/việt nam|vietnam/.test(value)) return "vietnam";
  if (/asia|châu á|apac/.test(value)) return "apac";
  if (/europe|châu âu|europa/.test(value)) return "europe";
  if (/usa|united states|hoa kỳ|mỹ|canada/.test(value)) return "usa";
  return "";
}

function getJobsFilters(form, searchForm) {
  const formData = new FormData(form);
  const searchData = searchForm ? new FormData(searchForm) : null;
  return {
    query: String((searchData && searchData.get("query")) || formData.get("query") || "").trim(),
    geo: String(formData.get("geo") || ""),
    industry: String(formData.get("industry") || ""),
    stack: String(formData.get("stack") || ""),
    level: String(formData.get("level") || ""),
    type: String(formData.get("type") || ""),
    minSalary: String(formData.get("minSalary") || ""),
    location: String(formData.get("location") || "")
  };
}

function renderJobsPage(jobs, pageNumber) {
  const container = document.querySelector("[data-jobs-list]");
  const pagination = document.querySelector("[data-pagination]");
  const result = document.querySelector("[data-jobs-count]");
  const pageCount = Math.max(1, Math.ceil(jobs.length / pageSize));
  currentJobsPage = Math.min(Math.max(1, pageNumber), pageCount);
  const start = (currentJobsPage - 1) * pageSize;
  renderJobList(container, jobs.slice(start, start + pageSize));
  renderPagination(pagination, currentJobsPage, pageCount, function (nextPage) {
    renderJobsPage(jobs, nextPage);
    document.querySelector("#jobs-results").scrollIntoView({ behavior: "smooth" });
  });
  if (result) result.textContent = jobs.length + " việc làm";
}

async function initializeJobsPage() {
  const form = document.querySelector("[data-jobs-filter]");
  const searchForm = document.querySelector("[data-jobs-search]");
  const container = document.querySelector("[data-jobs-list]");
  const message = document.querySelector("[data-jobs-message]");
  const reset = document.querySelector("[data-reset-filters]");
  const categoryTabs = document.querySelectorAll("[data-jobs-category]");

  async function load(filters) {
    showPageState(container, "Đang tải việc làm phù hợp…", false);
    if (message) message.hidden = true;
    try {
      const feed = await getJobs(filters);
      jobsPageItems = filterJobsLocally(feed, filters);
      renderJobsPage(jobsPageItems, 1);
    } catch (error) {
      showPageState(container, error.message, true);
      document.querySelector("[data-pagination]").replaceChildren();
    }
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    load(getJobsFilters(form, searchForm));
  });
  form.addEventListener("change", function () {
    load(getJobsFilters(form, searchForm));
  });
  if (searchForm) {
    searchForm.addEventListener("submit", function (event) {
      event.preventDefault();
      load(getJobsFilters(form, searchForm));
    });
  }
  if (reset) {
    reset.addEventListener("click", function () {
      form.reset();
      load(getJobsFilters(form, searchForm));
    });
  }
  categoryTabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
      form.elements.industry.value = tab.dataset.jobsCategory;
      load(getJobsFilters(form, searchForm));
    });
  });

  await load(getJobsFilters(form, searchForm));
}

async function initializeDetailPage() {
  const params = new URLSearchParams(window.location.search);
  const id = params.get("id");
  const state = document.querySelector("[data-detail-state]");
  const detail = document.querySelector("[data-job-detail]");
  const applicationForm = document.querySelector("[data-application-form]");
  const trackMessage = document.querySelector("[data-track-message]");

  if (!id) {
    showPageState(state, "Thiếu mã việc làm trong đường dẫn.", true);
    return;
  }

  try {
    const job = await getJobById(id);
    renderJobDetails(job, {
      title: document.querySelector("[data-detail-title]"),
      company: document.querySelector("[data-detail-company]"),
      logo: document.querySelector("[data-detail-logo]"),
      salary: document.querySelector("[data-detail-salary]"),
      published: document.querySelector("[data-detail-published]"),
      level: document.querySelector("[data-detail-level]"),
      type: document.querySelector("[data-detail-type]"),
      category: document.querySelector("[data-detail-category]"),
      tags: document.querySelector("[data-detail-tags]"),
      description: document.querySelector("[data-detail-description]"),
      applyLink: document.querySelector("[data-apply-link]")
    });
    document.querySelectorAll("[data-job-detail]").forEach(function (element) {
      element.hidden = false;
    });
    state.hidden = true;

    applicationForm.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (!applicationForm.reportValidity()) return;

      if (!currentUser()) {
        const returnPath = "job-detail.html?id=" + encodeURIComponent(job.id);
        window.location.href = "auth.html?mode=login&next=" + encodeURIComponent(returnPath);
        return;
      }

      const submitButton = applicationForm.querySelector("button[type='submit']");
      submitButton.disabled = true;
      try {
        const result = await submitApplication(job, formatSalary(job));
        showFormMessage(
          trackMessage,
          result.created
            ? "Đã lưu hồ sơ trên trình duyệt này; hồ sơ chưa được gửi tới hàng đợi duyệt chung."
            : "Hồ sơ việc làm này đã được lưu trên trình duyệt này.",
          "success"
        );
      } catch (error) {
        showFormMessage(trackMessage, error.message, "error");
      } finally {
        submitButton.disabled = false;
      }
    });
  } catch (error) {
    showPageState(state, error.message, true);
  }
}

async function initializeAuthPage() {
  const loginForm = document.querySelector("[data-login-form]");
  const registerForm = document.querySelector("[data-register-form]");
  const loginMessage = document.querySelector("[data-login-message]");
  const registerMessage = document.querySelector("[data-register-message]");
  const tabs = document.querySelectorAll("[data-auth-tab]");
  const loginView = document.querySelector("[data-auth-view='login']");
  const registerView = document.querySelector("[data-auth-view='register']");

  function setMode(mode) {
    const isRegister = mode === "register";
    loginView.hidden = isRegister;
    registerView.hidden = !isRegister;
    tabs.forEach(function (tab) {
      tab.setAttribute("aria-selected", String(tab.dataset.authTab === mode));
    });
    const url = new URL(window.location.href);
    url.searchParams.set("mode", mode);
    window.history.replaceState({}, "", url);
  }

  let storageReady = false;
  try {
    await initializeStorage();
    storageReady = true;
  } catch (error) {
    showFormMessage(loginMessage, error.message, "error");
    showFormMessage(registerMessage, error.message, "error");
  }

  setMode(new URLSearchParams(window.location.search).get("mode") === "register" ? "register" : "login");
  tabs.forEach(function (tab) {
    tab.addEventListener("click", function () { setMode(tab.dataset.authTab); });
  });

  registerForm.elements.password.addEventListener("input", function () {
    const confirm = registerForm.elements.confirmPassword;
    const passwordsMismatch = confirm.value && confirm.value !== registerForm.elements.password.value;
    confirm.setCustomValidity(passwordsMismatch ? "Mật khẩu xác nhận chưa khớp." : "");
  });
  registerForm.elements.confirmPassword.addEventListener("input", function () {
    const confirm = registerForm.elements.confirmPassword;
    const passwordsMismatch = confirm.value !== registerForm.elements.password.value;
    confirm.setCustomValidity(passwordsMismatch ? "Mật khẩu xác nhận chưa khớp." : "");
  });

  loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    hideFormMessage(loginMessage);
    if (!loginForm.reportValidity()) return;
    if (!storageReady) {
      showFormMessage(
        loginMessage,
        "Không thể khởi tạo kho tài khoản. Hãy mở website qua HTTP/HTTPS và kiểm tra data/users.json.",
        "error"
      );
      return;
    }
    try {
      await login({
        email: loginForm.elements.email.value,
        password: loginForm.elements.password.value
      });
      window.location.href = safeReturnPath();
    } catch (error) {
      showFormMessage(loginMessage, error.message, "error");
    }
  });

  registerForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    hideFormMessage(registerMessage);
    if (!registerForm.reportValidity()) return;
    if (!storageReady) {
      showFormMessage(
        registerMessage,
        "Không thể khởi tạo kho tài khoản. Hãy mở website qua HTTP/HTTPS và kiểm tra data/users.json.",
        "error"
      );
      return;
    }
    try {
      await register({
        name: registerForm.elements.name.value,
        email: registerForm.elements.email.value,
        password: registerForm.elements.password.value
      });
      window.location.href = safeReturnPath();
    } catch (error) {
      showFormMessage(registerMessage, error.message, "error");
    }
  });
}

async function initializeProfilePage() {
  const user = requireAuthentication();
  if (!user) return;

  document.querySelector("[data-profile-name]").textContent = user.name;
  document.querySelector("[data-profile-email]").textContent = user.email;
  document.querySelector("[data-profile-avatar]").textContent = user.name.trim().charAt(0).toUpperCase();
  const applicationsContainer = document.querySelector("[data-applications]");
  try {
    renderApplications(applicationsContainer, await getApplications());
  } catch (error) {
    showPageState(applicationsContainer, error.message, true);
  }

  const form = document.querySelector("[data-profile-form]");
  const message = document.querySelector("[data-profile-message]");
  form.elements.name.value = user.name;
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!form.reportValidity()) return;
    try {
      const updated = updateCurrentUserName(form.elements.name.value);
      document.querySelector("[data-profile-name]").textContent = updated.name;
      document.querySelector("[data-profile-avatar]").textContent = updated.name.trim().charAt(0).toUpperCase();
      showFormMessage(message, "Đã cập nhật tên hiển thị.", "success");
    } catch (error) {
      showFormMessage(message, error.message, "error");
    }
  });

  document.querySelectorAll("[data-sign-out]").forEach(function (button) {
    button.addEventListener("click", logout);
  });
}

setupNavigation();
if (page === "home") initializeHome();
if (page === "jobs") initializeJobsPage();
if (page === "detail") initializeDetailPage();
if (page === "auth") initializeAuthPage();
if (page === "profile") initializeProfilePage();

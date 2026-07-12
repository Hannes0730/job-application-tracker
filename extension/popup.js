(function () {
  "use strict";

  const saveButton = document.getElementById("saveJobButton");
  const copyJsonButton = document.getElementById("copyJsonButton");
  const clearLogsButton = document.getElementById("clearLogsButton");
  const logList = document.getElementById("logList");
  const resultPanel = document.getElementById("resultPanel");
  const statusText = document.getElementById("statusText");
  const loadingSpinner = document.getElementById("loadingSpinner");
  const sourcePlatformValue = document.getElementById("sourcePlatformValue");
  const titleValue = document.getElementById("titleValue");
  const companyNameValue = document.getElementById("companyNameValue");
  const locationValue = document.getElementById("locationValue");
  const workArrangementValue = document.getElementById("workArrangementValue");
  const originalUrlValue = document.getElementById("originalUrlValue");
  const descriptionRawValue = document.getElementById("descriptionRawValue");
  const logger = window.JobPostingLogger;
  const LAST_PAYLOAD_KEY = "lastExtractedJobPayload";

  const SUPPORTED_HOST_PATTERNS = [
    /(^|\.)linkedin\.com$/i,
    /(^|\.)indeed\.[a-z.]+$/i,
    /(^|\.)jobstreet\.[a-z.]+$/i,
    /(^|\.)seek\.[a-z.]+$/i,
    /(^|\.)bossjob\.(com|ph)$/i
  ];

  function setLoading(isLoading) {
    saveButton.disabled = isLoading;
    loadingSpinner.hidden = !isLoading;
    saveButton.textContent = isLoading ? "Extracting..." : "Extract Job";
  }

  function setStatus(message, type) {
    statusText.textContent = message;
    statusText.className = type ? `status ${type}` : "status";
  }

  function formatTime(timestamp) {
    try {
      return new Intl.DateTimeFormat(undefined, {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
      }).format(new Date(timestamp));
    } catch (_error) {
      return "--:--:--";
    }
  }

  function detailSummary(details) {
    if (!details || typeof details !== "object") {
      return "";
    }

    if (details.error?.message) {
      return details.error.message;
    }

    if (details.payload) {
      const payload = details.payload;
      return [
        payload.sourcePlatform,
        payload.title,
        payload.companyName,
        payload.location,
        payload.workArrangementRaw || payload.workArrangement
      ]
        .filter(Boolean)
        .join(" | ");
    }

    if (details.hostname) {
      return details.hostname;
    }

    if (details.endpoint) {
      return details.endpoint;
    }

    return "";
  }

  function renderLogs(logs) {
    const recentLogs = logs.slice(-30).reverse();

    logList.replaceChildren(
      ...recentLogs.map((entry) => {
        const item = document.createElement("li");
        const time = document.createElement("span");
        const message = document.createElement("span");
        const stage = document.createElement("span");
        const detail = document.createElement("span");

        item.className = "log-entry";
        time.className = "log-time";
        message.className = "log-message";
        stage.className = "log-stage";
        detail.className = "log-detail";

        time.textContent = formatTime(entry.timestamp);
        stage.textContent = entry.stage;
        message.append(stage, document.createTextNode(entry.message));

        const summary = detailSummary(entry.details);
        if (summary) {
          detail.textContent = summary;
          message.append(detail);
        }

        item.append(time, message);
        return item;
      })
    );
  }

  async function refreshLogs() {
    const logs = await logger.readLogs();
    renderLogs(logs);
  }

  async function logFlow(stage, message, details) {
    await logger.log(stage, message, details);
    await refreshLogs();
  }

  function displayValue(value) {
    return value || "Not found";
  }

  function renderPayload(payload) {
    sourcePlatformValue.textContent = displayValue(payload.sourcePlatform);
    titleValue.textContent = displayValue(payload.title);
    companyNameValue.textContent = displayValue(payload.companyName);
    locationValue.textContent = displayValue(payload.location);
    workArrangementValue.textContent = displayValue(payload.workArrangementRaw || payload.workArrangement);
    originalUrlValue.textContent = displayValue(payload.originalUrl);
    descriptionRawValue.textContent = payload.descriptionRaw || "No description extracted.";
    resultPanel.hidden = false;
  }

  function storeLastPayload(payload) {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [LAST_PAYLOAD_KEY]: payload }, resolve);
    });
  }

  function sendPayloadToBackend(payload) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage({ type: "SAVE_JOB", payload }, (response) => {
        const runtimeError = chrome.runtime.lastError;

        if (runtimeError) {
          reject(new Error(runtimeError.message));
          return;
        }

        if (!response?.ok) {
          reject(new Error(response?.error || "Unable to save job to backend."));
          return;
        }

        resolve(response.data);
      });
    });
  }

  function readLastPayload() {
    return new Promise((resolve) => {
      chrome.storage.local.get({ [LAST_PAYLOAD_KEY]: null }, (result) => {
        resolve(result[LAST_PAYLOAD_KEY]);
      });
    });
  }

  function getHostname(url) {
    try {
      return new URL(url).hostname;
    } catch (_error) {
      return "";
    }
  }

  function isSupportedJobBoard(url) {
    const hostname = getHostname(url);
    return SUPPORTED_HOST_PATTERNS.some((pattern) => pattern.test(hostname));
  }

  function queryActiveTab() {
    return new Promise((resolve, reject) => {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const runtimeError = chrome.runtime.lastError;

        if (runtimeError) {
          reject(new Error(runtimeError.message));
          return;
        }

        const [tab] = tabs;
        if (!tab?.id || !tab.url) {
          reject(new Error("No active browser tab was found."));
          return;
        }

        resolve(tab);
      });
    });
  }

  function injectParser(tabId) {
    return new Promise((resolve, reject) => {
      chrome.scripting.executeScript(
        {
          target: { tabId },
          files: ["parsers.js"]
        },
        () => {
          const runtimeError = chrome.runtime.lastError;

          if (runtimeError) {
            reject(new Error(runtimeError.message));
            return;
          }

          resolve();
        }
      );
    });
  }

  function extractJobPayload(tabId) {
    return new Promise((resolve, reject) => {
      chrome.scripting.executeScript(
        {
          target: { tabId },
          func: () => {
            if (!window.JobPostingParsers?.extractCurrentPage) {
              throw new Error("Parser module is unavailable on this page.");
            }

            return window.JobPostingParsers.extractCurrentPage();
          }
        },
        (results) => {
          const runtimeError = chrome.runtime.lastError;

          if (runtimeError) {
            reject(new Error(runtimeError.message));
            return;
          }

          const payload = results?.[0]?.result;
          if (!payload) {
            reject(new Error("No job details were extracted from this page."));
            return;
          }

          resolve(payload);
        }
      );
    });
  }

  async function handleSaveJob() {
    setLoading(true);
    setStatus("Reading the active tab...", "");
    await logFlow("popup:start", "Extract Job clicked");

    try {
      const tab = await queryActiveTab();
      const hostname = getHostname(tab.url);
      await logFlow("popup:tab", "Active tab resolved", { hostname, url: tab.url });

      if (!isSupportedJobBoard(tab.url)) {
        setStatus("This page is not LinkedIn, JobStreet, Indeed, or Bossjob. I will still try generic metadata.", "warning");
        await logFlow("popup:domain", "Unsupported domain; generic metadata fallback will be used", { hostname });
      } else {
        setStatus("Extracting job details from this page...", "");
        await logFlow("popup:domain", "Supported job board detected", { hostname });
      }

      await logFlow("popup:inject", "Injecting parser module", { tabId: tab.id });
      await injectLogger(tab.id);
      await injectParser(tab.id);
      await logFlow("popup:inject", "Parser module injected", { tabId: tab.id });

      const payload = await extractJobPayload(tab.id);
      await logFlow("popup:extract", "Job payload extracted", { payload });

      renderPayload(payload);
      await storeLastPayload(payload);
      await logFlow("popup:render", "Rendered extracted payload in popup", { payload });

      setStatus("Saving job to TalentPipeline...", "");
      const savedJob = await sendPayloadToBackend(payload);
      await logFlow("popup:save", "Saved extracted payload to backend", { savedJob });

      setStatus(`Saved ${payload.title || "job"} from ${payload.sourcePlatform}.`, "success");
    } catch (error) {
      await logFlow("popup:error", "Extract flow failed", { error: logger.toErrorDetails(error) });
      setStatus(error?.message || "Something went wrong while extracting this job.", "error");
    } finally {
      setLoading(false);
    }
  }

  function injectLogger(tabId) {
    return new Promise((resolve, reject) => {
      chrome.scripting.executeScript(
        {
          target: { tabId },
          files: ["logger.js"]
        },
        () => {
          const runtimeError = chrome.runtime.lastError;

          if (runtimeError) {
            reject(new Error(runtimeError.message));
            return;
          }

          resolve();
        }
      );
    });
  }

  async function handleClearLogs() {
    await logger.clear();
    await refreshLogs();
    setStatus("Flow timeline cleared.", "");
  }

  async function handleCopyJson() {
    const payload = await readLastPayload();

    if (!payload) {
      setStatus("No extracted payload to copy yet.", "warning");
      return;
    }

    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      await logFlow("popup:copy", "Copied extracted payload JSON", { payload });
      setStatus("Extracted JSON copied.", "success");
    } catch (error) {
      await logFlow("popup:copy", "Copy failed", { error: logger.toErrorDetails(error) });
      setStatus("Copy failed. Select the fields manually from the popup.", "error");
    }
  }

  async function restoreLastPayload() {
    const payload = await readLastPayload();

    if (payload) {
      renderPayload(payload);
    }
  }

  saveButton.addEventListener("click", handleSaveJob);
  copyJsonButton.addEventListener("click", handleCopyJson);
  clearLogsButton.addEventListener("click", handleClearLogs);
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === "local" && changes.jobPostingSaverLogs) {
      renderLogs(changes.jobPostingSaverLogs.newValue || []);
    }
  });
  refreshLogs();
  restoreLastPayload();
})();

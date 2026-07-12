(function (globalScope) {
  "use strict";

  const STORAGE_KEY = "jobPostingSaverLogs";
  const MAX_LOGS = 150;

  function hasStorage() {
    return Boolean(globalScope.chrome?.storage?.local);
  }

  function toErrorDetails(error) {
    return {
      name: error?.name || "Error",
      message: error?.message || String(error || "Unknown error"),
      stack: error?.stack || ""
    };
  }

  function sanitizeDetails(details) {
    if (!details || typeof details !== "object") {
      return details || {};
    }

    if (!details.payload) {
      return details;
    }

    const payload = details.payload;
    return {
      ...details,
      payload: {
        sourcePlatform: payload.sourcePlatform || "",
        title: payload.title || "",
        companyName: payload.companyName || "",
        location: payload.location || "",
        workArrangement: payload.workArrangement || "",
        workArrangementRaw: payload.workArrangementRaw || "",
        originalUrl: payload.originalUrl || "",
        descriptionLength: payload.descriptionRaw ? payload.descriptionRaw.length : 0,
        hasDescription: Boolean(payload.descriptionRaw)
      }
    };
  }

  function readLogs() {
    return new Promise((resolve) => {
      if (!hasStorage()) {
        resolve([]);
        return;
      }

      chrome.storage.local.get({ [STORAGE_KEY]: [] }, (result) => {
        resolve(Array.isArray(result[STORAGE_KEY]) ? result[STORAGE_KEY] : []);
      });
    });
  }

  function writeLogs(logs) {
    return new Promise((resolve) => {
      if (!hasStorage()) {
        resolve();
        return;
      }

      chrome.storage.local.set({ [STORAGE_KEY]: logs.slice(-MAX_LOGS) }, resolve);
    });
  }

  async function log(stage, message, details = {}) {
    const entry = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      timestamp: new Date().toISOString(),
      context: globalScope.location?.protocol === "chrome-extension:" ? "extension" : "page",
      stage,
      message,
      details: sanitizeDetails(details)
    };

    try {
      const logs = await readLogs();
      logs.push(entry);
      await writeLogs(logs);
    } catch (error) {
      console.debug("[JobPostingSaver] Failed to persist log", toErrorDetails(error));
    }

    console.debug("[JobPostingSaver]", entry);
    return entry;
  }

  async function clear() {
    await writeLogs([]);
  }

  globalScope.JobPostingLogger = {
    clear,
    log,
    readLogs,
    toErrorDetails
  };
})(typeof self !== "undefined" ? self : window);

importScripts("logger.js");

const API_ENDPOINT = "http://localhost:8000/api/v1/jobs";
const logger = self.JobPostingLogger;

async function saveJob(payload) {
  await logger.log("background:request", "Posting job payload to backend", {
    endpoint: API_ENDPOINT,
    payload
  });

  const response = await fetch(API_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const responseText = await response.text().catch(() => "");
    await logger.log("background:error", "Backend returned an error", {
      endpoint: API_ENDPOINT,
      status: response.status,
      responseText
    });
    throw new Error(responseText || `Backend request failed with HTTP ${response.status}.`);
  }

  const data = await response.json().catch(() => ({ ok: true }));
  await logger.log("background:response", "Backend save succeeded", {
    endpoint: API_ENDPOINT,
    status: response.status
  });

  return data;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "SAVE_JOB") {
    return false;
  }

  logger.log("background:message", "Received SAVE_JOB message", { payload: message.payload });

  saveJob(message.payload)
    .then((data) => {
      sendResponse({ ok: true, data });
    })
    .catch((error) => {
      logger.log("background:error", "Save request failed", { error: logger.toErrorDetails(error) });
      sendResponse({
        ok: false,
        error: error?.message || "Unable to save job to backend."
      });
    });

  return true;
});

(function () {
  "use strict";

  const UNKNOWN_VALUE = "";
  const logger = window.JobPostingLogger;

  const PLATFORM_CONFIGS = [
    {
      sourcePlatform: "LinkedIn",
      matches: /(^|\.)linkedin\.com$/i,
      sourceUrl: linkedInJobUrl,
      title: [".job-details-jobs-unified-top-card__job-title h1", ".jobs-unified-top-card__job-title h1", "h1"],
      companyName: [".job-details-jobs-unified-top-card__company-name a", ".jobs-unified-top-card__company-name", "a[href*=\"/company/\"]"],
      location: [".job-details-jobs-unified-top-card__primary-description-container .tvm__text", ".jobs-unified-top-card__bullet"],
      locationXPath: [
        "/html/body/div[6]/div[3]/div[4]/div/div/main/div/div[2]/div[2]/div/div[2]/div/div[2]/div[1]/div/div[1]/div/div[1]/div/div[3]/div/span/span[1]",
        "/html/body/div[1]/div[2]/div[2]/div[2]/main/div/div[2]/div/div[2]/div/div[2]/div/div/div/div[1]/div/div[2]/div/div[1]/p/span[1]"
      ],
      descriptionRaw: ["#job-details", ".jobs-description__content", "article"],
      descriptionXPath: ["/html/body/div[7]/div[3]/div[4]/div/div/main/div/div[2]/div[2]/div/div[2]/div/div[2]/div[1]/div/div[4]/article"]
    },
    {
      sourcePlatform: "JobStreet",
      matches: /(^|\.)(jobstreet|seek)\.[a-z.]+$/i,
      sourceUrl: jobStreetJobUrl,
      title: ["[data-automation=\"job-detail-title\"]", "[data-testid=\"job-detail-title\"]", "h1"],
      companyName: ["[data-automation=\"advertiser-name\"]", "[data-testid=\"company-name\"]", "a[href*=\"/companies/\"]"],
      location: ["[data-automation=\"job-detail-location\"]", "[data-testid=\"job-location\"]"],
      descriptionRaw: ["[data-automation=\"jobAdDetails\"]", "[data-testid=\"job-description\"]", "section"]
    },
    {
      sourcePlatform: "Indeed",
      matches: /(^|\.)indeed\.[a-z.]+$/i,
      sourceUrl: indeedJobUrl,
      title: ["[data-testid=\"jobsearch-JobInfoHeader-title\"]", ".jobsearch-JobInfoHeader-title", "h1"],
      companyName: ["[data-testid=\"inlineHeader-companyName\"]", ".jobsearch-InlineCompanyRating", "[data-company-name=\"true\"]"],
      location: ["[data-testid=\"inlineHeader-companyLocation\"]", ".inlineHeader-companyLocation", "[data-testid=\"job-location\"]", ".companyLocation", "#jobLocationText"],
      descriptionRaw: ["#jobDescriptionText", "[data-testid=\"jobDescriptionText\"]"]
    },
    {
      sourcePlatform: "Bossjob",
      matches: /(^|\.)bossjob\.(com|ph)$/i,
      title: [".job-title", "h1[class*=\"title\"]", "h1"],
      companyName: [".company-name", "a[href*=\"/company/\"]", "[class*=\"company\"]"],
      location: [".job-location", "[class*=\"location\"]", ".card-metaItem"],
      descriptionRaw: [".job-description", ".description-box", "[class*=\"detail-content\"]"]
    }
  ];

  function logParser(stage, message, details) {
    if (logger?.log) {
      logger.log(stage, message, details);
    }
  }

  function cleanText(value) {
    return String(value || "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function cleanMultilineText(value) {
    return String(value || "")
      .replace(/\r/g, "")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function firstText(selectors, multiline = false) {
    for (const selector of selectors) {
      try {
        const element = document.querySelector(selector);
        const rawValue = multiline ? element?.innerText || element?.textContent : element?.textContent;
        const value = multiline ? cleanMultilineText(rawValue) : cleanText(rawValue);

        if (value) {
          return value;
        }
      } catch (error) {
        logParser("parser:selector", "Selector failed", { selector, error: logger?.toErrorDetails?.(error) });
      }
    }

    return UNKNOWN_VALUE;
  }

  function firstXPathText(paths, multiline = false) {
    for (const path of paths || []) {
      try {
        const result = document.evaluate(path, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null);
        const element = result.singleNodeValue;
        const rawValue = multiline ? element?.textContent : element?.textContent;
        const value = multiline ? cleanMultilineText(rawValue) : cleanText(rawValue);

        if (value) {
          return value;
        }
      } catch (error) {
        logParser("parser:xpath", "XPath failed", { path, error: logger?.toErrorDetails?.(error) });
      }
    }

    return UNKNOWN_VALUE;
  }

  function metaContent(names) {
    for (const name of names) {
      try {
        const escapedName = window.CSS?.escape ? CSS.escape(name) : name.replace(/"/g, '\\"');
        const selector = `meta[property="${escapedName}"], meta[name="${escapedName}"]`;
        const value = cleanText(document.querySelector(selector)?.getAttribute("content"));

        if (value) {
          return value;
        }
      } catch (error) {
        logParser("parser:meta", "Meta selector failed", { name, error: logger?.toErrorDetails?.(error) });
      }
    }

    return UNKNOWN_VALUE;
  }

  function splitTitleAndCompany(rawTitle) {
    const title = cleanText(rawTitle);

    if (!title) {
      return { title: UNKNOWN_VALUE, companyName: UNKNOWN_VALUE };
    }

    for (const separator of [" at ", " - ", " | "]) {
      const index = title.toLowerCase().indexOf(separator);

      if (index > 0) {
        return {
          title: cleanText(title.slice(0, index)),
          companyName: cleanText(title.slice(index + separator.length))
        };
      }
    }

    return { title, companyName: UNKNOWN_VALUE };
  }

  function absoluteUrl(rawUrl) {
    const cleanedUrl = cleanText(rawUrl);

    if (!cleanedUrl || cleanedUrl === "undefined" || cleanedUrl === "null") {
      return UNKNOWN_VALUE;
    }

    try {
      const url = new URL(cleanedUrl, window.location.origin);
      url.hash = "";
      return url.toString();
    } catch (_error) {
      return UNKNOWN_VALUE;
    }
  }

  function getQueryValue(url, names) {
    for (const name of names) {
      const value = url.searchParams.get(name);

      if (value) {
        return value.trim();
      }
    }

    return UNKNOWN_VALUE;
  }

  function firstUrl(selectors) {
    for (const selector of selectors) {
      try {
        const value = document.querySelector(selector)?.getAttribute("href");
        const url = absoluteUrl(value);

        if (url) {
          return url;
        }
      } catch (error) {
        logParser("parser:url_selector", "URL selector failed", { selector, error: logger?.toErrorDetails?.(error) });
      }
    }

    return UNKNOWN_VALUE;
  }

  function firstAttribute(selectors, attributes) {
    for (const selector of selectors) {
      try {
        const element = document.querySelector(selector);

        if (!element) {
          continue;
        }

        for (const attribute of attributes) {
          const value = cleanText(element.getAttribute(attribute));

          if (value) {
            return value;
          }
        }
      } catch (error) {
        logParser("parser:attribute_selector", "Attribute selector failed", { selector, error: logger?.toErrorDetails?.(error) });
      }
    }

    return UNKNOWN_VALUE;
  }

  function firstScriptMatch(patterns) {
    for (const script of document.scripts || []) {
      const text = script.textContent || "";

      if (!text) {
        continue;
      }

      for (const pattern of patterns) {
        const match = text.match(pattern);
        const value = cleanText(match?.[1]);

        if (value) {
          return value;
        }
      }
    }

    return UNKNOWN_VALUE;
  }

  function indeedViewUrl(origin, jobKey) {
    return `${origin}/viewjob?jk=${encodeURIComponent(jobKey)}`;
  }

  function jobStreetViewUrl(origin, jobId) {
    return `${origin}/job/${encodeURIComponent(jobId)}`;
  }

  function jobStreetUrlFromHref(rawUrl) {
    const url = absoluteUrl(rawUrl);

    if (!url) {
      return UNKNOWN_VALUE;
    }

    const parsedUrl = new URL(url);
    const match = parsedUrl.pathname.match(/\/job\/(\d+)/i);

    return match ? jobStreetViewUrl(parsedUrl.origin, match[1]) : UNKNOWN_VALUE;
  }

  function canonicalUrl() {
    return (
      firstUrl(["link[rel=\"canonical\"]"]) ||
      absoluteUrl(metaContent(["og:url", "twitter:url"])) ||
      UNKNOWN_VALUE
    );
  }

  function linkedInViewUrl(jobId) {
    return `https://www.linkedin.com/jobs/view/${encodeURIComponent(jobId)}`;
  }

  function linkedInJobUrl() {
    const current = new URL(window.location.href);
    const pathMatch = current.pathname.match(/\/jobs\/view\/(\d+)/i);

    if (pathMatch) {
      return linkedInViewUrl(pathMatch[1]);
    }

    const currentJobId = getQueryValue(current, ["currentJobId"]);

    if (/^\d+$/.test(currentJobId)) {
      return linkedInViewUrl(currentJobId);
    }

    const candidateUrl = firstUrl([
      "a[href*=\"/jobs/view/\"]",
      "a[href*=\"currentJobId=\"]"
    ]);

    if (candidateUrl) {
      const candidate = new URL(candidateUrl);
      const candidatePathMatch = candidate.pathname.match(/\/jobs\/view\/(\d+)/i);
      const candidateJobId = getQueryValue(candidate, ["currentJobId"]);

      if (candidatePathMatch) {
        return linkedInViewUrl(candidatePathMatch[1]);
      }

      if (/^\d+$/.test(candidateJobId)) {
        return linkedInViewUrl(candidateJobId);
      }
    }

    const canonical = canonicalUrl();
    return canonical && !/\/undefined$/i.test(canonical) ? canonical : window.location.href;
  }

  function indeedJobUrl() {
    const current = new URL(window.location.href);
    const jobKey = getQueryValue(current, ["jk", "vjk", "currentJobId"]);

    if (jobKey) {
      return indeedViewUrl(current.origin, jobKey);
    }

    const selectedJobKey = firstAttribute(
      [
        "[aria-current=\"page\"][data-jk]",
        "[aria-selected=\"true\"][data-jk]",
        "[data-testid=\"jobsearch-JobInfoHeader-title\"] [data-jk]",
        "#jobsearch-ViewjobPaneWrapper [data-jk]",
        "#vjs-container [data-jk]",
        "[data-jk][data-hiring-event=\"false\"]",
        "[data-jk]",
        "[data-jobkey]"
      ],
      ["data-jk", "data-jobkey"]
    );

    if (selectedJobKey) {
      return indeedViewUrl(current.origin, selectedJobKey);
    }

    const candidateUrl = firstUrl([
      "a[aria-current=\"page\"][href*=\"jk=\"]",
      "a[aria-selected=\"true\"][href*=\"jk=\"]",
      "#jobsearch-ViewjobPaneWrapper a[href*=\"jk=\"]",
      "#vjs-container a[href*=\"jk=\"]",
      ".job_seen_beacon a[href*=\"jk=\"]",
      "a[href*=\"/viewjob?jk=\"]",
      "a[href*=\"/rc/clk?jk=\"]",
      "a[href*=\"jk=\"]"
    ]);

    if (candidateUrl) {
      const candidate = new URL(candidateUrl);
      const candidateJobKey = getQueryValue(candidate, ["jk", "vjk"]);

      if (candidateJobKey) {
        return indeedViewUrl(candidate.origin, candidateJobKey);
      }

      return candidateUrl;
    }

    const scriptJobKey = firstScriptMatch([
      /"jobkey"\s*:\s*"([^"]+)"/i,
      /"jobKey"\s*:\s*"([^"]+)"/i,
      /"jk"\s*:\s*"([^"]+)"/i
    ]);

    if (scriptJobKey) {
      return indeedViewUrl(current.origin, scriptJobKey);
    }

    const canonical = canonicalUrl();
    return canonical || window.location.href;
  }

  function jobStreetJobUrl() {
    const current = new URL(window.location.href);
    const currentJobUrl = jobStreetUrlFromHref(current.href);

    if (currentJobUrl) {
      return currentJobUrl;
    }

    const queryJobId = getQueryValue(current, ["jobId", "jobid", "job_id", "currentJobId"]);

    if (queryJobId) {
      return jobStreetViewUrl(current.origin, queryJobId);
    }

    const selectedJobId = firstAttribute(
      [
        "[aria-current=\"page\"][data-job-id]",
        "[aria-selected=\"true\"][data-job-id]",
        "[data-automation=\"job-detail-title\"] [data-job-id]",
        "[data-testid=\"job-detail-title\"] [data-job-id]",
        "[data-job-id]",
        "[data-jobid]"
      ],
      ["data-job-id", "data-jobid"]
    );

    if (/^\d+$/.test(selectedJobId)) {
      return jobStreetViewUrl(current.origin, selectedJobId);
    }

    const applyUrl = jobStreetUrlFromHref(firstUrl([
      "a[data-automation=\"job-detail-apply\"][href*=\"/job/\"]",
      "[data-automation=\"job-detail-apply\"][href*=\"/job/\"]"
    ]));

    if (applyUrl) {
      return applyUrl;
    }

    const candidateUrl = firstUrl([
      "a[aria-current=\"page\"][href*=\"/job/\"]",
      "a[aria-selected=\"true\"][href*=\"/job/\"]",
      "[data-automation=\"job-detail-title\"] a[href*=\"/job/\"]",
      "[data-testid=\"job-detail-title\"] a[href*=\"/job/\"]",
      "a[data-automation*=\"job\"][href*=\"/job/\"]",
      "a[href*=\"/job/\"]"
    ]);

    if (candidateUrl) {
      return jobStreetUrlFromHref(candidateUrl) || candidateUrl;
    }

    const scriptJobId = firstScriptMatch([
      /"jobId"\s*:\s*"?(\d+)"?/i,
      /"job_id"\s*:\s*"?(\d+)"?/i,
      /"id"\s*:\s*"?(\d{6,})"?\s*,\s*"title"/i
    ]);

    if (scriptJobId) {
      return jobStreetViewUrl(current.origin, scriptJobId);
    }

    const canonical = canonicalUrl();
    return /\/job\/\d+/i.test(canonical) ? canonical : window.location.href;
  }
  function openGraphFallback() {
    const ogTitle = metaContent(["og:title", "twitter:title"]);
    const inferred = splitTitleAndCompany(ogTitle || document.title);

    return {
      title: inferred.title,
      companyName: inferred.companyName,
      descriptionRaw: metaContent(["og:description", "description", "twitter:description"])
    };
  }

  function detectWorkArrangement(values) {
    const text = cleanText((Array.isArray(values) ? values : [values]).filter(Boolean).join(" "));

    if (!text) {
      return "Unknown";
    }

    if (/\b(hybrid\s+(setup|work|working|arrangement|schedule|role)|work\s+(setup|arrangement|schedule)\s*[:\-]?\s*hybrid|partly remote|partially remote|remote and onsite|remote and on[-\s]?site)\b/i.test(text)) {
      return "Hybrid";
    }

    if (/\b(WFH|work from home|remote\s+(setup|work|working|role|position|job)|work\s+(setup|arrangement|schedule)\s*[:\-]?\s*remote|home[-\s]?based|telecommute|distributed team)\b/i.test(text)) {
      return "Remote";
    }

    if (/\b(on[-\s]?site\s+(setup|work|working|role|position|job)|work\s+(setup|arrangement|schedule)\s*[:\-]?\s*on[-\s]?site|onsite|in office|in-office|office[-\s]?based|work at office|work onsite|in person|in-person|work location:\s*in person|willing to work in [a-z .,-]+)\b/i.test(text)) {
      return "Onsite";
    }

    return "Unknown";
  }

  function getGenericMetadata() {
    const fallback = openGraphFallback();
    const descriptionRaw = fallback.descriptionRaw || cleanMultilineText(document.body?.innerText);

    return {
      sourcePlatform: "Unknown",
      title: fallback.title,
      companyName: fallback.companyName,
      location: UNKNOWN_VALUE,
      workArrangement: detectWorkArrangement([descriptionRaw]),
      originalUrl: canonicalUrl() || window.location.href,
      descriptionRaw
    };
  }

  function parseWithConfig(config) {
    const fallback = openGraphFallback();
    const title = firstText(config.title) || fallback.title;
    const companyName = firstText(config.companyName) || fallback.companyName;
    const location = firstText(config.location) || firstXPathText(config.locationXPath);
    const descriptionRaw = firstText(config.descriptionRaw, true) || firstXPathText(config.descriptionXPath, true) || fallback.descriptionRaw;

    return {
      sourcePlatform: config.sourcePlatform,
      title,
      companyName,
      location,
      workArrangement: detectWorkArrangement([descriptionRaw, location]),
      originalUrl: config.sourceUrl ? config.sourceUrl() : canonicalUrl() || window.location.href,
      descriptionRaw
    };
  }

  function extractCurrentPage() {
    const hostname = window.location.hostname;
    const config = PLATFORM_CONFIGS.find((item) => item.matches.test(hostname));

    try {
      const payload = config ? parseWithConfig(config) : getGenericMetadata();
      logParser("parser:result", "Parser completed", { hostname, payload });
      return payload;
    } catch (error) {
      logParser("parser:error", "Parser failed; using fallback metadata", { hostname, error: logger?.toErrorDetails?.(error) });
      return getGenericMetadata();
    }
  }

  window.JobPostingParsers = {
    extractCurrentPage,
    getGenericMetadata,
    strategies: PLATFORM_CONFIGS.map(({ sourcePlatform }) => sourcePlatform)
  };
})();



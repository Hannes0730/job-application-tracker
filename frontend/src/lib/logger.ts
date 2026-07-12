type LogLevel = "info" | "warn" | "error";

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  service: string;
  message: string;
  details: Record<string, unknown>;
}

export function createLogger(service: string) {
  function emit(level: LogLevel, message: string, details: Record<string, unknown> = {}): LogEntry {
    const entry = {
      timestamp: new Date().toISOString(),
      level,
      service,
      message,
      details
    };
    const writer = level === "error" ? console.error : console.log;
    writer(JSON.stringify(entry));
    return entry;
  }

  return {
    info: (message: string, details?: Record<string, unknown>) => emit("info", message, details),
    warn: (message: string, details?: Record<string, unknown>) => emit("warn", message, details),
    error: (message: string, details?: Record<string, unknown>) => emit("error", message, details),
    errorDetails: (error: unknown) => {
      if (error instanceof Error) {
        return { name: error.name, message: error.message, stack: error.stack || "" };
      }
      return { name: "Error", message: String(error || "Unknown error"), stack: "" };
    }
  };
}

export const logger = createLogger("frontend");

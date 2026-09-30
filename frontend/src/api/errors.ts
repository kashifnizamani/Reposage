import axios from "axios";

/** A backend/API error turned into something we can show to the user. */
export interface ApiErrorInfo {
  message: string;
  /** Machine-readable code from the backend, e.g. "AI_RATE_LIMIT". */
  code?: string;
  /** Seconds the backend asked us to wait before retrying (rate limits). */
  retryAfterSeconds?: number;
  status?: number;
}

/**
 * Reads the error body sent by the RepoSage backend
 * ({ statusCode, code, message, retryAfterSeconds }) and falls back to a
 * friendly message for network problems and unexpected errors.
 */
export function describeApiError(
  error: unknown,
  fallback = "Something went wrong. Please try again.",
): ApiErrorInfo {
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      return {
        message:
          "Cannot reach the RepoSage server. Please check that the backend is running and try again.",
      };
    }
    const data = error.response.data as any;
    const raw = Array.isArray(data?.message)
      ? data.message.join(", ")
      : data?.message;
    const status = error.response.status;
    // Nest's generic 500 body only says "Internal server error" — not helpful
    const message =
      raw && !(status === 500 && raw === "Internal server error")
        ? raw
        : fallback;
    return {
      message,
      code: data?.code,
      retryAfterSeconds:
        typeof data?.retryAfterSeconds === "number"
          ? data.retryAfterSeconds
          : undefined,
      status,
    };
  }
  return { message: fallback };
}

export type ApiErrorCode =
  | "API_NOT_CONFIGURED"
  | "NETWORK_ERROR"
  | "TIMEOUT"
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "NOT_FOUND"
  | "SERVER_ERROR";

export interface ApiError {
  code: ApiErrorCode;
  message: string;
  status?: number;
  fieldErrors?: Record<string, string[]>;
}

export function toUserFriendlyError(code: ApiErrorCode): string {
  switch (code) {
    case "API_NOT_CONFIGURED":
      return "The hosted API endpoint is not configured yet.";
    case "NETWORK_ERROR":
    case "TIMEOUT":
      return "We couldn't connect. Check your connection and retry.";
    case "UNAUTHORIZED":
      return "Your session has expired. Please sign in again.";
    case "NOT_FOUND":
      return "We couldn't find what you were looking for.";
    case "VALIDATION_ERROR":
      return "Check the highlighted fields and try again.";
    case "SERVER_ERROR":
    default:
      return "Something went wrong. Please try again.";
  }
}

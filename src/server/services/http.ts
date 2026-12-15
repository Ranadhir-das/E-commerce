import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthError } from "@/server/auth/session-service";
import { PasswordPolicyError } from "@/server/auth/password-hasher";
import { DomainError } from "@/server/services/domain-errors";

export interface ApiSuccessBody<T> {
  success: true;
  data: T;
  meta?: Record<string, unknown>;
}

export interface ApiErrorBody {
  success: false;
  error: {
    code: string;
    message: string;
    fieldErrors?: Record<string, string[]>;
  };
}

export function apiOk<T>(
  data: T,
  options?: { status?: number; meta?: Record<string, unknown> },
): NextResponse<ApiSuccessBody<T>> {
  const body: ApiSuccessBody<T> = options?.meta
    ? { success: true, data, meta: options.meta }
    : { success: true, data };
  return NextResponse.json(body, { status: options?.status ?? 200 });
}

export function apiError(
  status: number,
  code: string,
  message: string,
  options?: {
    fieldErrors?: Record<string, string[]>;
    headers?: Record<string, string>;
  },
): NextResponse<ApiErrorBody> {
  const body: ApiErrorBody = {
    success: false,
    error: options?.fieldErrors
      ? { code, message, fieldErrors: options.fieldErrors }
      : { code, message },
  };
  return NextResponse.json(body, {
    status,
    headers: options?.headers,
  });
}

export function formatZodFieldErrors(error: ZodError): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "_root";
    const list = fieldErrors[key] ?? [];
    list.push(issue.message);
    fieldErrors[key] = list;
  }
  return fieldErrors;
}

/**
 * Maps known domain/validation errors safely and ensures raw database errors
 * or internal stack traces are NEVER exposed to API callers.
 */
export function handleApiError(error: unknown): NextResponse<ApiErrorBody> {
  if (error instanceof ZodError) {
    return apiError(422, "VALIDATION_ERROR", "Please check the highlighted fields.", {
      fieldErrors: formatZodFieldErrors(error),
    });
  }

  if (error instanceof PasswordPolicyError) {
    return apiError(422, error.code, error.message);
  }

  if (error instanceof DomainError) {
    return apiError(error.statusCode, error.code, error.message, {
      fieldErrors: error.fieldErrors,
    });
  }

  if (error instanceof AuthError) {
    return apiError(error.statusCode, error.code, error.message, {
      headers: error.retryAfterSeconds
        ? { "Retry-After": String(error.retryAfterSeconds) }
        : undefined,
    });
  }

  return apiError(
    500,
    "INTERNAL_ERROR",
    "An unexpected error occurred. Please try again later.",
  );
}

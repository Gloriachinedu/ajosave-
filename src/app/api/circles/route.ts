import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const STELLAR_ADDRESS_REGEX = /^G[A-Z2-7]{55}$/;

export const stellarAddress = z
  .string()
  .refine((value) => STELLAR_ADDRESS_REGEX.test(value), {
    message: "Invalid Stellar address: must be a 56-character G... public key in base32",
  });

export const createCircleSchema = z.object({
  name: z.string().min(1, "Name is required"),
  description: z.string().optional(),
  creatorAddress: stellarAddress,
  payoutAddress: stellarAddress.optional(),
});

export const joinCircleSchema = z.object({
  memberAddress: stellarAddress,
});

function formatZodErrors(error: z.ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const path = issue.path.join(".") || "body";
    if (!fieldErrors[path]) {
      fieldErrors[path] = issue.message;
    }
  }
  return fieldErrors;
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const newUrl = url.pathname.replace('/api/circles', '/api/v1/circles');
  
  return NextResponse.redirect(new URL(newUrl + url.search, url.origin), {
    status: 301,
    headers: {
      'X-API-Deprecated': 'true',
      'X-API-Deprecation-Info': 'This endpoint is deprecated. Use /api/v1/circles instead.',
    }
  });
}

export async function POST(req: NextRequest) {
  const url = new URL(req.url);
  const newUrl = url.pathname.replace('/api/circles', '/api/v1/circles');
  
  return NextResponse.redirect(new URL(newUrl, url.origin), {
    status: 308, // Preserve POST method
    headers: {
      'X-API-Deprecated': 'true',
      'X-API-Deprecation-Info': 'This endpoint is deprecated. Use /api/v1/circles instead.',
    }
  });
}

export async function validateCircleCreate(body: unknown) {
  const result = createCircleSchema.safeParse(body);
  if (!result.success) {
    return {
      ok: false as const,
      response: NextResponse.json(
        {
          error: "Validation failed",
          fieldErrors: formatZodErrors(result.error),
        },
        { status: 422 }
      ),
    };
  }
  return { ok: true as const, data: result.data };
}

export async function validateMemberJoin(body: unknown) {
  const result = joinCircleSchema.safeParse(body);
  if (!result.success) {
    return {
      ok: false as const,
      response: NextResponse.json(
        {
          error: "Validation failed",
          fieldErrors: formatZodErrors(result.error),
        },
        { status: 422 }
      ),
    };
  }
  return { ok: true as const, data: result.data };
}
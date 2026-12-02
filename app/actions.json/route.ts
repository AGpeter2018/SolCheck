import { NextResponse } from "next/server";

const ACTION_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export async function GET() {
  return NextResponse.json(
    {
      rules: [
        {
          pathPattern: "/check/**",
          apiPath: "/api/actions/check",
        },
        {
          pathPattern: "/api/actions/**",
          apiPath: "/api/actions/**",
        },
      ],
    },
    { headers: ACTION_HEADERS }
  );
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: ACTION_HEADERS });
}

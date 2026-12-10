export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export function errorResponse(error: unknown): Response {
  if (error instanceof HttpError) {
    return Response.json(
      { error: error.message, code: error.code },
      { status: error.status },
    );
  }
  if (error instanceof Error && "code" in error) {
    return Response.json(
      { error: error.message, code: String(error.code) },
      { status: 400 },
    );
  }
  console.error(
    JSON.stringify({
      event: "request_error",
      message: error instanceof Error ? error.message : "Unknown error",
    }),
  );
  return Response.json(
    {
      error: "The server could not complete this request. Please retry.",
      code: "INTERNAL_ERROR",
    },
    { status: 500 },
  );
}

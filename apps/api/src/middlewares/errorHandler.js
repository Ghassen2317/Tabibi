export class AppError extends Error {
  constructor(statusCode, message, code = "APP_ERROR") {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function errorHandler(err, _req, res, _next) {
  if (err?.name === "ZodError") {
    return res.status(400).json({
      error: "VALIDATION_ERROR",
      message: "Invalid request payload",
      details: err.issues,
    });
  }

  if (err?.code === 11000) {
    return res.status(409).json({
      error: "DUPLICATE_SLOT",
      message:
        "This resource already exists or conflicts with an existing slot",
    });
  }

  const status = err?.statusCode || 500;
  const message = status >= 500 ? "Internal server error" : err.message;

  return res.status(status).json({
    error: err?.code || "INTERNAL_ERROR",
    message,
  });
}

import { Request, Response, NextFunction } from 'express';

export class AppError extends Error {
  statusCode: number;
  isOperational: boolean;

  constructor(message: string, statusCode: number) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

interface OperationalError extends Error {
  statusCode?: number;
  isOperational?: boolean;
  code?: string;
}

export function errorHandler(
  err: OperationalError,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  const uniqueViolation = err.code === '23505';
  if (!err.isOperational && !uniqueViolation) console.error(err);
  const statusCode = err.statusCode || (uniqueViolation ? 409 : 500);
  const message = err.isOperational
    ? err.message
    : uniqueViolation
      ? 'A record with the same unique value already exists'
      : 'Internal server error';

  res.status(statusCode).json({
    success: false,
    error: message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
}

export function asyncHandler(fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

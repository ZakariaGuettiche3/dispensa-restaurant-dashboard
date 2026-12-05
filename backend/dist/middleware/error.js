export class AppError extends Error {
    statusCode;
    isOperational;
    constructor(message, statusCode) {
        super(message);
        this.statusCode = statusCode;
        this.isOperational = true;
        Error.captureStackTrace(this, this.constructor);
    }
}
export function errorHandler(err, _req, res, _next) {
    const uniqueViolation = err.code === '23505';
    if (!err.isOperational && !uniqueViolation)
        console.error(err);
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
export function asyncHandler(fn) {
    return (req, res, next) => {
        Promise.resolve(fn(req, res, next)).catch(next);
    };
}
//# sourceMappingURL=error.js.map
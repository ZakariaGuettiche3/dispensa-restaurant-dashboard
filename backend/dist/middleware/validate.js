export function validate(schema) {
    return (req, _res, next) => {
        const result = schema.safeParse(req.body);
        if (!result.success) {
            const issues = result.error.issues.map((i) => ({
                path: i.path.join('.'),
                message: i.message,
            }));
            const err = new Error('Validation failed');
            err.statusCode = 400;
            err.isOperational = true;
            err.details = issues;
            next(err);
            return;
        }
        req.body = result.data;
        next();
    };
}
//# sourceMappingURL=validate.js.map
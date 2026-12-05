import { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';

export function validate(schema: ZodSchema) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const issues = result.error.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      }));
      const err: any = new Error('Validation failed');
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

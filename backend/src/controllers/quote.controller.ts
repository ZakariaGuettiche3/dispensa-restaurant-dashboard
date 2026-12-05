import { Request, Response } from 'express';
import {
  createQuote,
  listQuotes,
  getQuoteById,
  updateQuote,
  deleteQuote,
} from '../models/quote.model.js';
import {
  UUIDSchema,
  CreateQuoteSchema,
} from '../utils/validation.js';
import { asyncHandler, AppError } from '../middleware/error.js';
import { AuthRequest } from '../middleware/auth.js';

export const listQuotesCtrl = asyncHandler(async (req: Request, res: Response) => {
  const restaurantId = req.query.restaurantId as string;
  if (!restaurantId) throw new AppError('restaurantId required', 400);
  const rows = await listQuotes(restaurantId);
  res.json({ success: true, data: rows });
});

export const createQuoteCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!req.staff) throw new AppError('Not authenticated', 401);
  const data = CreateQuoteSchema.parse(req.body);
  const row = await createQuote({ ...data, restaurant_id: req.staff.restaurantId });
  res.status(201).json({ success: true, data: row });
});

export const getQuoteCtrl = asyncHandler(async (req: Request, res: Response) => {
  const id = UUIDSchema.parse(req.params.id);
  const row = await getQuoteById(id);
  if (!row) throw new AppError('Quote not found', 404);
  res.json({ success: true, data: row });
});

export const updateQuoteCtrl = asyncHandler(async (req: Request, res: Response) => {
  const id = UUIDSchema.parse(req.params.id);
  const data = PartialCreateQuoteSchema.parse(req.body);
  const row = await updateQuote(id, data);
  if (!row) throw new AppError('Quote not found', 404);
  res.json({ success: true, data: row });
});

export const deleteQuoteCtrl = asyncHandler(async (req: Request, res: Response) => {
  const id = UUIDSchema.parse(req.params.id);
  const row = await getQuoteById(id);
  if (!row) throw new AppError('Quote not found', 404);
  await deleteQuote(id);
  res.json({ success: true, message: 'Deleted' });
});

const PartialCreateQuoteSchema = CreateQuoteSchema.omit({ restaurant_id: true }).partial();

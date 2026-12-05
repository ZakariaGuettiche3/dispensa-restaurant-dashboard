import { Request, Response } from 'express';
import {
  createSale,
  listSales,
  getSaleById,
  updateSale,
  deleteSale,
} from '../models/sale.model.js';
import {
  createSaleLine,
  listSaleLines,
} from '../models/sale_line.model.js';
import {
  CreateSaleSchema,
  CreateSaleLineSchema,
  SaleStatusSchema,
  UUIDSchema,
  z,
} from '../utils/validation.js';
import { asyncHandler, AppError } from '../middleware/error.js';
import { AuthRequest } from '../middleware/auth.js';
import { addSaleLineToDraft, confirmExistingSale, saveSale } from '../services/operations.service.js';

export const listSalesCtrl = asyncHandler(async (req: Request, res: Response) => {
  const restaurantId = req.query.restaurantId as string;
  if (!restaurantId) throw new AppError('restaurantId required', 400);
  const rows = await listSales(restaurantId);
  res.json({ success: true, data: rows });
});

export const createSaleCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!req.staff) throw new AppError('Not authenticated', 401);
  const data = CreateSaleSchema.parse(req.body);
  const row = await saveSale({
    restaurantId: req.staff.restaurantId,
    staffId: req.staff.staffId,
    lines: data.lines,
    status: data.status,
    date: data.date,
  });
  res.status(201).json({ success: true, data: row });
});

export const getSaleCtrl = asyncHandler(async (req: Request, res: Response) => {
  const id = UUIDSchema.parse(req.params.id);
  const row = await getSaleById(id);
  if (!row) throw new AppError('Sale not found', 404);
  res.json({ success: true, data: row });
});

export const updateSaleCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!req.staff) throw new AppError('Not authenticated', 401);
  const id = UUIDSchema.parse(req.params.id);
  const data = z.object({ status: SaleStatusSchema }).parse(req.body);
  const current = await getSaleById(id);
  if (!current) throw new AppError('Sale not found', 404);
  if (data.status !== 'confirmed') throw new AppError('Only draft-to-confirmed transitions are supported', 409);
  const row = await confirmExistingSale(
    req.staff.restaurantId,
    req.staff.staffId,
    id,
    new Date().toISOString().slice(0, 10),
  );
  if (!row) throw new AppError('Sale not found', 404);
  res.json({ success: true, data: row });
});

export const deleteSaleCtrl = asyncHandler(async (req: Request, res: Response) => {
  const id = UUIDSchema.parse(req.params.id);
  const row = await getSaleById(id);
  if (!row) throw new AppError('Sale not found', 404);
  if (row.status !== 'draft') throw new AppError('Confirmed sales cannot be deleted', 409);
  await deleteSale(id);
  res.json({ success: true, message: 'Deleted' });
});

export const listSaleLinesCtrl = asyncHandler(async (req: Request, res: Response) => {
  const saleId = UUIDSchema.parse(req.params.saleId);
  const rows = await listSaleLines(saleId);
  res.json({ success: true, data: rows });
});

export const createSaleLineCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!req.staff) throw new AppError('Not authenticated', 401);
  const saleId = UUIDSchema.parse(req.params.saleId);
  const data = CreateSaleLineSchema.parse({ ...req.body, sale_id: saleId });
  const row = await addSaleLineToDraft({
    restaurantId: req.staff.restaurantId,
    staffId: req.staff.staffId,
    saleId,
    productId: data.product_id,
    qty: data.qty,
  });
  res.status(201).json({ success: true, data: row });
});

import { listReceipts, getReceiptById, } from '../models/receipt.model.js';
import { CreateReceiptSchema, UUIDSchema, } from '../utils/validation.js';
import { asyncHandler, AppError } from '../middleware/error.js';
import { receivePurchaseOrder } from '../services/operations.service.js';
export const listReceiptsCtrl = asyncHandler(async (req, res) => {
    const restaurantId = req.query.restaurantId;
    if (!restaurantId)
        throw new AppError('restaurantId required', 400);
    const rows = await listReceipts(restaurantId);
    res.json({ success: true, data: rows });
});
export const createReceiptCtrl = asyncHandler(async (req, res) => {
    if (!req.staff)
        throw new AppError('Not authenticated', 401);
    const data = CreateReceiptSchema.parse(req.body);
    const row = await receivePurchaseOrder({
        restaurantId: req.staff.restaurantId,
        staffId: req.staff.staffId,
        orderId: data.order_id,
        qty: data.qty,
        price: data.price,
        date: data.date,
        ref: data.ref,
        supplierId: data.supplier_id,
        ingredientId: data.ingredient_id,
    });
    res.status(201).json({ success: true, data: row });
});
export const getReceiptCtrl = asyncHandler(async (req, res) => {
    const id = UUIDSchema.parse(req.params.id);
    const row = await getReceiptById(id);
    if (!row)
        throw new AppError('Receipt not found', 404);
    res.json({ success: true, data: row });
});
//# sourceMappingURL=receipt.controller.js.map
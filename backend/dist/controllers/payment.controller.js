import { listPayments, getPaymentById, } from '../models/payment.model.js';
import { UUIDSchema, CreatePaymentSchema, } from '../utils/validation.js';
import { asyncHandler, AppError } from '../middleware/error.js';
import { recordPayment } from '../services/operations.service.js';
export const listPaymentsCtrl = asyncHandler(async (req, res) => {
    const saleId = req.query.saleId;
    const restaurantId = req.query.restaurantId;
    const rows = await listPayments(restaurantId, saleId);
    res.json({ success: true, data: rows });
});
export const createPaymentCtrl = asyncHandler(async (req, res) => {
    if (!req.staff)
        throw new AppError('Not authenticated', 401);
    const data = CreatePaymentSchema.parse(req.body);
    const row = await recordPayment({
        restaurantId: req.staff.restaurantId,
        staffId: req.staff.staffId,
        saleId: data.sale_id,
        cash: data.cash,
        card: data.card,
        date: data.date,
        ref: data.ref,
    });
    res.status(201).json({ success: true, data: row });
});
export const getPaymentCtrl = asyncHandler(async (req, res) => {
    const id = UUIDSchema.parse(req.params.id);
    const row = await getPaymentById(id);
    if (!row)
        throw new AppError('Payment not found', 404);
    res.json({ success: true, data: row });
});
//# sourceMappingURL=payment.controller.js.map
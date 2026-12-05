import { listRequests, getRequestById, } from '../models/request.model.js';
import { CreateRequestSchema, UUIDSchema, z, } from '../utils/validation.js';
import { asyncHandler, AppError } from '../middleware/error.js';
import { createApprovalRequest, decideRequest } from '../services/operations.service.js';
export const listRequestsCtrl = asyncHandler(async (req, res) => {
    const restaurantId = req.query.restaurantId;
    if (!restaurantId)
        throw new AppError('restaurantId required', 400);
    const rows = await listRequests(restaurantId, req.staff?.role === 'owner' || req.staff?.role === 'manager' ? undefined : req.staff?.staffId);
    res.json({ success: true, data: rows });
});
export const createRequestCtrl = asyncHandler(async (req, res) => {
    if (!req.staff)
        throw new AppError('Not authenticated', 401);
    const data = CreateRequestSchema.parse(req.body);
    const row = await createApprovalRequest({
        restaurantId: req.staff.restaurantId,
        staffId: req.staff.staffId,
        kind: data.kind,
        ref: data.ref,
        impact: data.impact,
        details: data.details,
        date: data.date,
    });
    res.status(201).json({ success: true, data: row });
});
export const getRequestCtrl = asyncHandler(async (req, res) => {
    const id = UUIDSchema.parse(req.params.id);
    const row = await getRequestById(id);
    if (!row)
        throw new AppError('Request not found', 404);
    res.json({ success: true, data: row });
});
export const updateRequestStatusCtrl = asyncHandler(async (req, res) => {
    if (!req.staff)
        throw new AppError('Not authenticated', 401);
    const id = UUIDSchema.parse(req.params.id);
    const schema = z.object({
        status: z.enum(['approved', 'rejected']),
    });
    const data = schema.parse(req.body);
    const row = await decideRequest({
        restaurantId: req.staff.restaurantId,
        staffId: req.staff.staffId,
        requestId: id,
        status: data.status,
        date: new Date().toISOString().slice(0, 10),
    });
    if (!row)
        throw new AppError('Request not found', 404);
    res.json({ success: true, data: row });
});
//# sourceMappingURL=request.controller.js.map
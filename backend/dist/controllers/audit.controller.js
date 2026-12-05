import { listAuditEvents } from '../models/audit_event.model.js';
import { asyncHandler } from '../middleware/error.js';
export const listAuditEventsCtrl = asyncHandler(async (req, res) => {
    const restaurantId = req.query.restaurantId;
    if (!restaurantId)
        throw new Error('restaurantId required');
    const rows = await listAuditEvents(restaurantId);
    res.json({ success: true, data: rows });
});
//# sourceMappingURL=audit.controller.js.map
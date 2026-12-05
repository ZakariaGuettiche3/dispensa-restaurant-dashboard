import { createFile, listFiles, getFileById, deleteFile, } from '../models/file.model.js';
import { CreateFileSchema, UUIDSchema, } from '../utils/validation.js';
import { asyncHandler, AppError } from '../middleware/error.js';
export const listFilesCtrl = asyncHandler(async (req, res) => {
    const restaurantId = req.query.restaurantId;
    if (!restaurantId)
        throw new AppError('restaurantId required', 400);
    const rows = await listFiles(restaurantId);
    res.json({ success: true, data: rows });
});
export const createFileCtrl = asyncHandler(async (req, res) => {
    if (!req.staff)
        throw new AppError('Not authenticated', 401);
    const data = CreateFileSchema.parse(req.body);
    const tenantData = { ...data, restaurant_id: req.staff.restaurantId };
    const row = await createFile(tenantData);
    res.status(201).json({ success: true, data: row });
});
export const getFileCtrl = asyncHandler(async (req, res) => {
    const id = UUIDSchema.parse(req.params.id);
    const row = await getFileById(id);
    if (!row)
        throw new AppError('File not found', 404);
    res.json({ success: true, data: row });
});
export const deleteFileCtrl = asyncHandler(async (req, res) => {
    const id = UUIDSchema.parse(req.params.id);
    const row = await getFileById(id);
    if (!row)
        throw new AppError('File not found', 404);
    await deleteFile(id);
    res.json({ success: true, message: 'Deleted' });
});
//# sourceMappingURL=file.controller.js.map
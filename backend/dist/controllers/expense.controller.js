import { listExpenses, getExpenseById, } from '../models/expense.model.js';
import { CreateExpenseSchema, UUIDSchema, } from '../utils/validation.js';
import { asyncHandler, AppError } from '../middleware/error.js';
import { archiveExpense, saveExpense } from '../services/operations.service.js';
export const listExpensesCtrl = asyncHandler(async (req, res) => {
    const restaurantId = req.query.restaurantId;
    if (!restaurantId)
        throw new AppError('restaurantId required', 400);
    const rows = await listExpenses(restaurantId);
    res.json({ success: true, data: rows });
});
export const createExpenseCtrl = asyncHandler(async (req, res) => {
    if (!req.staff)
        throw new AppError('Not authenticated', 401);
    const data = CreateExpenseSchema.parse(req.body);
    const row = await saveExpense({
        restaurantId: req.staff.restaurantId,
        staffId: req.staff.staffId,
        category: data.category,
        amount: data.amount,
        date: data.date,
        title: data.title,
        note: data.note,
        status: data.status,
        due_date: data.due_date,
        paid_date: data.paid_date,
    });
    res.status(201).json({ success: true, data: row });
});
export const getExpenseCtrl = asyncHandler(async (req, res) => {
    const id = UUIDSchema.parse(req.params.id);
    const row = await getExpenseById(id);
    if (!row)
        throw new AppError('Expense not found', 404);
    res.json({ success: true, data: row });
});
export const updateExpenseCtrl = asyncHandler(async (req, res) => {
    if (!req.staff)
        throw new AppError('Not authenticated', 401);
    const id = UUIDSchema.parse(req.params.id);
    const data = PartialCreateExpenseSchema.parse(req.body);
    const row = await saveExpense({
        restaurantId: req.staff.restaurantId,
        staffId: req.staff.staffId,
        id,
        category: data.category,
        amount: data.amount,
        date: data.date,
        title: data.title,
        note: data.note,
        status: data.status,
        due_date: data.due_date,
        paid_date: data.paid_date,
    });
    res.json({ success: true, data: row });
});
export const deleteExpenseCtrl = asyncHandler(async (req, res) => {
    if (!req.staff)
        throw new AppError('Not authenticated', 401);
    const id = UUIDSchema.parse(req.params.id);
    const row = await archiveExpense(req.staff.restaurantId, req.staff.staffId, id);
    res.json({ success: true, data: row });
});
const PartialCreateExpenseSchema = CreateExpenseSchema
    .omit({ restaurant_id: true, actor_id: true, archived: true })
    .partial();
//# sourceMappingURL=expense.controller.js.map
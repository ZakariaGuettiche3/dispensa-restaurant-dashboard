import { pool } from '../config/db.js';
import { UUIDSchema, CreateExpenseRuleSchema } from '../utils/validation.js';
import { asyncHandler, AppError } from '../middleware/error.js';
import { runExpenseRule, saveExpenseRule } from '../services/operations.service.js';
export const listExpenseRulesCtrl = asyncHandler(async (req, res) => {
    const restaurantId = req.query.restaurantId;
    if (!restaurantId)
        throw new AppError('restaurantId required', 400);
    const result = await pool.query('SELECT * FROM expense_rules WHERE restaurant_id = $1 ORDER BY created_at DESC', [restaurantId]);
    res.json({ success: true, data: result.rows });
});
export const createExpenseRuleCtrl = asyncHandler(async (req, res) => {
    if (!req.staff)
        throw new AppError('Not authenticated', 401);
    const data = CreateExpenseRuleSchema.parse(req.body);
    const row = await saveExpenseRule({
        restaurantId: req.staff.restaurantId,
        staffId: req.staff.staffId,
        amount: data.amount,
        title: data.title,
        category: data.category,
        frequency: data.frequency,
        nextRun: data.next_run,
        mode: data.mode,
        active: data.active,
    });
    res.status(201).json({ success: true, data: row });
});
export const updateExpenseRuleCtrl = asyncHandler(async (req, res) => {
    if (!req.staff)
        throw new AppError('Not authenticated', 401);
    const id = UUIDSchema.parse(req.params.id);
    const data = CreateExpenseRuleSchema
        .omit({ restaurant_id: true })
        .partial()
        .parse(req.body);
    const row = await saveExpenseRule({
        restaurantId: req.staff.restaurantId,
        staffId: req.staff.staffId,
        id,
        amount: data.amount,
        title: data.title,
        category: data.category,
        frequency: data.frequency,
        nextRun: data.next_run,
        mode: data.mode,
        active: data.active,
    });
    res.json({ success: true, data: row });
});
export const runExpenseRuleCtrl = asyncHandler(async (req, res) => {
    if (!req.staff)
        throw new AppError('Not authenticated', 401);
    const id = UUIDSchema.parse(req.params.id);
    const row = await runExpenseRule({
        restaurantId: req.staff.restaurantId,
        staffId: req.staff.staffId,
        ruleId: id,
        date: new Date().toISOString().slice(0, 10),
    });
    res.status(201).json({ success: true, data: row });
});
//# sourceMappingURL=expense_rule.controller.js.map
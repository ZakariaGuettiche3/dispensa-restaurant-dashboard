const number = (value) => Number(value ?? 0);
const toMinor = (value) => Math.round(number(value) * 100);
const toMilli = (value) => Math.round(number(value) * 1000);
const toMicro = (value) => Math.round(number(value) * 1_000_000);

const ingredientFromApi = (row) => ({
  ...row,
  qty: toMilli(row.qty),
  avg_cost: toMicro(row.avg_cost),
  avg: toMicro(row.avg_cost),
  tolerance: toMilli(row.tolerance),
  min: toMilli(row.min_qty),
});

const staffFromApi = (row) => ({
  ...row,
  start: row.start_date ?? row.start ?? '',
  end: row.end_date ?? row.end ?? '',
});

const productFromApi = (row) => ({
  ...row,
  price: toMinor(row.price),
  edit_price: toMinor(row.edit_price),
});

const recipeFromApi = (row) => ({
  ...row,
  product: row.product_id,
  ing: row.ingredient_id,
  qty: toMilli(row.quantity),
});

const orderFromApi = (row) => ({
  ...row,
  supplier: row.supplier_id,
  ing: row.ingredient_id,
  qty: toMilli(row.qty),
  price: toMicro(row.price),
  received: toMilli(row.received),
  actor: row.actor_id,
});

const receiptFromApi = (row) => ({
  ...row,
  order: row.order_id,
  supplier: row.supplier_id,
  ing: row.ingredient_id,
  qty: toMilli(row.qty),
  price: toMicro(row.price),
  actor: row.actor_id,
});

const moveFromApi = (row) => ({
  ...row,
  ing: row.ingredient_id,
  qty: toMilli(row.qty),
  kind: row.type,
  actor: row.actor_id,
  ref: row.ref_id,
  avg: toMicro(row.price),
  cost: toMinor(number(row.qty) * number(row.price)),
});

const saleFromApi = (row) => ({
  ...row,
  actor: row.staff_id,
  total: toMinor(row.total),
  paid: toMinor(row.paid),
  settled: row.settled_at || '',
  net: toMinor(row.total),
  cost: toMinor(row.cost_total),
  discount: toMinor(row.discount_total),
});

const saleLineFromApi = (row) => ({
  ...row,
  sale: row.sale_id,
  product: row.product_id,
  name: row.product_name,
  qty: number(row.qty),
  unit: toMinor(row.unit_price ?? row.unit),
  cost: toMinor(row.cost_total),
  qtyReversed: number(row.qty_reversed),
});

const paymentFromApi = (row) => ({
  ...row,
  sale: row.sale_id,
  cash: toMinor(row.cash),
  card: toMinor(row.card),
  actor: row.actor_id,
});

const adjustmentFromApi = (row) => ({
  ...row,
  sale: row.sale_id,
  line: row.line_id,
  amount: toMinor(row.amount),
  impact: toMinor(row.impact),
});

const expenseFromApi = (row) => ({
  ...row,
  text: row.title || row.note || '',
  amount: toMinor(row.amount),
  actor: row.actor_id,
  archived: Boolean(row.archived),
  status: row.status ?? null,
  due: row.due_date || '',
  paidDate: row.paid_date || '',
});

const requestFromApi = (row) => ({
  ...row,
  actor: row.actor_id,
  impact: toMinor(row.impact),
});

const quoteFromApi = (row) => ({
  ...row,
  supplier: row.supplier_id,
  ing: row.ingredient_id,
  price: toMicro(row.price),
});

const auditFromApi = (row) => ({
  ...row,
  kind: row.action,
  actor: row.staff_id,
  at: row.at,
});

const ruleFromApi = (row) => ({
  ...row,
  amount: toMinor(row.amount),
  text: row.title,
  next: row.next_run,
});

export {
  adjustmentFromApi,
  auditFromApi,
  expenseFromApi,
  ingredientFromApi,
  moveFromApi,
  orderFromApi,
  paymentFromApi,
  productFromApi,
  quoteFromApi,
  recipeFromApi,
  receiptFromApi,
  requestFromApi,
  ruleFromApi,
  saleFromApi,
  saleLineFromApi,
  staffFromApi,
  toMicro,
  toMilli,
  toMinor,
};

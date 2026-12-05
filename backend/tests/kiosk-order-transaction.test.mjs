import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../src/config/db.ts';
import { createKioskSale } from '../src/services/operations.service.ts';

const ids = {
  restaurant: '10000000-0000-4000-8000-000000000001',
  device: '10000000-0000-4000-8000-000000000002',
  product: '10000000-0000-4000-8000-000000000003',
  option: '10000000-0000-4000-8000-000000000004',
  group: '10000000-0000-4000-8000-000000000005',
  chicken: '10000000-0000-4000-8000-000000000006',
  fries: '10000000-0000-4000-8000-000000000007',
};

function fakeDatabase({ chickenStock = 10 } = {}) {
  const state = {
    sale: null,
    lines: [],
    requests: [],
    stock: new Map([
      [ids.chicken, { qty: chickenStock, avg_cost: 2 }],
      [ids.fries, { qty: 10, avg_cost: 1 }],
    ]),
    stockMoves: [],
    auditEvents: [],
    rollbackSnapshot: null,
  };

  const client = {
    async query(sql, params = []) {
      const text = sql.replace(/\s+/g, ' ').trim().toLowerCase();
      const result = (rows = []) => ({ rows, rowCount: rows.length });
      if (text === 'begin') {
        state.rollbackSnapshot = structuredClone({
          sale: state.sale,
          lines: state.lines,
          requests: state.requests,
          stock: [...state.stock.entries()],
          stockMoves: state.stockMoves,
          auditEvents: state.auditEvents,
        });
        return result();
      }
      if (text === 'commit') return result();
      if (text === 'rollback') {
        const snapshot = state.rollbackSnapshot;
        if (snapshot) {
          state.sale = snapshot.sale;
          state.lines = snapshot.lines;
          state.requests = snapshot.requests;
          state.stock = new Map(snapshot.stock);
          state.stockMoves = snapshot.stockMoves;
          state.auditEvents = snapshot.auditEvents;
        }
        return result();
      }
      if (text.includes('select id from kiosk_devices')) return result([{ id: ids.device }]);
      if (text.includes('pg_advisory_xact_lock')) return result();
      if (text.includes('select r.payload_hash, s.*')) {
        const match = state.requests.find((row) =>
          row.restaurant_id === params[0]
          && row.device_id === params[1]
          && row.idempotency_key === params[2]);
        return result(match ? [{ payload_hash: match.payload_hash, ...state.sale }] : []);
      }
      if (text.includes('select enabled from kiosk_settings')) return result([{ enabled: true }]);
      if (text.startsWith('select p.id, p.name, p.price')) {
        return result([{ id: ids.product, name: 'Garden plate', price: 12.5 }]);
      }
      // New reusable modifier groups query
      if (text.includes('select g.id as group_id, g.name as group_name, g.min_select, g.max_select, coalesce(pg.min_select_override, g.min_select) as effective_min_select, coalesce(pg.max_select_override, g.max_select) as effective_max_select, (g.active and coalesce(pg.active_override, true)) as group_active from reusable_modifier_groups g join product_modifier_groups pg on pg.group_id = g.id and pg.restaurant_id = g.restaurant_id where pg.restaurant_id = $1 and pg.product_id = $2 and g.active = true and (pg.active_override is null or pg.active_override = true) order by coalesce(pg.sort_order_override, g.sort_order), g.name')) {
        return result([{ 
          group_id: ids.group, 
          group_name: 'Sides',
          min_select: 1, 
          max_select: 1, 
          effective_min_select: 1, 
          effective_max_select: 1, 
          group_active: true 
        }]);
      }
      if (text.includes('select id, min_select, max_select from kiosk_modifier_groups')) {
        return result([{ id: ids.group, min_select: 1, max_select: 1 }]);
      }
      // New reusable modifier options query
      if (text.includes('select o.id, o.group_id, o.name, o.price_delta, g.name as group_name, g.min_select, g.max_select, coalesce(pg.min_select_override, g.min_select) as effective_min_select, coalesce(pg.max_select_override, g.max_select) as effective_max_select from reusable_modifier_options o join reusable_modifier_groups g on g.id = o.group_id and g.restaurant_id = o.restaurant_id join product_modifier_groups pg on pg.group_id = g.id and pg.restaurant_id = g.restaurant_id where o.restaurant_id = $1 and o.id = any($2::uuid[]) and o.active = true and g.active = true and pg.product_id = $3 and pg.restaurant_id = $1 and (pg.active_override is null or pg.active_override = true) for update of o, g')) {
        return result([{
          id: ids.option,
          group_id: ids.group,
          name: 'Add fries',
          price_delta: 2,
          group_name: 'Sides',
          min_select: 1,
          max_select: 1,
          effective_min_select: 1,
          effective_max_select: 1,
        }]);
      }
      if (text.startsWith('select o.id, o.group_id')) {
        return result([{
          id: ids.option,
          group_id: ids.group,
          name: 'Add fries',
          price_delta: 2,
          group_name: 'Sides',
        }]);
      }
      // New reusable modifier option ingredients query
      if (text.includes('select e.option_id, e.ingredient_id, e.quantity_delta, i.name as ingredient_name, i.avg_cost, i.active from reusable_modifier_option_ingredients e left join ingredients i on i.id = e.ingredient_id and i.restaurant_id = e.restaurant_id where e.restaurant_id = $1 and e.option_id = any($2::uuid[])')) {
        return result([{
          option_id: ids.option,
          ingredient_id: ids.fries,
          quantity_delta: 0.5,
          ingredient_name: 'Fries',
          avg_cost: 1,
          active: 1,
        }]);
      }
      if (text.startsWith('select e.option_id, e.ingredient_id')) {
        return result([{
          option_id: ids.option,
          ingredient_id: ids.fries,
          quantity_delta: 0.5,
          ingredient_name: 'Fries',
          avg_cost: 1,
          active: 1,
        }]);
      }
      if (text.startsWith('select r.ingredient_id, r.quantity, i.name')) {
        return result([{
          ingredient_id: ids.chicken,
          quantity: 1,
          name: 'Chicken',
          active: 1,
        }]);
      }
      if (text.startsWith('insert into sales')) {
        state.sale = {
          id: '10000000-0000-4000-8000-000000000008',
          restaurant_id: ids.restaurant,
          staff_id: null,
          status: 'draft',
          total: params[1],
          paid: 0,
          source: 'kiosk',
          source_device_id: ids.device,
          kiosk_order_code: params[3],
          fulfillment_status: 'queued',
        };
        return result([state.sale]);
      }
      if (text.startsWith('insert into sale_lines')) {
        const line = {
          id: '10000000-0000-4000-8000-000000000009',
          sale_id: params[0],
          product_id: params[1],
          product_name: params[2],
          qty: params[3],
          unit_price: params[5],
          line_total: params[6],
          modifier_snapshot: JSON.parse(params[7]),
        };
        state.lines.push(line);
        return result([line]);
      }
      if (text.startsWith('select * from sales where id =')) return result([state.sale]);
      if (text.startsWith('select sl.id, sl.product_id')) {
        return result(state.lines.map((line) => ({
          ...line,
          product_id: ids.product,
          qty: line.qty,
          price: 12.5,
          name: line.product_name,
        })));
      }
      if (text.startsWith('select sl.id as line_id')) {
        return result([{
          line_id: state.lines[0].id,
          sale_qty: state.lines[0].qty,
          ingredient_id: ids.chicken,
          recipe_qty: 1,
          ingredient_name: 'Chicken',
          avg_cost: 2,
          stock_qty: state.stock.get(ids.chicken).qty,
        }]);
      }
      if (text.startsWith('select id, qty, avg_cost from ingredients')) {
        return result([...state.stock.entries()].map(([id, stock]) => ({ id, ...stock })));
      }
      if (text.startsWith('update sale_lines set')) {
        const line = state.lines.find((row) => row.id === params[5]);
        Object.assign(line, {
          product_name: params[0],
          unit_price: params[1],
          line_total: params[2],
          cost_total: params[3],
          recipe_snapshot: JSON.parse(params[4]),
        });
        return result([line]);
      }
      if (text.startsWith('update ingredients set qty = qty -')) {
        const stock = state.stock.get(params[1]);
        stock.qty -= Number(params[0]);
        return result();
      }
      if (text.startsWith('insert into stock_moves')) {
        state.stockMoves.push({ ingredient_id: params[1], qty: params[2] });
        return result();
      }
      if (text.startsWith("update sales set status = 'confirmed'")) {
        Object.assign(state.sale, { status: 'confirmed', total: params[0], cost_total: params[1] });
        return result([state.sale]);
      }
      if (text.startsWith('insert into audit_events')) {
        state.auditEvents.push(params);
        return result();
      }
      if (text.startsWith('insert into kiosk_order_requests')) {
        state.requests.push({
          restaurant_id: params[0],
          device_id: params[1],
          idempotency_key: params[2],
          payload_hash: params[3],
          sale_id: params[4],
        });
        return result();
      }
      throw new Error(`Unexpected SQL in kiosk transaction test: ${text}`);
    },
    release() {},
  };
  return { client, state };
}

test('kiosk checkout reprices, applies modifier inventory effects, and replays idempotently', async (t) => {
  const { client, state } = fakeDatabase();
  t.mock.method(pool, 'connect', async () => client);
  const input = {
    restaurantId: ids.restaurant,
    deviceId: ids.device,
    idempotencyKey: '10000000-0000-4000-8000-000000000010',
    lines: [{ product_id: ids.product, quantity: 2, modifier_ids: [ids.option] }],
  };

  const first = await createKioskSale(input);
  assert.equal(first.replayed, false);
  assert.equal(first.sale.status, 'confirmed');
  assert.equal(Number(first.sale.total), 29);
  assert.equal(Number(first.sale.paid), 0);
  assert.equal(state.stock.get(ids.chicken).qty, 8);
  assert.equal(state.stock.get(ids.fries).qty, 9);
  assert.equal(state.stockMoves.length, 2);
  assert.equal(state.requests.length, 1);

  const replay = await createKioskSale(input);
  assert.equal(replay.replayed, true);
  assert.equal(replay.sale.id, first.sale.id);
  assert.equal(state.stockMoves.length, 2, 'idempotent replay does not deduct stock again');

  await assert.rejects(
    createKioskSale({
      ...input,
      lines: [{ product_id: ids.product, quantity: 1, modifier_ids: [ids.option] }],
    }),
    (error) => error.statusCode === 409,
  );
  assert.equal(state.stockMoves.length, 2, 'a reused key with a different payload has no side effects');
});

test('a failed stock check rolls back the sale and its idempotency record', async (t) => {
  const { client, state } = fakeDatabase({ chickenStock: 0 });
  t.mock.method(pool, 'connect', async () => client);
  await assert.rejects(
    createKioskSale({
      restaurantId: ids.restaurant,
      deviceId: ids.device,
      idempotencyKey: '10000000-0000-4000-8000-000000000011',
      lines: [{ product_id: ids.product, quantity: 1, modifier_ids: [ids.option] }],
    }),
    /Insufficient stock/,
  );
  assert.equal(state.sale, null);
  assert.equal(state.lines.length, 0);
  assert.equal(state.stockMoves.length, 0);
  assert.equal(state.requests.length, 0);
});

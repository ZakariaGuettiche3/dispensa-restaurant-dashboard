function apiFixture(restaurant, actor) {
  const number = (value) => Number(value || 0);
  const data = (path) => {
    const url = new URL(path, 'http://localhost');
    const pathname = url.pathname.replace(/^\/api/, '');
    const staff = restaurant.staff.map((row) => ({
      ...row,
      restaurant_id: restaurant.config[0].id,
      start_date: row.start_date ?? row.start ?? null,
      end_date: row.end_date ?? row.end ?? null,
    }));
    const routes = {
      '/auth/me': { staff: staff.find((row) => row.id === actor.id) },
      '/restaurants': restaurant.config.map((row) => ({
        ...row,
        timezone: row.zone,
        default_lang: row.defaultLang,
      })),
      '/staff': staff,
      '/ingredients': restaurant.ingredients.map((row) => ({
        ...row,
        restaurant_id: restaurant.config[0].id,
        qty: number(row.qty) / 1000,
        avg_cost: number(row.avg) / 1_000_000,
        tolerance: number(row.tolerance) / 1000,
        min_qty: number(row.min) / 1000,
      })),
      '/products': restaurant.products.map((row) => ({
        ...row,
        restaurant_id: restaurant.config[0].id,
        price: number(row.price) / 100,
        edit_price: number(row.edit_price ?? row.price) / 100,
      })),
      '/suppliers': restaurant.suppliers,
      '/sales': restaurant.sales.map((row) => ({
        ...row,
        restaurant_id: restaurant.config[0].id,
        staff_id: row.actor,
        total: number(row.total) / 100,
        paid: number(row.paid) / 100,
        cost_total: number(row.cost) / 100,
        discount_total: number(row.discount) / 100,
        settled_at: row.settled || null,
      })),
      '/purchase-orders': restaurant.orders.map((row) => ({
        ...row,
        restaurant_id: restaurant.config[0].id,
        supplier_id: row.supplier,
        ingredient_id: row.ing,
        qty: number(row.qty) / 1000,
        price: number(row.price) / 1_000_000,
        received: number(row.received) / 1000,
        actor_id: row.actor,
      })),
      '/receipts': restaurant.receipts.map((row) => ({
        ...row,
        restaurant_id: restaurant.config[0].id,
        order_id: row.order,
        supplier_id: row.supplier,
        ingredient_id: row.ing,
        qty: number(row.qty) / 1000,
        price: number(row.price) / 1_000_000,
        actor_id: row.actor,
      })),
      '/stock-moves': restaurant.moves.map((row) => ({
        ...row,
        restaurant_id: restaurant.config[0].id,
        ingredient_id: row.ing,
        type: row.kind,
        qty: number(row.qty) / 1000,
        price: number(row.avg) / 1_000_000,
        actor_id: row.actor,
        ref_id: row.ref,
      })),
      '/expenses': restaurant.expenses.map((row) => ({
        ...row,
        restaurant_id: restaurant.config[0].id,
        amount: number(row.amount) / 100,
        title: row.text,
        due_date: row.due || null,
        paid_date: row.paidDate || null,
        actor_id: row.actor,
      })),
      '/requests': restaurant.requests.map((row) => ({
        ...row,
        restaurant_id: restaurant.config[0].id,
        actor_id: row.actor,
        impact: number(row.impact) / 100,
      })),
      '/audit': restaurant.events.map((row) => ({
        ...row,
        restaurant_id: restaurant.config[0].id,
        staff_id: row.actor,
        action: row.kind,
      })),
      '/files': restaurant.files,
      '/payments': restaurant.payments.map((row) => ({
        ...row,
        sale_id: row.sale,
        cash: number(row.cash) / 100,
        card: number(row.card) / 100,
        actor_id: row.actor,
      })),
      '/quotes': restaurant.quotes.map((row) => ({
        ...row,
        supplier_id: row.supplier,
        ingredient_id: row.ing,
        price: number(row.price) / 1_000_000,
      })),
      '/expense-rules': restaurant.rules.map((row) => ({
        ...row,
        title: row.text,
        amount: number(row.amount) / 100,
        next_run: row.next,
      })),
      '/adjustments': restaurant.adjust.map((row) => ({
        ...row,
        sale_id: row.sale,
        line_id: row.line,
        amount: number(row.amount) / 100,
        impact: number(row.impact) / 100,
      })),
      '/categories': restaurant.categories || [],
    };

    if (pathname === '/auth/refresh') return { accessToken: 'test-access-token' };
    if (routes[pathname]) return routes[pathname];
    if (pathname === '/recipes') {
      const productId = url.searchParams.get('productId');
      return restaurant.recipe
        .filter((row) => row.product === productId)
        .map((row) => ({
          ...row,
          product_id: row.product,
          ingredient_id: row.ing,
          quantity: number(row.qty) / 1000,
        }));
    }
    const saleLines = pathname.match(/^\/sales\/([^/]+)\/lines$/);
    if (saleLines) {
      return restaurant.saleLines
        .filter((row) => row.sale === saleLines[1])
        .map((row) => ({
          ...row,
          sale_id: row.sale,
          product_id: row.product,
          product_name: row.name,
          unit_price: number(row.unit) / 100,
          cost_total: number(row.cost) / 100,
          recipe_snapshot: [],
        }));
    }
    throw new Error(`Unexpected API request: ${path}`);
  };

  const requests = [];
  const fixture = async (path, options = {}) => {
    const url = new URL(path, 'http://localhost');
    const pathname = url.pathname.replace(/^\/api/, '');
    const method = options.method || 'GET';
    const body = options.body ? JSON.parse(options.body) : undefined;
    requests.push({ method, path: pathname, body });
    if (pathname === '/products' && method === 'POST') {
      const id = '70000000-0000-4000-8000-000000000001';
      restaurant.products.push({
        id,
        code: body.code,
        name: body.name,
        category: body.category,
        price: Math.round(body.price * 100),
        edit_price: Math.round(body.edit_price * 100),
        active: body.active,
      });
      for (const component of body.recipe || []) {
        restaurant.recipe.push({
          product: id,
          ing: component.ingredient_id,
          qty: Math.round(component.quantity * 1000),
        });
      }
      return {
        ok: true,
        status: 201,
        json: async () => ({ success: true, data: { id } }),
      };
    }
    if (pathname === '/staff' && method === 'POST') {
      const id = '70000000-0000-4000-8000-000000000002';
      const created = {
        id,
        restaurant_id: restaurant.config[0].id,
        name: body.name,
        email: body.email,
        role: body.role,
        access: body.access,
        lang: body.lang,
        theme: body.theme,
        mode: body.mode,
        status: body.status,
        position: body.position,
        address: body.address,
        phone: body.phone,
        start_date: body.start_date || null,
        end_date: body.end_date || null,
      };
      restaurant.staff.push(created);
      return {
        ok: true,
        status: 201,
        json: async () => ({ success: true, data: created }),
      };
    }
    const staffMatch = pathname.match(/^\/staff\/([^/]+)$/);
    if (staffMatch && method === 'PUT') {
      const existing = restaurant.staff.find((row) => row.id === staffMatch[1]);
      if (!existing) throw new Error(`Unknown staff record: ${staffMatch[1]}`);
      const updated = {
        ...existing,
        ...body,
        start_date: body.start_date === '' ? null : body.start_date ?? existing.start_date ?? existing.start ?? null,
        end_date: body.end_date === '' ? null : body.end_date ?? existing.end_date ?? existing.end ?? null,
      };
      Object.assign(existing, updated);
      return {
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: updated }),
      };
    }
    if (pathname === '/staff/me/preferences' && options.method === 'PUT') {
      Object.assign(actor, JSON.parse(options.body));
      return {
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: actor }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ success: true, data: data(path) }),
    };
  };
  fixture.requests = requests;
  return fixture;
}

module.exports = { apiFixture };

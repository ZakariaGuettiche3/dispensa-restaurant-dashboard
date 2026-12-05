const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const { apiFixture } = require('./apiFixture.cjs');

const html = fs.readFileSync('dist/index.html', 'utf8');
const bundle = fs.readFileSync('dist/app.js', 'utf8');

async function createWorkspace() {
  const { sampleRestaurant } = await import('../src/data/seedRestaurant.js');
  const { Dispensa } = await import('../src/domain/index.js');
  const restaurant = sampleRestaurant('2026-11-20', Dispensa);
  const actor = restaurant.staff.find((staff) => staff.role === 'owner');
  restaurant.expenses = [
    {
      id: 'expense-unknown',
      text: 'Historical expense',
      category: 'electricity',
      amount: 1000,
      date: '2026-12-01',
      status: null,
      archived: false,
      actor: actor.id,
    },
    {
      id: 'expense-paid',
      text: 'Paid expense',
      category: 'water',
      amount: 2000,
      date: '2026-12-02',
      status: 'paid',
      archived: false,
      actor: actor.id,
    },
    {
      id: 'expense-unpaid',
      text: 'Unpaid expense',
      category: 'rent',
      amount: 3000,
      date: '2026-12-03',
      status: 'unpaid',
      archived: false,
      actor: actor.id,
    },
  ];

  const requests = [];
  const fixture = apiFixture(restaurant, actor);
  const fetch = async (path, options = {}) => {
    const url = new URL(path, 'http://localhost');
    const pathname = url.pathname.replace(/^\/api/, '');
    const method = options.method || 'GET';
    if (method === 'PUT' && /^\/expenses\/[^/]+$/.test(pathname)) {
      const body = JSON.parse(options.body);
      const id = pathname.split('/').at(-1);
      const expense = restaurant.expenses.find((row) => row.id === id);
      requests.push({ method, pathname, body });
      Object.assign(expense, {
        category: body.category,
        amount: Math.round(body.amount * 100),
        date: body.date,
        text: body.title,
        note: body.note,
        due: body.due_date || '',
        paidDate: body.paid_date || '',
      });
      if (Object.hasOwn(body, 'status')) expense.status = body.status;
      return {
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: { id } }),
      };
    }
    return fixture(path, options);
  };

  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only' });
  const w = dom.window;
  w.scrollTo = () => {};
  w.matchMedia = () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  });
  w.structuredClone = structuredClone;
  w.fetch = fetch;
  w.eval(bundle);
  await waitFor(() => w.document.querySelector('.app'), 'authenticated workspace loads');
  return { dom, restaurant, requests };
}

async function waitFor(condition, message) {
  for (let attempt = 0; attempt < 200 && !condition(); attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.ok(condition(), message);
}

async function openExpenses(w) {
  w.history.replaceState(null, '', '/dashboard/expenses');
  w.dispatchEvent(new w.PopStateEvent('popstate'));
  await waitFor(() => w.document.querySelector('form') || w.document.querySelector('tbody tr'), 'expenses screen renders');
}

function metricValues(document) {
  return [...document.querySelectorAll('.metric')].map((metric) => [
    metric.querySelector('.tinylabel').textContent,
    metric.querySelector('.big').textContent,
  ]);
}

test('expense register displays all three statuses and excludes unknown from paid and unpaid totals', async () => {
  const { dom } = await createWorkspace();
  const w = dom.window;
  try {
    await openExpenses(w);
    const document = w.document;
    assert.deepEqual(metricValues(document), [
      ['Recorded expenses', '€50.00'],
      ['Paid', '€20.00'],
      ['Outstanding', '€30.00'],
    ]);
    assert.equal(document.querySelectorAll('tbody tr').length, 3);
    assert.match(document.body.textContent, /Historical expense/);
    assert.match(document.body.textContent, /Not recorded/);
    assert.match(document.body.textContent, /Paid expense/);
    assert.match(document.body.textContent, /Unpaid expense/);
  } finally {
    w.close();
  }
});

test('editing unknown status preserves it, while explicit paid and unpaid selections are saved', async () => {
  const { dom, restaurant, requests } = await createWorkspace();
  const w = dom.window;
  const document = w.document;
  const edit = async (status, count, { text, category, amount } = {}) => {
    const statusSelect = document.querySelector('select[name="status"]');
    assert.ok(statusSelect, 'expense status selector is rendered');
    statusSelect.value = status;
    if (text !== undefined) document.querySelector('[name="text"]').value = text;
    if (category !== undefined) document.querySelector('[name="category"]').value = category;
    if (amount !== undefined) document.querySelector('[name="amount"]').value = amount;
    document.querySelector('form[data-form="expenseSave"]').dispatchEvent(
      new w.Event('submit', { bubbles: true, cancelable: true }),
    );
    await waitFor(() => requests.length === count, `expense update ${count} is sent`);
  };

  try {
    await openExpenses(w);
    const unknownRow = [...document.querySelectorAll('tbody tr')].find((row) =>
      row.textContent.includes('Historical expense'),
    );
    assert.ok(unknownRow, 'unknown-status expense is in the register');
    unknownRow.click();
    await waitFor(() => document.querySelector('form[data-form="expenseSave"]'), 'expense editor opens');
    assert.equal(document.querySelector('select[name="status"]').value, 'notRecorded');

    await edit('notRecorded', 1, {
      text: 'Updated historical expense',
      category: 'water',
      amount: '12.50',
    });
    assert.equal(Object.hasOwn(requests[0].body, 'status'), false);
    assert.equal(requests[0].body.title, 'Updated historical expense');
    assert.equal(requests[0].body.note, 'Updated historical expense');
    assert.equal(requests[0].body.category, 'water');
    assert.equal(requests[0].body.amount, 12.5);
    assert.equal(restaurant.expenses[0].status, null);

    await waitFor(
      () => document.querySelector('select[name="status"]')?.value === 'notRecorded',
      'unknown status remains after workspace reload',
    );
    await edit('paid', 2);
    assert.equal(requests[1].body.status, 'paid');
    assert.equal(restaurant.expenses[0].status, 'paid');

    await waitFor(
      () => document.querySelector('select[name="status"]')?.value === 'paid',
      'paid status is shown after workspace reload',
    );
    await edit('unpaid', 3);
    assert.equal(requests[2].body.status, 'unpaid');
    assert.equal(restaurant.expenses[0].status, 'unpaid');
  } finally {
    w.close();
  }
});

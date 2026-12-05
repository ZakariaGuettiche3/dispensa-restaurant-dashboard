const assert = require('node:assert/strict');
const { test } = require('node:test');

test('unsupported receipt notes and expense attachments are rejected before API requests', async () => {
  const [{ workspaceService }, { session }] = await Promise.all([
    import('../src/api/workspace.js'),
    import('../src/state/session.js'),
  ]);
  const originalFetch = globalThis.fetch;
  const originalModel = session.model;
  let requests = 0;
  globalThis.fetch = async () => {
    requests += 1;
    return { ok: true, status: 201, json: async () => ({ success: true, data: { id: 'unexpected' } }) };
  };
  session.model = {
    config: { id: '10000000-0000-4000-8000-000000000001' },
    actor: { id: '10000000-0000-4000-8000-000000000002', role: 'owner' },
  };
  try {
    await assert.rejects(
      workspaceService.call('receive', { reason: 'Invoice price differs' }),
      /Price-difference notes are not supported/,
    );
    await assert.rejects(
      workspaceService.call('expenseSave', {
        category: 'rent',
        amount: 100,
        date: '2026-12-02',
        file: { name: 'invoice.pdf', mime: 'application/pdf', b64: 'dGVzdA==' },
      }),
      /Expense attachments are not supported/,
    );
    await assert.rejects(
      workspaceService.call('expenseSave', {
        category: 'rent',
        amount: 100,
        date: '2026-12-02',
        removeFile: true,
      }),
      /Expense attachments are not supported/,
    );
    assert.equal(requests, 0, 'unsupported data must not produce a success-shaped API response');
  } finally {
    globalThis.fetch = originalFetch;
    session.model = originalModel;
  }
});

test('manager staff updates submit profile fields without sending restricted role or status changes', async () => {
  const [{ workspaceService }, { session }] = await Promise.all([
    import('../src/api/workspace.js'),
    import('../src/state/session.js'),
  ]);
  const originalFetch = globalThis.fetch;
  const originalModel = session.model;
  let request;
  globalThis.fetch = async (_url, options) => {
    request = { method: options.method, body: JSON.parse(options.body) };
    return {
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: { id: '10000000-0000-4000-8000-000000000003' },
      }),
    };
  };
  session.model = {
    config: { id: '10000000-0000-4000-8000-000000000001' },
    actor: { id: '10000000-0000-4000-8000-000000000002', role: 'manager' },
  };
  try {
    const id = await workspaceService.call('staffSave', {
      id: '10000000-0000-4000-8000-000000000003',
      name: 'Updated staff',
      email: 'staff@example.test',
      role: 'owner',
      access: ['staff'],
      status: 'inactive',
      position: 'Chef',
      address: '2 Test Street',
      phone: '+390009876',
      start: '2025-01-15',
      end: '',
    });
    assert.equal(id, '10000000-0000-4000-8000-000000000003');
    assert.equal(request.method, 'PUT');
    assert.equal(request.body.position, 'Chef');
    assert.equal(request.body.address, '2 Test Street');
    assert.equal(request.body.phone, '+390009876');
    assert.equal(request.body.start_date, '2025-01-15');
    assert.equal(request.body.end_date, '');
    assert.equal(Object.hasOwn(request.body, 'role'), false);
    assert.equal(Object.hasOwn(request.body, 'access'), false);
    assert.equal(Object.hasOwn(request.body, 'status'), false);
  } finally {
    globalThis.fetch = originalFetch;
    session.model = originalModel;
  }
});

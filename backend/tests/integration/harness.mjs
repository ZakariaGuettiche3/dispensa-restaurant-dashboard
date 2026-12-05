import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const backendRoot = fileURLToPath(new URL('../..', import.meta.url));

function docker(args, options = {}) {
  try {
    return execFileSync('docker', args, {
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
      ...options,
    }).trim();
  } catch (error) {
    const details = [error.stderr, error.stdout].filter(Boolean).join('\n').trim();
    throw new Error(`docker ${args[0]} failed${details ? `: ${details}` : ''}`, { cause: error });
  }
}

function applySql(containerName, sqlPath) {
  const result = spawnSync(
    'docker',
    [
      'exec',
      '-i',
      containerName,
      'psql',
      '-X',
      '-v',
      'ON_ERROR_STOP=1',
      '-U',
      'dispensa_test',
      '-d',
      'dispensa_test',
    ],
    {
      input: readFileSync(sqlPath, 'utf8'),
      encoding: 'utf8',
    },
  );
  if (result.status !== 0) {
    throw new Error(
      `Failed to apply ${path.relative(backendRoot, sqlPath)} to the disposable test database:\n${result.stderr || result.stdout}`,
    );
  }
}

async function closeServer(server) {
  if (!server?.listening) return;
  server.closeAllConnections?.();
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

export async function createIntegrationHarness() {
  const containerName = `dispensa-it-${randomUUID().replaceAll('-', '')}`;
  const password = randomBytes(24).toString('hex');
  let containerCreated = false;
  let server;
  let pool;

  try {
    docker([
      'run',
      '--rm',
      '--detach',
      '--name',
      containerName,
      '--publish',
      '127.0.0.1::5432',
      '--tmpfs',
      '/var/lib/postgresql/data:rw,nosuid,nodev,size=1g',
      '--env',
      'POSTGRES_USER=dispensa_test',
      '--env',
      `POSTGRES_PASSWORD=${password}`,
      '--env',
      'POSTGRES_DB=dispensa_test',
      'postgres:16-alpine',
    ]);
    containerCreated = true;

    const mounts = JSON.parse(docker(['inspect', '--format', '{{json .Mounts}}', containerName]));
    assert.ok(
      mounts.every((mount) => mount.Type === 'tmpfs' && mount.Destination === '/var/lib/postgresql/data'),
      'The test container must not use a persistent or shared Docker volume',
    );

    let ready = false;
    for (let attempt = 0; attempt < 90; attempt++) {
      try {
        docker([
          'exec',
          containerName,
          'pg_isready',
          '-U',
          'dispensa_test',
          '-d',
          'dispensa_test',
        ]);
        ready = true;
        break;
      } catch {
        await delay(250);
      }
    }
    if (!ready) {
      const logs = docker(['logs', containerName]).split('\n').slice(-80).join('\n');
      throw new Error(`Disposable PostgreSQL did not become ready:\n${logs}`);
    }

    const binding = docker(['port', containerName, '5432/tcp']);
    const port = Number(binding.split(':').at(-1));
    if (!Number.isInteger(port) || port < 1) {
      throw new Error(`Could not determine the disposable PostgreSQL port from ${binding}`);
    }

    const schemaPath = path.join(backendRoot, 'migrations', 'schema.sql');
    const integrationMigrationPath = path.join(
      backendRoot,
      'migrations',
      '20261201_integration_workflows.sql',
    );
    const ingredientMigrationPath = path.join(
      backendRoot,
      'migrations',
      '20261202_ingredient_min_qty.sql',
    );
    const kioskMigrationPath = path.join(
      backendRoot,
      'migrations',
      '20261203_self_service_kiosk.sql',
    );
    const categoriesMigrationPath = path.join(
      backendRoot,
      'migrations',
      '20261203_categories_customization.sql',
    );
    const fixCategoryFkPath = path.join(
      backendRoot,
      'migrations',
      '20261203_fix_category_fk_delete.sql',
    );
    const categoryFieldsMigrationPath = path.join(
      backendRoot,
      'migrations',
      '20261204_category_remove_fields_add_image.sql',
    );
    applySql(containerName, schemaPath);
    applySql(containerName, integrationMigrationPath);
    applySql(containerName, ingredientMigrationPath);
    applySql(containerName, kioskMigrationPath);
    applySql(containerName, categoriesMigrationPath);
    applySql(containerName, fixCategoryFkPath);
    applySql(containerName, categoryFieldsMigrationPath);

    process.env.DATABASE_URL =
      `postgresql://dispensa_test:${password}@127.0.0.1:${port}/dispensa_test`;
    process.env.ACCESS_TOKEN_SECRET = randomBytes(32).toString('hex');
    process.env.REFRESH_TOKEN_SECRET = randomBytes(32).toString('hex');
    process.env.NODE_ENV = 'test';

    const [{ createApp }, database] = await Promise.all([
      import('../../src/app.ts'),
      import('../../src/config/db.ts'),
    ]);
    pool = database.pool;
    const databaseCheck = await pool.query('SELECT current_database() AS name');
    assert.equal(databaseCheck.rows[0].name, 'dispensa_test');

    server = createApp().listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const baseUrl = `http://127.0.0.1:${address.port}/api`;

    async function api(endpoint, { method = 'GET', token, cookie, body } = {}) {
      const headers = {};
      if (token) headers.authorization = `Bearer ${token}`;
      if (cookie) headers.cookie = cookie.startsWith('refresh_token=') ? cookie : `refresh_token=${cookie}`;
      if (body !== undefined) headers['content-type'] = 'application/json';
      const response = await fetch(`${baseUrl}${endpoint}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await response.text();
      const payload = text ? JSON.parse(text) : {};
      return {
        status: response.status,
        body: payload,
        data: payload.data,
        error: payload.error,
        headers: response.headers,
      };
    }

    async function registerOwner(label) {
      const email = `${label}-${randomUUID()}@integration.test`;
      const password = `Test-${randomUUID()}`;
      const response = await api('/auth/register', {
        method: 'POST',
        body: {
          restaurant_name: `Integration ${label}`,
          name: `${label} Owner`,
          email,
          password,
        },
      });
      assert.equal(response.status, 201, response.error);
      const cookieHeader = response.headers.get('set-cookie') || '';
      const cookie = cookieHeader.match(/refresh_token=([^;]+)/)?.[1];
      assert.ok(cookie, 'Registration must issue a refresh cookie');
      return {
        email,
        password,
        staff: response.data.staff,
        restaurantId: response.data.staff.restaurant_id,
        accessToken: response.data.accessToken,
        refreshToken: cookie,
      };
    }

    async function login(email, password) {
      const response = await api('/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      assert.equal(response.status, 200, response.error);
      const cookieHeader = response.headers.get('set-cookie') || '';
      const cookie = cookieHeader.match(/refresh_token=([^;]+)/)?.[1];
      assert.ok(cookie, 'Login must issue a refresh cookie');
      return {
        staff: response.data.staff,
        accessToken: response.data.accessToken,
        refreshToken: cookie,
      };
    }

    return {
      api,
      pool,
      query: (text, values) => pool.query(text, values),
      registerOwner,
      login,
      async close() {
        await closeServer(server);
        await pool.end();
        if (containerCreated) docker(['rm', '--force', containerName]);
      },
    };
  } catch (error) {
    await closeServer(server).catch(() => {});
    await pool?.end().catch(() => {});
    if (containerCreated) {
      try {
        docker(['rm', '--force', containerName]);
      } catch {}
    }
    throw error;
  }
}

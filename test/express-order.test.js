import {describe, it, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {calculateOrderTotal} from '../src/pricing.js';

const root = fileURLToPath(new URL('..', import.meta.url));

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const {port} = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function startServer(port, dbPath) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [join(root, 'server.js')], {
      cwd: root,
      env: {...process.env, PORT: String(port), DB_PATH: dbPath},
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stderr = '';
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error(`Server did not start in time. stderr: ${stderr}`));
    }, 10000);

    child.stdout.on('data', (chunk) => {
      if (chunk.toString().includes(`http://localhost:${port}`)) {
        clearTimeout(timeout);
        resolve(child);
      }
    });

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    child.on('exit', (code) => {
      clearTimeout(timeout);
      reject(new Error(`Server exited early with code ${code}. stderr: ${stderr}`));
    });
  });
}

async function stopServer(proc) {
  if (proc && proc.exitCode === null) {
    await new Promise((resolve) => {
      proc.once('exit', resolve);
      proc.kill();
    });
  }
}

function addDays(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

describe('Shared pricing: calculateOrderTotal', () => {
  it('tính đúng giá giặt gấp cho ví dụ 3 kg và 5 kg giặt sấy', () => {
    assert.equal(calculateOrderTotal('wash_dry', 3, true), 78000);
    assert.equal(calculateOrderTotal('wash_dry', 5, true), 117000);
  });

  it('cộng thêm 30% sau khi đã giảm 10% cho mọi dịch vụ từ 5 kg trở lên', () => {
    assert.equal(calculateOrderTotal('wash', 5, false), 67500);
    assert.equal(calculateOrderTotal('wash', 5, true), 87750);
    assert.equal(calculateOrderTotal('wash_iron', 2, true), 78000);
    assert.equal(calculateOrderTotal('wash_iron', 5, true), 175500);
  });
});

describe('API: Nhận giặt gấp (express orders)', () => {
  let baseUrl;
  let tempDir;
  let serverProc;

  before(async () => {
    const port = await getFreePort();
    baseUrl = `http://127.0.0.1:${port}`;
    tempDir = mkdtempSync(join(tmpdir(), 'laundry-express-test-'));
    serverProc = await startServer(port, join(tempDir, 'test.db'));
  });

  after(async () => {
    await stopServer(serverProc);
    if (tempDir) rmSync(tempDir, {recursive: true, force: true});
  });

  it('tạo phiếu giặt sấy 3 kg gấp: tổng 78.000 đ, express=true, hẹn trả trong ngày', async () => {
    const res = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({
        customer: 'Anh Minh',
        phone: '0902000111',
        service: 'wash_dry',
        weight: 3,
        express: true,
      }),
    });

    assert.equal(res.status, 201);
    const order = await res.json();
    assert.equal(order.total, 78000);
    assert.equal(order.express, true);
    assert.equal(order.pickupDate, order.receivedDate);
  });

  it('tạo phiếu giặt sấy 5 kg gấp: giảm 10% rồi cộng 30% = 117.000 đ, hẹn trả trong ngày', async () => {
    const res = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({
        customer: 'Chị Lan',
        phone: '0902000222',
        service: 'wash_dry',
        weight: 5,
        express: true,
      }),
    });

    assert.equal(res.status, 201);
    const order = await res.json();
    assert.equal(order.total, 117000);
    assert.equal(order.express, true);
    assert.equal(order.pickupDate, order.receivedDate);
  });

  it('phiếu thường (express=false hoặc bỏ trống): không cộng 30%, hẹn trả sau 2 ngày', async () => {
    const omittedRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({
        customer: 'Anh Tuấn',
        phone: '0902000333',
        service: 'wash_dry',
        weight: 3,
      }),
    });
    assert.equal(omittedRes.status, 201);
    const omittedOrder = await omittedRes.json();
    assert.equal(omittedOrder.total, 60000);
    assert.equal(omittedOrder.express, false);
    assert.equal(omittedOrder.pickupDate, addDays(omittedOrder.receivedDate, 2));

    const falseRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({
        customer: 'Chị Hoa',
        phone: '0902000444',
        service: 'wash_dry',
        weight: 5,
        express: false,
      }),
    });
    assert.equal(falseRes.status, 201);
    const falseOrder = await falseRes.json();
    assert.equal(falseOrder.total, 90000);
    assert.equal(falseOrder.express, false);
    assert.equal(falseOrder.pickupDate, addDays(falseOrder.receivedDate, 2));
  });

  it('GET /api/orders và POST /api/orders/:id/status đều trả về trường express boolean', async () => {
    const listRes = await fetch(`${baseUrl}/api/orders?q=${encodeURIComponent('Anh Minh')}`);
    assert.equal(listRes.status, 200);
    const list = await listRes.json();
    assert.equal(list.length, 1);
    assert.equal(list[0].express, true);

    const statusRes = await fetch(`${baseUrl}/api/orders/${list[0].id}/status`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({status: 'washing'}),
    });
    assert.equal(statusRes.status, 200);
    const updated = await statusRes.json();
    assert.equal(updated.status, 'washing');
    assert.equal(updated.express, true);
  });
});

describe('Migration: Tương thích ngược với shop.db schema cũ (chưa có cột express)', () => {
  let baseUrl;
  let tempDir;
  let serverProc;

  before(async () => {
    const port = await getFreePort();
    baseUrl = `http://127.0.0.1:${port}`;
    tempDir = mkdtempSync(join(tmpdir(), 'laundry-legacy-db-test-'));
    const legacyDbPath = join(tempDir, 'legacy.db');

    // Tạo DB theo schema cũ chưa có cột express
    const legacyDb = new DatabaseSync(legacyDbPath);
    legacyDb.exec(`CREATE TABLE orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer TEXT, phone TEXT, service TEXT, weight REAL, total INTEGER,
      status TEXT, received_date TEXT, pickup_date TEXT, delivered_date TEXT
    )`);
    legacyDb
      .prepare(
        'INSERT INTO orders (customer,phone,service,weight,total,status,received_date,pickup_date,delivered_date) VALUES (?,?,?,?,?,?,?,?,?)',
      )
      .run('Khách Cũ', '0909999888', 'wash', 3, 45000, 'received', '2026-12-20', '2026-12-22', null);
    legacyDb.close();

    serverProc = await startServer(port, legacyDbPath);
  });

  after(async () => {
    await stopServer(serverProc);
    if (tempDir) rmSync(tempDir, {recursive: true, force: true});
  });

  it('giữ nguyên dữ liệu cũ (giá, ngày hẹn trả, express=false) và cho phép tạo phiếu gấp mới', async () => {
    const listRes = await fetch(`${baseUrl}/api/orders`);
    assert.equal(listRes.status, 200);
    const orders = await listRes.json();
    assert.equal(orders.length, 1);
    assert.equal(orders[0].customer, 'Khách Cũ');
    assert.equal(orders[0].total, 45000);
    assert.equal(orders[0].pickupDate, '2026-12-22');
    assert.equal(orders[0].express, false);

    const createRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({
        customer: 'Khách Mới Gấp',
        phone: '0909999777',
        service: 'wash_dry',
        weight: 3,
        express: true,
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.express, true);
    assert.equal(created.total, 78000);
    assert.equal(created.pickupDate, created.receivedDate);
  });
});

import {describe, it, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {fileURLToPath} from 'node:url';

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

describe('Bug #7: Giảm giá 10% cho đơn từ 5 kg trở lên', () => {
  let port;
  let baseUrl;
  let tempDir;
  let serverProc;

  before(async () => {
    port = await getFreePort();
    baseUrl = `http://127.0.0.1:${port}`;
    tempDir = mkdtempSync(join(tmpdir(), 'laundry-shop-test-'));
    const dbPath = join(tempDir, 'test.db');
    serverProc = await startServer(port, dbPath);
  });

  after(async () => {
    if (serverProc && serverProc.exitCode === null) {
      await new Promise((resolve) => {
        serverProc.once('exit', resolve);
        serverProc.kill();
      });
    }
    if (tempDir) {
      rmSync(tempDir, {recursive: true, force: true});
    }
  });

  it('tạo phiếu giặt sấy đúng 5 kg phải được giảm 10% (90.000 đ thay vì 100.000 đ)', async () => {
    const res = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({
        customer: 'Chị Hạnh Test',
        phone: '0901000999',
        service: 'wash_dry',
        weight: 5,
      }),
    });

    assert.equal(res.status, 201);
    const order = await res.json();
    assert.equal(order.total, 90000);
  });

  it('tạo phiếu đúng 5 kg cho các dịch vụ khác (giặt, giặt ủi) cũng phải được giảm 10%', async () => {
    const cases = [
      {service: 'wash', weight: 5, expected: 67500},
      {service: 'wash_iron', weight: 5, expected: 135000},
    ];

    for (const c of cases) {
      const res = await fetch(`${baseUrl}/api/orders`, {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({
          customer: `Khách ${c.service}`,
          phone: '0901000888',
          service: c.service,
          weight: c.weight,
        }),
      });

      assert.equal(res.status, 201);
      const order = await res.json();
      assert.equal(
        order.total,
        c.expected,
        `Dịch vụ ${c.service} ${c.weight} kg phải có total=${c.expected}, nhận được ${order.total}`,
      );
    }
  });

  it('các mốc lân cận 5 kg: dưới 5 kg không giảm, trên 5 kg giảm 10%', async () => {
    const underRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({
        customer: 'Khách 4.9kg',
        phone: '0901000777',
        service: 'wash_dry',
        weight: 4.9,
      }),
    });
    assert.equal(underRes.status, 201);
    const underOrder = await underRes.json();
    assert.equal(underOrder.total, 98000);

    const overRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({
        customer: 'Khách 5.1kg',
        phone: '0901000778',
        service: 'wash_dry',
        weight: 5.1,
      }),
    });
    assert.equal(overRes.status, 201);
    const overOrder = await overRes.json();
    assert.equal(overOrder.total, 91800);
  });

  it('phiếu mẫu của Chị Hạnh (giặt sấy 5 kg) trong CSDL phải có thành tiền 90.000 đ', async () => {
    const res = await fetch(`${baseUrl}/api/orders?q=${encodeURIComponent('Chị Hạnh')}`);
    assert.equal(res.status, 200);
    const orders = await res.json();
    const hanh = orders.find((o) => o.customer === 'Chị Hạnh' && o.phone === '0901000444');
    assert.ok(hanh, 'Phải tìm thấy phiếu của Chị Hạnh');
    assert.equal(hanh.weight, 5);
    assert.equal(hanh.service, 'wash_dry');
    assert.equal(hanh.total, 90000);
  });
});

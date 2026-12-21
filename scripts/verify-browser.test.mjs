import { test } from 'vitest';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openBrowser, serveBrowser } from './verify-browser.mjs';

test('verification uses a dedicated local browser only while registered', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-browser-'));
  const original = process.env.CHROME_PATH;
  const file = path.join(dir, 'endpoint');
  t.onTestFinished(() => {
    fs.rmSync(dir, { recursive: true, force: true });
    if (original) process.env.CHROME_PATH = original;
    else delete process.env.CHROME_PATH;
  });
  process.env.CHROME_PATH = process.execPath;
  const server = new EventEmitter();
  server.wsEndpoint = () => 'ws://127.0.0.1:12345/abc123';
  const driver = {
    launch: async options => options.executablePath,
    launchServer: async options => {
      assert.equal(options.host, '127.0.0.1');
      assert.equal(options.port, 0);
      return server;
    },
    connect: async endpoint => endpoint,
  };
  assert.equal(await openBrowser(driver, file), process.execPath);
  await serveBrowser(driver, file);
  assert.equal(await openBrowser(driver, file), server.wsEndpoint());
  server.emit('close');
  assert.equal(await openBrowser(driver, file), process.execPath);
  fs.writeFileSync(file, 'ws://example.com:12345/abc');
  await assert.rejects(openBrowser(driver, file), /Invalid local/);
});

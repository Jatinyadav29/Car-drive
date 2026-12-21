import { chromium } from 'playwright-core';
import fs from 'node:fs';

const BROWSERS = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
];

function findBrowser() {
  if (process.env.CHROME_PATH) {
    if (fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
    throw new Error(`CHROME_PATH does not exist: ${process.env.CHROME_PATH}`);
  }
  const candidates = [...BROWSERS, chromium.executablePath()];
  const found = candidates.find((p) => p && fs.existsSync(p));
  if (found) return found;
  throw new Error(`No Chromium-based browser found. Set CHROME_PATH. Tried:\n  ${candidates.join('\n  ')}`);
}

const defaultEndpointFile = 'node_modules/.bentle-playwright';
const launchOptions = () => ({
  executablePath: findBrowser(),
  headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});

export async function serveBrowser(driver = chromium, endpointFile = defaultEndpointFile) {
  const server = await driver.launchServer({ ...launchOptions(), host: '127.0.0.1', port: 0 });
  const endpoint = server.wsEndpoint();
  try {
    fs.writeFileSync(endpointFile, endpoint, { mode: 0o600, flag: 'wx' });
  } catch (error) {
    await server.close();
    if (error.code === 'EEXIST') throw new Error('A test browser is already registered. Stop it first. If it crashed, remove ' + endpointFile);
    throw error;
  }
  const cleanup = () => {
    if (fs.existsSync(endpointFile) && fs.readFileSync(endpointFile, 'utf8') === endpoint) fs.unlinkSync(endpointFile);
  };
  server.once('close', cleanup);
  process.once('exit', cleanup);
  console.log('Test browser ready. Run npm run verify in the project. Press Ctrl+C here to stop.');
}

export async function openBrowser(driver = chromium, endpointFile = defaultEndpointFile) {
  if (fs.existsSync(endpointFile)) {
    const endpoint = fs.readFileSync(endpointFile, 'utf8');
    if (!/^ws:\/\/127\.0\.0\.1:\d+\/[a-zA-Z0-9_-]+$/.test(endpoint)) throw new Error('Invalid local Playwright endpoint.');
    console.log('Using the dedicated local Playwright browser');
    return driver.connect(endpoint, { timeout: 10000 }).catch(error => {
      throw new Error('Cannot reach test browser. Restart npm run verify:browser. If it crashed, remove ' + endpointFile, { cause: error });
    });
  }
  const options = launchOptions();
  console.log('Launching', options.executablePath);
  try {
    return await driver.launch(options);
  } catch (error) {
    throw new Error('Browser launch failed. In a regular Terminal, run npm run verify:browser and leave it running, then retry npm run verify.', { cause: error });
  }
}

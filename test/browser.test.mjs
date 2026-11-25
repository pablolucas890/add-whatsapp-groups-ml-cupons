import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';

function connectDevTools(browser) {
  let nextId = 0;
  let buffer = '';
  const pending = new Map();

  browser.stdio[4].setEncoding('utf8');
  browser.stdio[4].on('data', (chunk) => {
    buffer += chunk;
    const packets = buffer.split('\0');
    buffer = packets.pop();
    for (const packet of packets) {
      const { id, result, error } = JSON.parse(packet);
      const request = pending.get(id);
      if (!request) continue;
      if (error) request.reject(new Error(`${request.method}: ${error.message}`));
      else request.resolve(result);
      pending.delete(id);
    }
  });
  browser.on('exit', () => {
    for (const request of pending.values()) request.reject(new Error('Chromium saiu durante o teste.'));
    pending.clear();
  });

  return (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { method, resolve, reject });
    browser.stdio[3].write(`${JSON.stringify({ id, method, params, sessionId })}\0`, (error) => {
      if (!error) return;
      pending.delete(id);
      reject(error);
    });
  });
}

async function waitForCondition(check, timeout = 8_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const value = await check();
    if (value) return value;
    await delay(100);
  }
  assert.fail('A página não atingiu o estado esperado.');
}

const fixtureForm = `<!doctype html><html lang="pt-BR"><meta charset="utf-8">
  <header><button type="button" onclick="location.href='/controle-incorreto'">Inserir</button></header>
  <button type="button" onclick="location.assign('/cupons?meus')">Meus cupons</button>
  <button type="button" onclick="document.querySelector('dialog').showModal()">Inserir código</button>
  <dialog>
    <h2>Cupons</h2>
    <div>
      <input type="text" placeholder="Inserir código do cupom">
      <button type="button" disabled>Inserir</button>
    </div>
    <p role="alert"></p>
  </dialog>
  <script>
    const input = document.querySelector('dialog input');
    const button = document.querySelector('dialog button');
    const feedback = document.querySelector('[role=alert]');
    input.addEventListener('input', () => {
      button.disabled = !input.value;
      feedback.textContent = '';
    });
    button.addEventListener('click', async () => {
      const response = await fetch('/cupons', { method: 'POST', body: new URLSearchParams({ code: input.value }) });
      if (response.status === 422) feedback.textContent = 'O cupom é inválido.';
      if (response.status === 201) location.assign('/cupons?meus');
    });
  </script>`;

const variant = process.env.CUPONS_TEST_VARIANT ?? 'chrome';

async function prepareExtension(directory, site) {
  assert.ok(['chrome', 'firefox'].includes(variant), 'Escolha chrome ou firefox em CUPONS_TEST_VARIANT.');
  const folder = variant === 'firefox' ? 'extension-firefox' : 'extension';
  await cp(new URL(`../${folder}/`, import.meta.url), directory, { recursive: true });
  const manifestPath = join(directory, 'manifest.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  manifest.host_permissions = ['http://127.0.0.1/*'];

  // Chromium can exercise the Firefox code through its extension page and worker.
  const panelPath = variant === 'firefox' ? manifest.sidebar_action.default_panel : manifest.side_panel.default_path;
  if (variant === 'firefox') {
    const [script] = manifest.background.scripts;
    manifest.background = { service_worker: script, type: manifest.background.type };
    delete manifest.sidebar_action;
    delete manifest.browser_specific_settings;
  }
  await writeFile(manifestPath, JSON.stringify(manifest));

  const siteModule = join(directory, 'mercado-livre.mjs');
  const source = await readFile(siteModule, 'utf8');
  await writeFile(siteModule, source.replace('https://www.mercadolivre.com.br', site));
  return panelPath;
}

function createCouponSite() {
  const state = { sent: [], signedIn: true, landingVisits: 0 };
  const server = createServer(async (request, response) => {
    const html = (content) => response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(content);
    if (request.url === '/cupons?meus') return html('<main><h1>Meus cupons</h1></main>');
    if (request.url !== '/cupons') return response.writeHead(404).end();

    if (!state.signedIn) return html('<form><label>Senha <input type="password"></label></form>');
    if (request.method === 'GET') {
      state.landingVisits++;
      return html(fixtureForm);
    }

    let body = '';
    for await (const chunk of request) body += chunk;
    const code = new URLSearchParams(body).get('code');
    state.sent.push(code);
    await delay(400);
    if (code === 'RECUSADO') return response.writeHead(422).end();
    if (code === 'SEMRETORNO') return response.writeHead(204).end();
    response.writeHead(201).end();
  });
  return { state, server };
}

test(`envia cupons na variante ${variant} em um perfil descartável do Chromium`, { timeout: 60_000 }, async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'apply-cupons-'));
  const extension = join(directory, 'extension');
  const profile = join(directory, 'profile');
  const { state, server } = createCouponSite();
  let browser;
  t.after(async () => {
    if (browser?.pid && browser.exitCode === null && !browser.signalCode) {
      browser.kill();
      await once(browser, 'exit');
    }
    if (server.listening) {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
    await rm(directory, { recursive: true, force: true });
  });

  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const site = `http://127.0.0.1:${server.address().port}`;
  const panelPath = await prepareExtension(extension, site);
  await mkdir(profile);

  const extraArguments = process.env.CUPONS_TEST_NO_SANDBOX === '1' ? ['--no-sandbox'] : [];
  browser = spawn(process.env.CHROMIUM_PATH ?? 'chromium', [
    '--headless', '--no-first-run', '--disable-background-networking', '--disable-dev-shm-usage',
    '--remote-debugging-pipe', '--enable-unsafe-extension-debugging', `--user-data-dir=${profile}`,
    ...extraArguments, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const send = connectDevTools(browser);
  const started = once(browser, 'spawn');
  await started;
  const { id } = await send('Extensions.loadUnpacked', { path: extension });
  const panelUrl = `chrome-extension://${id}/${panelPath}`;
  const { targetId } = await send('Target.createTarget', { url: panelUrl });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });

  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression, returnByValue: true, awaitPromise: true,
    }, sessionId);
    assert.equal(exceptionDetails, undefined, exceptionDetails?.exception?.description);
    return result.value;
  };
  await waitForCondition(() => evaluate('document.readyState === "complete" && !!document.querySelector("textarea")'));
  await send('Emulation.setDeviceMetricsOverride', { width: 300, height: 640, deviceScaleFactor: 1, mobile: false }, sessionId);
  if (variant === 'chrome') {
    await waitForCondition(() => evaluate('chrome.sidePanel.getPanelBehavior().then((behavior) => behavior.openPanelOnActionClick)'));
  }

  const { targetId: couponTabId } = await send('Target.createTarget', { url: `${site}/cupons` });
  const { sessionId: couponSession } = await send('Target.attachToTarget', { targetId: couponTabId, flatten: true });
  await waitForCondition(async () => {
    const { result } = await send('Runtime.evaluate', {
      expression: 'document.querySelector("dialog")?.matches(":defined")',
      returnByValue: true,
    }, couponSession);
    return result.value;
  });
  const opened = await send('Runtime.evaluate', {
    expression: 'document.querySelector("dialog").showModal()',
  }, couponSession);
  assert.equal(opened.exceptionDetails, undefined);

  const paste = (text) => evaluate(`{
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', ${JSON.stringify(text)});
    document.querySelector('textarea').dispatchEvent(new ClipboardEvent('paste', { clipboardData, cancelable: true }));
  }`);
  const statusIncludes = (text, timeout) => waitForCondition(() => evaluate(
    `document.querySelector('.status').textContent.includes(${JSON.stringify(text)})`,
  ), timeout);
  const addCoupons = () => evaluate('document.querySelector(".submit").click()');

  await paste('Por apenas: R$1.165,50');
  await statusIncludes('Nenhum cupom');
  assert.deepEqual(state.sent, []);

  await paste('Use o cupom: CONFIRMADO');
  assert.equal(await evaluate('document.querySelector(".coupon-code")?.textContent'), 'CONFIRMADO');
  assert.equal(await evaluate('document.querySelector("textarea").readOnly'), false);
  assert.deepEqual(state.sent, []);
  await addCoupons();
  await statusIncludes('Enviando CONFIRMADO');
  await paste('Use o cupom: CONFIRMADO');
  await statusIncludes('CONFIRMADO · Cupom adicionado.');
  assert.deepEqual(state.sent, ['CONFIRMADO']);
  assert.equal(state.landingVisits, 1, 'reutiliza o formulário que já estava aberto');
  const { targetInfo } = await send('Target.getTargetInfo', { targetId: couponTabId });
  assert.equal(targetInfo.url, `${site}/cupons?meus`);
  assert.equal(await evaluate('document.querySelector("textarea").value'), '');

  await paste('RECUSADO');
  assert.deepEqual(state.sent, ['CONFIRMADO']);
  await evaluate('document.querySelector("textarea").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, cancelable: true }))');
  assert.equal(await evaluate('document.querySelector("textarea").readOnly'), false);
  await addCoupons();
  await statusIncludes('código é inválido');
  assert.equal(await evaluate('document.querySelector("textarea").value'), 'RECUSADO');

  await paste('🎟️ 10% OFF acima de R$199: PRIMEIRO\nCupom: RECUSADO\nUse o cupom: SEGUNDO\nCupom: PRIMEIRO');
  await statusIncludes('3 cupons encontrados');
  assert.deepEqual(state.sent, ['CONFIRMADO', 'RECUSADO']);
  assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
  await evaluate('document.querySelector(".coupons button").click()');
  await statusIncludes('PRIMEIRO · Cupom adicionado.');
  await addCoupons();
  await statusIncludes('1 confirmado · 1 recusado.');
  assert.deepEqual(state.sent, ['CONFIRMADO', 'RECUSADO', 'PRIMEIRO', 'RECUSADO', 'SEGUNDO']);
  assert.equal((await send('Target.getTargetInfo', { targetId: couponTabId })).targetInfo.url, `${site}/cupons?meus`);
  await send('Target.closeTarget', { targetId: couponTabId });

  state.signedIn = false;
  await paste('Cupom: PRECISALOGIN');
  await addCoupons();
  await statusIncludes('Entre na sua conta');
  assert.equal(await evaluate('document.querySelector(".market-link").hidden'), false);
  assert.equal(await evaluate('document.querySelector("textarea").value'), 'Cupom: PRECISALOGIN');
  assert.equal(state.sent.includes('PRECISALOGIN'), false);

  state.signedIn = true;
  await paste('Cupom: SEMRETORNO');
  await addCoupons();
  await waitForCondition(() => state.sent.includes('SEMRETORNO'));
  assert.equal(await evaluate('document.querySelector(".submit").disabled'), true);
  await addCoupons();
  await statusIncludes('não confirmou o envio', 5_000);
  assert.equal(await evaluate('document.querySelector(".submit").disabled'), false);
  assert.equal(state.sent.filter((code) => code === 'SEMRETORNO').length, 1);

  await paste('Cupom: PROXIMO');
  await addCoupons();
  await statusIncludes('PROXIMO · Cupom adicionado.');
  assert.equal(state.sent.at(-1), 'PROXIMO');
  assert.equal(await evaluate('location.href'), panelUrl);
  const { targetInfos } = await send('Target.getTargets');
  assert.equal(targetInfos.some((target) => target.url.startsWith(site)), false);
});

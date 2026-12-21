import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

// The one prompt the site asks people to hand to an agent.
const agentPrompt = readFileSync(new URL('../src/agent-prompt.txt', import.meta.url), 'utf8').trim();
const normalize = (text: string) => text.replace(/\s+/g, ' ').trim();

// Starlight's search button is named "Search" but also shows a "Ctrl K"
// shortcut hint, which axe 4.14's label-content-name-mismatch rule reports.
// The markup is Starlight's, not ours: skip only that rule on only that
// button so every other check still runs against it.
type AxeResults = Awaited<ReturnType<AxeBuilder['analyze']>>;

const starlightSearchButton = 'button[data-open-modal=""]';

function seriousViolations(results: AxeResults) {
  return results.violations
    .filter((violation) => ['serious', 'critical'].includes(violation.impact ?? ''))
    .map((violation) =>
      violation.id === 'label-content-name-mismatch'
        ? { ...violation, nodes: violation.nodes.filter((node) => node.target.join(' ') !== starlightSearchButton) }
        : violation,
    )
    .filter((violation) => violation.nodes.length > 0);
}

test('homepage leads with the agent prompt, keeps the manual path, and has a keyboard-accessible demo', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'From Rust source to decoded trace.' })).toBeVisible();

  // Agent is the default way in; the installer is one tab away.
  const start = page.getByRole('tablist', { name: 'How to start' });
  await expect(start.getByRole('tab', { name: 'Agent' })).toHaveAttribute('aria-selected', 'true');
  const hero = page.locator('.hero');
  const phone = await page.evaluate(() => matchMedia('(max-width: 760px)').matches);
  const launch = hero.getByRole('link', { name: phone ? 'Try Playground' : 'Launch Playground' });
  await expect(launch).toBeInViewport();
  await expect(launch).toHaveAttribute('href', phone ? 'https://play.labcoat.sh/?example=counter&mode=browser' : 'https://play.labcoat.sh/');
  await expect(hero.getByRole('button', { name: 'Copy agent prompt' })).toBeVisible();
  await expect(hero.getByRole('button', { name: 'Copy install command' })).toBeHidden();
  // Just the button: the text appears only when the clipboard is unavailable.
  await expect(hero.locator('.agent-prompt-text')).toBeHidden();

  await start.getByRole('tab', { name: 'Agent' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(start.getByRole('tab', { name: 'Manual' })).toBeFocused();
  await expect(start.getByRole('tab', { name: 'Manual' })).toHaveAttribute('aria-selected', 'true');
  await expect(hero.getByRole('button', { name: 'Copy install command' })).toBeVisible();
  await expect(hero.getByRole('button', { name: 'Copy agent prompt' })).toBeHidden();
  await page.keyboard.press('Home');
  await expect(hero.getByRole('button', { name: 'Copy agent prompt' })).toBeVisible();

  await expect(page.getByRole('link', { name: /Run the quick start/ })).toHaveAttribute('href', '/docs/getting-started/quickstart/');
  await expect(page.getByRole('link', { name: /View source/ })).toHaveAttribute('href', 'https://github.com/jonatns/labcoat');
  await expect(page.getByLabel('Stable release compatibility')).toHaveCount(0);
  for (const name of ['Docs', 'GitHub']) {
    await expect(page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name, exact: true })).toBeVisible();
  }
  for (const id of ['network', 'systems', 'agents']) {
    await expect(page.locator(`#${id} h2`)).toBeVisible();
  }

  const demo = page.locator('.hero-demo');
  const tabs = demo.getByRole('tab');
  await tabs.first().focus();
  await expect(tabs.first()).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(demo.getByRole('tabpanel')).toHaveCount(1);
  await expect(demo.getByRole('tabpanel').locator('[data-terminal-command]')).toHaveText('labcoat test');
  const focusOutline = await tabs.nth(1).evaluate((element) => getComputedStyle(element).outlineStyle);
  expect(focusOutline).not.toBe('none');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(tabs.last()).toHaveAttribute('aria-selected', 'true');
});

test('Playground links open the matching starter in browser mode', async ({ page }) => {
  const exampleUrl = (id: string) => `https://play.labcoat.sh/?example=${id}&mode=browser`;
  const main = page.locator('main');
  const open = main.getByRole('link', { name: /Open in Playground/ });

  await page.goto('/docs/');
  await expect(page.locator('nav.sidebar a[href="https://play.labcoat.sh/"]')).toContainText('Playground');
  await expect(page.locator('nav.sidebar a[href="/docs/playground/"]')).toHaveCount(1);
  await expect(open).toHaveAttribute('href', exampleUrl('counter'));
  await page.locator('a[rel="next"]').click();
  await expect(page).toHaveURL('/docs/playground/');
  await expect(page.locator('a[rel="prev"]')).toHaveAttribute('href', '/docs/');
  await expect(open).toHaveAttribute('href', exampleUrl('counter'));
  for (const name of ['Counter', 'Token', 'Poll', 'Calculator']) {
    const link = main.locator('table').getByRole('link', { name, exact: true });
    await expect(link).toHaveAttribute('href', exampleUrl(name.toLowerCase()));
  }
  const examples = main.locator('.table-scroll').filter({ hasText: 'Calculator' });
  await expect(examples).toHaveCount(1);
  expect(await examples.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);

  for (const slug of ['installation', 'quickstart']) {
    await page.goto(`/docs/getting-started/${slug}/`);
    await expect(main.getByRole('link', { name: 'Try Labcoat in your browser' })).toHaveAttribute('href', exampleUrl('counter'));
  }
  for (const [slug, example] of Object.entries({
    'first-contract': 'counter',
    'web-app': 'counter',
    'upgradeable-contract': 'counter',
    orbitals: 'token',
    'token-exchange': 'token',
  })) {
    await page.goto(`/docs/tutorials/${slug}/`);
    await expect(open).toHaveAttribute('href', exampleUrl(example));
  }
});

test('theme choice is shared between the homepage and the docs', async ({ page }) => {
  await page.goto('/');
  const initial = await page.locator('html').getAttribute('data-theme');
  await page.getByRole('button', { name: 'Switch color theme' }).click();
  const selected = initial === 'light' ? 'dark' : 'light';
  await expect(page.locator('html')).toHaveAttribute('data-theme', selected);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', selected);
  await page.goto('/docs/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', selected);
});

test('the agent prompt is copied exactly, from the keyboard, and the copy is announced', async ({ page }) => {
  await page.addInitScript(() => {
    const copied: string[] = [];
    Object.defineProperty(window, '__copied', { value: copied });
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: (text: string) => { copied.push(text); return Promise.resolve(); } },
    });
  });
  await page.goto('/');
  for (const region of ['.hero', '.closing']) {
    // The button's name is its text, which changes while it reports the
    // copy, so find it by where it is.
    const button = page.locator(`${region} .agent-prompt button`);
    await expect(button).toHaveAccessibleName('Copy agent prompt');
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(button).toContainText('Copied');
    await expect(page.getByRole('status')).toHaveText('Copied to the clipboard.');
    await expect(button).not.toContainText('Copied');
  }
  const copied = await page.evaluate(() => (window as unknown as { __copied: string[] }).__copied);
  // Byte for byte the canonical prompt: one line that points at a file.
  expect(copied).toEqual([agentPrompt, agentPrompt]);
  expect(agentPrompt).not.toContain('\n');
  expect(agentPrompt).toMatch(/^Read and follow https:\/\/labcoat\.sh\/agent-onboarding\/SKILL\.md /);
});

test('the agent prompt is selected in full when the clipboard is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) } });
  });
  await page.goto('/');
  const button = page.locator('.hero .agent-prompt button');
  await button.click();
  await expect(button).toContainText('Selected');
  await expect(page.locator('.hero .agent-prompt-text')).toBeVisible();
  await expect(page.getByRole('status')).toContainText('The text is selected');
  const selected = await page.evaluate(() => window.getSelection()?.toString() ?? '');
  expect(normalize(selected)).toBe(normalize(agentPrompt));
});

test('the agent prompt wraps inside the page when the clipboard is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) } });
  });
  await page.goto('/');
  for (const region of ['.hero', '.closing']) {
    await page.locator(`${region} .agent-prompt button`).click();
    const text = page.locator(`${region} .agent-prompt-text`);
    await expect(text).toBeVisible();
    const overflow = await text.evaluate((element) => element.scrollWidth - element.clientWidth);
    expect(overflow, region).toBeLessThanOrEqual(1);
    const box = await text.boundingBox();
    const viewport = page.viewportSize();
    expect(box && viewport && box.x >= 0 && box.x + box.width <= viewport.width, region).toBeTruthy();
  }
});

test('the manual install command can be copied, or is selected when the clipboard is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) } });
  });
  await page.goto('/');
  await page.getByRole('tab', { name: 'Manual' }).click();
  const button = page.getByRole('button', { name: 'Copy install command' });
  await button.click();
  await expect(button).toContainText('Selected');
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe('curl -fsSL https://labcoat.sh/install | sh');
});

test('the prompt points agents at the onboarding skill, which is the agent guide as Markdown', async ({ page, request }) => {
  const served = await (await request.get('/agent-prompt.txt')).text();
  expect(served.trim()).toBe(agentPrompt);

  await page.goto('/docs/getting-started/agent-onboarding/');
  await expect(page.getByRole('heading', { level: 1, name: 'Start with an agent' })).toBeVisible();
  // In the sidebar's Start here group (a drawer on small screens).
  await expect(page.locator('nav.sidebar a[href="/docs/getting-started/agent-onboarding/"]')).toHaveCount(1);
  // People read the same prompt there that the homepage copies.
  expect(normalize(await page.locator('main pre').first().innerText())).toBe(agentPrompt);

  // The prompt names one file, served as Markdown: fetched with curl, the
  // HTML page is mostly navigation markup.
  const file = agentPrompt.match(/https:\/\/labcoat\.sh(\/\S+)/)?.[1];
  expect(file).toBe('/agent-onboarding/SKILL.md');
  const response = await request.get(file!);
  expect(response.headers()['content-type']).toContain('text/markdown');
  const skill = await response.text();
  expect(skill).not.toContain('<html');
  expect(skill).toMatch(/^---\nname: labcoat-onboarding\ndescription: /);
  // Links work for an agent that fetched the file on its own.
  expect(skill).not.toMatch(/\]\(\/(?!\/)/);
  // Every step and the report, in order.
  const headings = [...skill.matchAll(/^## (.+)$/gm)].map((match) => match[1]);
  expect(headings).toEqual([
    'How to use this procedure',
    '1. Platform',
    '2. Install the CLI',
    '3. Prerequisites',
    '4. Local network settings',
    '5. Create the project',
    '6. Run the Counter starter',
    '7. Report',
  ]);
  // After init, commands come from the project's own files, which match the
  // installed release.
  expect(skill).toContain('labcoat init');
  expect(skill).toContain('AGENTS.md');
  expect(skill).not.toContain('labcoat deploy');
  expect(skill).toContain('decoded.uint');

  // Prompts handed out before the skill existed still reach the procedure.
  const legacy = await (await request.get('/docs/getting-started/agent-onboarding.md.txt')).text();
  expect(legacy).toContain('## 2. Install the CLI');

  for (const route of ['/llms.txt', '/skill.md']) {
    expect(await (await request.get(route)).text(), route).toContain('https://labcoat.sh/agent-onboarding/SKILL.md');
  }
});

test('every page has no serious accessibility violations or horizontal overflow, in both themes', async ({ page, request }) => {
  test.setTimeout(180_000);
  const sitemap = await (await request.get('/sitemap-0.xml')).text();
  const routes = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]).pathname);
  expect(routes.length).toBeGreaterThan(10);
  for (const theme of ['dark', 'light']) {
    await page.addInitScript((value) => localStorage.setItem('starlight-theme', value), theme);
    for (const route of routes) {
      // networkidle: Expressive Code makes scrollable code blocks focusable after load.
      await page.goto(route, { waitUntil: 'networkidle' });
      await expect(page.locator('html'), `${route} theme`).toHaveAttribute('data-theme', theme);
      const results = await new AxeBuilder({ page }).analyze();
      expect(seriousViolations(results), `${theme} ${route}`).toEqual([]);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${theme} ${route} horizontal overflow`).toBeLessThanOrEqual(1);
    }
  }
});

test('documentation and agent surfaces are published', async ({ page, request }) => {
  await page.goto('/docs/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Labcoat documentation');
  await expect(page.locator('.sl-banner')).toContainText('These docs track the current main branch. Run labcoat docs --llm for the reference bundled with your installed version.');

  const docsLogos = page.locator('.site-title img');
  await expect(docsLogos).toHaveCount(2);
  await page.locator('html').evaluate((element) => { element.dataset.theme = 'dark'; });
  await expect(docsLogos.nth(0)).toBeVisible();
  await expect(docsLogos.nth(1)).toBeHidden();
  await page.locator('html').evaluate((element) => { element.dataset.theme = 'light'; });
  await expect(docsLogos.nth(0)).toBeHidden();
  await expect(docsLogos.nth(1)).toBeVisible();

  for (const route of ['/llms.txt', '/llms-full.txt', '/agent-prompt.txt', '/agent-onboarding/SKILL.md', '/docs/getting-started/agent-onboarding.md.txt', '/docs/index.md.txt', '/docs/labcoat-network/', '/docs/reference/stability/', '/reference/cli.json', '/skill.md', '/install', '/og.svg', '/og.png']) {
    const response = await request.get(route);
    expect(response.ok(), route).toBeTruthy();
  }
});

test('reduced motion turns off smooth scrolling', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const behavior = await page.locator('html').evaluate((element) => getComputedStyle(element).scrollBehavior);
  expect(behavior).toBe('auto');
});

test('fonts are self-hosted', async ({ page }) => {
  const fontRequests: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'font') fontRequests.push(request.url());
  });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  expect(fontRequests.length).toBeGreaterThan(0);
  expect(fontRequests.every((url) => new URL(url).origin === 'http://127.0.0.1:4321')).toBeTruthy();
});

test('content remains readable when web fonts are blocked', async ({ page }) => {
  let blockedFonts = 0;
  await page.route(/\.(?:woff2?|ttf)(?:\?.*)?$/, (route) => route.abort());
  page.on('request', (request) => {
    if (request.resourceType() === 'font') blockedFonts += 1;
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(blockedFonts).toBeGreaterThan(0);
  const family = await page.locator('body').evaluate((element) => getComputedStyle(element).fontFamily);
  expect(family).toContain('system-ui');
});

const { chromium } = require('playwright');
const SHOTS = process.env.SHOTS || require('path').join(__dirname, '../docs/screenshots');
const B = process.env.BASE_URL || 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error('FAIL: ' + m); console.log('PASS:', m); };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));

  await page.goto(B + '/capital');
  ok(page.url().endsWith('/login'), 'signed-out user is sent to login');
  await page.screenshot({ path: SHOTS + '/01-login.png' });

  await page.fill('#email', 'demo@oneseven.local'); await page.fill('#password', 'wrong-pass');
  await page.click('button:has-text("Sign in")');
  await page.getByText('Email or password is incorrect.').waitFor();
  ok(true, 'wrong password shows an error');
  await page.fill('#password', 'demo12345'); await page.click('button:has-text("Sign in")');
  await page.waitForURL('**/home'); ok(true, 'demo user signs in');

  await page.goto(B + '/capital'); await page.getByText('Leads by stage').waitFor();
  await page.screenshot({ path: SHOTS + '/02-capital-dashboard.png', fullPage: true });
  ok(true, 'Capital dashboard renders');

  await page.goto(B + '/capital/leads/new');
  await page.fill('#applicantName', 'Test Applicant');
  await page.fill('#phone', '9876543210');
  await page.selectOption('#loanType', 'BUSINESS');
  await page.fill('#amountRequested', '1000000');
  await page.selectOption('#lenderId', { label: 'Sahyadri NBFC' });
  await page.selectOption('#partnerId', { label: 'Shree Ganesh Associates' });
  await page.click('button:has-text("Create lead")');
  await page.waitForURL(/\/capital\/leads\/c/);
  const leadUrl = page.url();
  ok(await page.getByRole('heading', { name: 'Test Applicant' }).isVisible(), 'lead is created and detail opens');
  ok(await page.getByText('0 of 7 verified').isVisible(), 'business-loan document checklist has 7 items');

  const move = async (stage, fill) => {
    await page.selectOption('#stage', stage);
    if (fill) await page.fill(fill[0], fill[1]);
    await page.click('button:has-text("Update stage")');
    await page.waitForTimeout(800);
  };
  await move('CONTACTED'); await move('LOGGED_IN');
  await page.selectOption('#stage', 'SANCTIONED'); await page.click('button:has-text("Update stage")');
  await page.waitForTimeout(500);
  ok((await page.locator('#sanctionedAmount:invalid').count()) === 1, 'sanction needs an amount');
  await page.fill('#sanctionedAmount', '900000'); await page.click('button:has-text("Update stage")'); await page.waitForTimeout(800);
  await move('DISBURSED');
  await page.reload();
  ok(await page.getByText('This lead is closed.').isVisible(), 'lead reaches Disbursed');
  // 1.5% of 9,00,000 = 13,500 ; partner 0.5% = 4,500 ; net 9,000
  ok(await page.getByText('₹13,500').isVisible() && await page.getByText('₹9,000').first().isVisible(), 'commission is 13,500 gross / 9,000 net');

  await page.fill('#text', 'Customer confirmed receipt of funds.');
  await page.click('button:has-text("Add note")'); await page.waitForTimeout(800);
  ok(await page.getByText('Customer confirmed receipt of funds.').isVisible(), 'note is added to activity');
  await page.locator('form[aria-label="Status of PAN card"] button:has-text("Verified")').click(); await page.waitForTimeout(800);
  ok(await page.getByText('1 of 7 verified').isVisible(), 'document can be marked verified');
  await page.screenshot({ path: SHOTS + '/03-lead-detail.png', fullPage: true });

  await page.goto(B + '/capital/payouts');
  ok(await page.getByRole('link', { name: 'Test Applicant' }).isVisible(), 'disbursed lead appears in payouts');
  await page.screenshot({ path: SHOTS + '/04-payouts.png', fullPage: true });
  await page.goto(B + '/capital/pipeline');
  await page.screenshot({ path: SHOTS + '/05-pipeline.png', fullPage: true });
  await page.goto(B + '/capital/leads');
  await page.screenshot({ path: SHOTS + '/06-leads.png', fullPage: true });
  await page.goto(B + '/apps');
  await page.screenshot({ path: SHOTS + '/07-all-apps.png', fullPage: true });

  // Second organisation must not see the first one's data.
  const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p2 = await ctx2.newPage();
  await p2.goto(B + '/signup');
  await p2.fill('#name', 'Other Owner'); await p2.fill('#organisation', 'Other Co');
  await p2.fill('#email', `other${Date.now()}@example.com`); await p2.fill('#password', 'password123');
  await p2.click('button:has-text("Create account")'); await p2.waitForURL('**/home');
  ok(true, 'new organisation signs up with a Capital trial');
  const r = await p2.goto(leadUrl);
  ok(r.status() === 404, 'other organisation gets 404 on the first org\'s lead');
  await p2.goto(B + '/capital/leads');
  ok(await p2.getByText('No leads yet.').isVisible(), 'other organisation sees an empty lead list');
  await p2.goto(B + '/settings/activity');
  ok(p2.url().endsWith('/settings/activity'), 'owner can open activity log');

  // Mobile layout
  const m = await browser.newContext({ ...require('playwright').devices['iPhone 13'] });
  const mp = await m.newPage();
  await mp.goto(B + '/login'); await mp.fill('#email', 'demo@oneseven.local'); await mp.fill('#password', 'demo12345');
  await mp.click('button:has-text("Sign in")'); await mp.waitForURL('**/home');
  await mp.goto(B + '/capital');
  const wide = [];
  for (const u of ['/home', '/apps', '/capital', '/capital/leads', '/capital/leads/new', leadUrl.replace(B, ''), '/capital/pipeline',
    '/capital/lenders', '/capital/partners', '/capital/payouts', '/settings/profile', '/settings/team', '/settings/activity']) {
    await mp.goto(B + u);
    const over = await mp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (over > 0) wide.push(`${u} (+${over}px)`);
  }
  await mp.goto(B + '/capital');
  ok(wide.length === 0, 'no sideways scrolling on any phone screen' + (wide.length ? ': ' + wide.join(', ') : ''));
  await mp.screenshot({ path: SHOTS + '/08-mobile-dashboard.png', fullPage: true });

  ok(errors.length === 0, 'no browser errors' + (errors.length ? ': ' + errors.join('; ') : ''));
  await browser.close();
})().catch(e => { console.error(e.message); process.exit(1); });

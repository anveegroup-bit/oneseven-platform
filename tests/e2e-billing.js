/* Billing & Payments: GST invoices, quotes, payment links, customer-reported payments, confirmations. */
const { chromium, devices } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
const B = process.env.BASE_URL || 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error('FAIL: ' + m); console.log('PASS:', m); };
const money = (s) => Number(String(s).replace(/[^\d.]/g, ''));

async function signIn(page, email, pw = 'demo12345') {
  await page.goto(B + '/login'); await page.fill('#email', email); await page.fill('#password', pw);
  await page.click('form button:has-text("Sign in")'); await page.waitForURL('**/home');
}

async function newInvoice(p, customer, itemName, qty) {
  await p.goto(B + '/billing/invoices/new');
  const val = await p.locator('#customer option', { hasText: customer }).first().getAttribute('value');
  await p.selectOption('#customer', val);
  await p.selectOption('#pick-0', { label: itemName });
  await p.fill('#q-0', String(qty));
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await (await browser.newContext()).newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await signIn(p, 'demo@oneseven.local');

  await p.goto(B + '/billing');
  ok(await p.getByRole('heading', { name: 'Money owed to you' }).isVisible(), 'billing dashboard shows ageing');
  ok(await p.getByRole('heading', { name: /GST on sales/ }).isVisible(), 'billing dashboard shows GST summary');

  // ── Customer validation
  await p.goto(B + '/billing/customers');
  await p.fill('#name', 'Bad GSTIN Co'); await p.fill('#gstin', '27AAPFU0939F1ZX');
  await p.click('button:has-text("Add customer")');
  await p.getByText("That GSTIN doesn't look right").waitFor();
  ok(true, 'invalid GSTIN check digit is rejected');
  await p.fill('#name', 'Konkan Exports'); await p.fill('#gstin', ''); await p.selectOption('#stateCode', '30'); await p.fill('#email', `konkan${Date.now()}@example.com`);
  await p.click('button:has-text("Add customer")'); await p.getByText('Konkan Exports added.').waitFor();
  ok(true, 'customer added');

  // ── Inter-state invoice (Goa customer, Maharashtra business) → IGST
  await newInvoice(p, 'Konkan Exports', 'Document verification', 3);
  ok(await p.getByText('IGST (inter-state)').isVisible(), 'editor detects inter-state supply');
  const totalsText = await p.locator('section[aria-label=Totals]').innerText();
  ok(/IGST[\s\S]*₹810\.00/.test(totalsText) && /Total[\s\S]*₹5,310\.00/.test(totalsText), 'live total: 3 × ₹1,500 + 18% IGST = ₹5,310');
  await p.click('button:has-text("Save and issue invoice")');
  await p.waitForURL(/\/billing\/docs\//);
  const invUrl = p.url();
  const inv = await db.billDoc.findUnique({ where: { id: invUrl.split('/').pop() } });
  ok(/^INV\/\d{4}-\d{2}\/\d{4}$/.test(inv.number) && inv.status === 'ISSUED', `invoice issued with number ${inv.number}`);
  ok(Number(inv.igst) === 810 && Number(inv.cgst) === 0 && Number(inv.total) === 5310, 'stored IGST and total are correct');
  ok(await p.getByText('Rupees Five Thousand Three Hundred Ten Only').isVisible(), 'amount in words on the invoice');

  // ── Intra-state invoice → CGST + SGST, numbering increments
  await newInvoice(p, 'Kulkarni', 'Project report preparation', 1);
  ok(await p.getByText('CGST + SGST (same state)').isVisible(), 'editor detects same-state supply');
  await p.click('button:has-text("Save and issue invoice")'); await p.waitForURL(/\/billing\/docs\//);
  const inv2 = await db.billDoc.findUnique({ where: { id: p.url().split('/').pop() } });
  ok(Number(inv2.cgst) === 2250 && Number(inv2.sgst) === 2250 && Number(inv2.total) === 29500, 'CGST 2,250 + SGST 2,250 on ₹25,000');
  ok(Number(inv2.number.slice(-4)) === Number(inv.number.slice(-4)) + 1, 'invoice numbers are sequential');

  // ── Record payments: overpayment blocked, part payment works
  await p.fill('#amount', '30000'); await p.fill('#reference', 'UTR11112222');
  ok(await p.locator('#amount:invalid').count() === 1, 'form blocks paying more than the balance');
  await p.locator('#amount').evaluate((el) => el.removeAttribute('max'));
  await p.click('button:has-text("Record payment")');
  await p.getByText(/more than the/).waitFor();
  ok(true, 'server also rejects overpayment');
  await p.fill('#amount', '10000'); await p.click('button:has-text("Record payment")');
  await p.getByText('Payment of ₹10,000 recorded.').waitFor();
  ok((await db.billDoc.findUnique({ where: { id: inv2.id } })).status === 'PARTIAL', 'part payment marks invoice part paid');

  // ── Email with pay link, customer pays via link and reports UTR
  await p.goto(invUrl);
  await p.click('button:has-text("Email to customer")');
  await p.getByText(/Emailed to konkan/).waitFor();
  const mail = await db.outboundEmail.findFirst({ where: { subject: { contains: inv.number } }, orderBy: { createdAt: 'desc' } });
  const payUrl = mail.text.match(/https?:\/\/\S+\/pay\/\S+/)[0].replace(/^https?:\/\/[^/]+/, B);
  ok(!!payUrl, 'invoice email contains a payment link');
  const cust = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
  cust.on('pageerror', (e) => errors.push(e.message));
  await cust.goto(payUrl);
  ok(await cust.locator('[role=img][aria-label^="UPI QR code"] svg').count() === 1, 'payment page shows a UPI QR code');
  ok(await cust.getByText('₹5,310.00').first().isVisible(), 'payment page shows amount due');
  const upiHref = await cust.getByRole('link', { name: 'Open UPI app' }).getAttribute('href');
  ok(upiHref.startsWith('upi://pay?pa=demofinserv%40okhdfcbank') && upiHref.includes('am=5310.00'), 'UPI app link has payee and amount');
  ok(await cust.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'payment page fits a phone');
  const utr = String(Date.now()).slice(-12);
  await cust.fill('#reference', utr);
  await cust.click('button:has-text("I\'ve paid")');
  await cust.getByText(/Thank you. We've told the business/).waitFor();
  ok(true, 'customer reports payment with UTR');
  const cust2 = await (await browser.newContext()).newPage();
  await cust2.goto(payUrl); await cust2.fill('#reference', utr); await cust2.click('button:has-text("I\'ve paid")');
  await cust2.getByText('A payment with this reference has already been reported.').waitFor();
  ok(true, 'the same UTR cannot be reported twice');
  ok((await db.billDoc.findUnique({ where: { id: inv.id } })).status === 'ISSUED', 'invoice stays unpaid until staff confirm');

  await p.goto(invUrl);
  await p.getByRole('heading', { name: 'Payment reported by the customer' }).waitFor();
  await p.getByRole('button', { name: new RegExp(`Confirm .*UTR ${utr}`) }).click();
  await p.waitForTimeout(800);
  ok((await db.billDoc.findUnique({ where: { id: inv.id } })).status === 'PAID', 'confirming marks the invoice paid');
  await cust.reload();
  ok(await cust.getByText('This invoice is fully paid. Thank you!').isVisible(), 'payment page shows paid');

  // ── Quote → invoice
  await p.goto(B + '/billing/quotes?f=open');
  await p.locator('table a').first().click();
  await p.waitForURL(/\/billing\/docs\//);
  const quoteId = p.url().split('/').pop();
  await p.click('button:has-text("Convert to invoice")');
  await p.waitForURL((u) => !u.toString().endsWith(quoteId));
  const conv = await db.billDoc.findUnique({ where: { id: p.url().split('/').pop() } });
  const quote = await db.billDoc.findUnique({ where: { id: quoteId } });
  ok(conv.type === 'INVOICE' && conv.status === 'DRAFT' && Number(conv.total) === Number(quote.total) && quote.status === 'CONVERTED', 'quote converts to a draft invoice with the same total');
  await p.click('text=Edit draft'); await p.waitForURL(/\/edit$/);
  await p.fill('#q-0', '2'); await p.click('button:has-text("Save and issue invoice")');
  await p.waitForURL(/\/billing\/docs\/[^/]+$/);
  ok((await db.billDoc.findUnique({ where: { id: conv.id } })).status === 'ISSUED', 'draft can be edited and issued');

  // ── Payment request (no invoice)
  await p.goto(B + '/payments/requests');
  await p.fill('#payerName', 'Asha Patil'); await p.fill('#amount', '2500'); await p.fill('#purpose', 'Site visit fee');
  await p.click('button:has-text("Create request")'); await p.getByText('Request created.').waitFor();
  const reqUrl = (await p.locator('#paylink').first().inputValue()).replace(/^https?:\/\/[^/]+/, B);
  const payer = await (await browser.newContext()).newPage();
  await payer.goto(reqUrl);
  ok(await payer.getByRole('heading', { name: 'Site visit fee' }).isVisible(), 'payment request page opens');
  const utr2 = String(Date.now() + 7).slice(-12);
  await payer.fill('#reference', utr2); await payer.click('button:has-text("I\'ve paid")');
  await payer.getByText(/Thank you/).waitFor();
  await p.goto(B + '/payments');
  await p.getByRole('button', { name: new RegExp(`Confirm .*UTR ${utr2}`) }).click();
  await p.waitForTimeout(800);
  const req = await db.paymentRequest.findFirst({ where: { purpose: 'Site visit fee' }, orderBy: { createdAt: 'desc' } });
  ok(req.status === 'PAID', 'confirming a request payment marks the request paid');
  await p.goto(B + '/payments');
  ok(await p.getByRole('heading', { name: 'This month by method' }).isVisible(), 'collections dashboard renders');

  // ── Permissions and isolation
  const agent = await (await browser.newContext()).newPage();
  await signIn(agent, 'rahul@oneseven.local');
  await agent.goto(B + `/billing/docs/${inv2.id}`);
  ok((await agent.locator('#rec-h').count()) === 0, 'agents cannot record payments');
  const other = await (await browser.newContext()).newPage();
  await other.goto(B + '/signup');
  await other.fill('#name', 'Other Owner'); await other.fill('#organisation', 'Other Co');
  await other.fill('#email', `other${Date.now()}@example.com`); await other.fill('#password', 'password123');
  await other.click('button:has-text("Create account")'); await other.waitForURL('**/home');
  await other.goto(B + '/apps/billing'); await other.click('button:has-text("Start free trial")'); await other.waitForURL(B + '/billing');
  ok(await other.getByText('Add your business details to start billing').isVisible(), 'new organisation is asked for business details first');
  const r = await other.goto(B + `/billing/docs/${inv.id}`);
  ok(r.status() === 404, "another organisation gets 404 on this organisation's invoice");
  await other.goto(B + '/pay/not-a-real-token');
  ok(await other.getByText("This payment link isn't valid.").isVisible(), 'unknown payment link shows a clear message');

  // ── Phone widths
  const ph = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
  await signIn(ph, 'demo@oneseven.local');
  const wide = [];
  for (const u of ['/billing', '/billing/invoices', '/billing/quotes', '/billing/invoices/new', `/billing/docs/${inv2.id}`, '/billing/customers', '/billing/items', '/billing/settings', '/payments', '/payments/requests']) {
    await ph.goto(B + u);
    const over = await ph.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (over > 0) wide.push(`${u} (+${over}px)`);
  }
  ok(wide.length === 0, 'no sideways scrolling on billing and payments phone screens' + (wide.length ? ': ' + wide.join(', ') : ''));

  ok(errors.length === 0, 'no browser errors' + (errors.length ? ': ' + errors.join('; ') : ''));
  await browser.close(); await db.$disconnect();
})().catch(async (e) => { console.error(e.message); await db.$disconnect(); process.exit(1); });

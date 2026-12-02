/* Tests uploads, invites, password reset and email-code sign-in. Run with the app on BASE_URL and SMTP_URL unset. */
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const path = require('path');
const db = new PrismaClient();
const B = process.env.BASE_URL || 'http://localhost:3000';
const FIX = path.join(__dirname, 'fixtures');
const ok = (c, m) => { if (!c) throw new Error('FAIL: ' + m); console.log('PASS:', m); };
const lastMail = async (to) => (await db.outboundEmail.findFirst({ where: { to }, orderBy: { createdAt: 'desc' } }));

async function signIn(page, email, pw) {
  await page.goto(B + '/login');
  await page.fill('#email', email); await page.fill('#password', pw);
  await page.click('form button:has-text("Sign in")'); await page.waitForURL('**/home');
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const owner = await (await browser.newContext()).newPage();
  owner.on('pageerror', (e) => errors.push(e.message));
  await signIn(owner, 'demo@oneseven.local', 'demo12345');

  // ── Document upload
  const lead = await db.lead.findFirst({ where: { applicantName: 'Sanjay Pawar' } });
  await owner.goto(`${B}/capital/leads/${lead.id}`);
  const panForm = owner.locator('form[aria-label="Upload PAN card"]');
  await panForm.locator('input[type=file]').setInputFiles(path.join(FIX, 'fake.pdf'));
  await panForm.getByRole('button', { name: 'Upload' }).click();
  await owner.getByText('Upload a PDF, JPG, PNG or WebP file.').waitFor();
  ok(true, 'a file that is not really a PDF is rejected');
  await panForm.locator('input[type=file]').setInputFiles(path.join(FIX, 'pan.pdf'));
  await panForm.getByRole('button', { name: 'Upload' }).click();
  await owner.getByRole('link', { name: 'pan.pdf' }).waitFor();
  ok(true, 'PDF uploads and appears under PAN card');
  const panStatus = await owner.locator('form[aria-label="Status of PAN card"] button[aria-pressed=true]').innerText();
  ok(panStatus === 'Received' || panStatus === 'Verified', `PAN status moves on from Pending (now ${panStatus})`);
  const href = await owner.getByRole('link', { name: 'pan.pdf' }).getAttribute('href');
  const res = await owner.request.get(B + href);
  ok(res.status() === 200 && (await res.body()).subarray(0, 5).toString() === '%PDF-', 'owner can download the file');
  ok(await owner.getByText(/Uploaded PAN card: pan\.pdf/).isVisible(), 'upload is logged in activity');

  // another organisation cannot download it
  const other = await (await browser.newContext()).newPage();
  await other.goto(B + '/signup');
  await other.fill('#name', 'Other Owner'); await other.fill('#organisation', 'Other Co');
  await other.fill('#email', `other${Date.now()}@example.com`); await other.fill('#password', 'password123');
  await other.click('button:has-text("Create account")'); await other.waitForURL('**/home');
  ok((await other.request.get(B + href)).status() === 404, 'another organisation gets 404 for the file');
  ok((await (await browser.newContext()).request.get(B + href)).status() === 404, 'signed-out request gets 404 for the file');

  await owner.getByRole('button', { name: 'Delete pan.pdf' }).click();
  await owner.getByRole('link', { name: 'pan.pdf' }).waitFor({ state: 'detached' });
  ok((await owner.request.get(B + href)).status() === 404, 'deleted file is gone');

  // ── Invite by email
  const inviteEmail = `new.agent.${Date.now()}@example.com`;
  await owner.goto(B + '/settings/team');
  await owner.fill('#email', inviteEmail); await owner.fill('#name', 'Neha Agent');
  await owner.selectOption('#role', 'AGENT');
  await owner.click('button:has-text("Send invitation")');
  await owner.getByText(`Invitation sent to ${inviteEmail}.`).waitFor();
  ok(await owner.getByRole('cell', { name: new RegExp(inviteEmail) }).isVisible(), 'invite shows as pending');
  const inviteMail = await lastMail(inviteEmail);
  const inviteLink = inviteMail.text.match(/https?:\/\/\S+\/invite\/\S+/)[0].replace(/^https?:\/\/[^/]+/, B);
  ok(!!inviteLink, 'invitation email contains a link');
  const agent = await (await browser.newContext()).newPage();
  await agent.goto(inviteLink);
  ok(await agent.getByRole('heading', { name: /Join Demo Finserv/ }).isVisible(), 'invite page names the organisation');
  ok((await agent.inputValue('#name')) === 'Neha Agent', 'invite page pre-fills the name');
  await agent.fill('#password', 'agentpass1');
  await agent.click('button:has-text("Join Demo Finserv")');
  await agent.waitForURL('**/home?welcome=1');
  ok(await agent.getByText('Welcome to Demo Finserv (Pune)!').isVisible(), 'new member joins and is signed in');
  await agent.goto(inviteLink);
  ok(await agent.getByRole('heading', { name: 'Invitation expired' }).isVisible(), 'invite link only works once');
  await agent.goto(B + '/settings/team');
  ok((await agent.locator('#email').count()) === 0, 'agent cannot invite people');

  // ── Password reset
  const anon = await (await browser.newContext()).newPage();
  await anon.goto(B + '/login'); await anon.click('text=Forgot password?'); await anon.waitForURL('**/forgot-password');
  await anon.fill('#email', inviteEmail); await anon.click('button:has-text("Send reset link")');
  await anon.getByText(/we've sent a link/).waitFor();
  const unknown = await (await browser.newContext()).newPage();
  await unknown.goto(B + '/forgot-password'); await unknown.fill('#email', 'nobody@example.com');
  await unknown.click('button:has-text("Send reset link")'); await unknown.getByText(/we've sent a link/).waitFor();
  ok(!(await lastMail('nobody@example.com')), 'unknown email gets the same message and no email is sent');
  const resetLink = (await lastMail(inviteEmail)).text.match(/https?:\/\/\S+\/reset-password\/\S+/)[0].replace(/^https?:\/\/[^/]+/, B);
  await anon.goto(resetLink);
  await anon.fill('#password', 'newpass123'); await anon.fill('#confirm', 'different1');
  await anon.click('button:has-text("Save password")');
  await anon.getByText("The two passwords don't match.").waitFor();
  ok(true, 'mismatched passwords are caught');
  await anon.fill('#password', 'newpass123'); await anon.fill('#confirm', 'newpass123');
  await anon.click('button:has-text("Save password")');
  await anon.waitForURL('**/home?reset=1');
  ok(true, 'password reset signs the user in');
  await agent.goto(B + '/capital');
  ok(agent.url().endsWith('/login'), 'reset signs out the old session');
  await signIn(agent, inviteEmail, 'newpass123');
  ok(true, 'new password works');
  await anon.goto(resetLink);
  ok(await anon.getByRole('heading', { name: 'Link expired' }).isVisible(), 'reset link only works once');

  // ── Email code sign-in
  const otp = await (await browser.newContext()).newPage();
  otp.on('pageerror', (e) => errors.push(e.message));
  await otp.goto(B + '/login'); await otp.click('text=Email me a sign-in code'); await otp.waitForURL('**/login/code');
  await otp.fill('#email', inviteEmail); await otp.click('button:has-text("Send code")');
  await otp.locator('#code').waitFor();
  const code = (await lastMail(inviteEmail)).subject.slice(0, 6);
  ok(/^\d{6}$/.test(code), 'code email is sent');
  const wrong = code === '000000' ? '111111' : '000000';
  await otp.fill('#code', wrong); await otp.click('button:has-text("Sign in")');
  await otp.getByText(/That code isn't right\. 4 tries left\./).waitFor();
  ok(true, 'wrong code is rejected with tries left');
  await otp.fill('#code', code); await otp.click('button:has-text("Sign in")');
  await otp.waitForURL('**/home');
  ok(true, 'correct code signs in');
  const otp2 = await (await browser.newContext()).newPage();
  await otp2.goto(B + '/login/code'); await otp2.fill('#email', inviteEmail); await otp2.click('button:has-text("Send code")');
  await otp2.locator('#code').waitFor();
  await otp2.fill('#code', code); await otp2.click('button:has-text("Sign in")');
  await otp2.getByText(/expired|isn't right/).waitFor();
  ok(true, 'a used code cannot be reused');

  // ── Change password from profile
  await agent.goto(B + '/settings/profile');
  await agent.fill('#current', 'wrongpass'); await agent.fill('#password', 'another123'); await agent.fill('#confirm', 'another123');
  await agent.click('button:has-text("Change password")');
  await agent.getByText('Current password is incorrect.').waitFor();
  await agent.fill('#current', 'newpass123'); await agent.fill('#password', 'another123'); await agent.fill('#confirm', 'another123');
  await agent.click('button:has-text("Change password")');
  await agent.getByText(/Password changed/).waitFor();
  ok(true, 'profile password change checks the current password');

  // ── Login rate limit
  const rl = await (await browser.newContext()).newPage();
  const lockEmail = `locked.${Date.now()}@example.com`;
  for (let i = 0; i < 9; i++) {
    await rl.goto(B + '/login'); await rl.fill('#email', lockEmail); await rl.fill('#password', 'bad' + i);
    await rl.click('form button:has-text("Sign in")'); await rl.locator('p[role=alert]').waitFor();
  }
  await rl.getByText(/Too many attempts/).waitFor({ timeout: 5000 });
  ok(true, 'repeated wrong passwords are rate limited');

  ok(errors.length === 0, 'no browser errors' + (errors.length ? ': ' + errors.join('; ') : ''));
  await browser.close(); await db.$disconnect();
})().catch(async (e) => { console.error(e.message); await db.$disconnect(); process.exit(1); });

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const assert = require('assert');
const bcrypt = require('bcryptjs');
const app = require('../src/app');
const { prisma, disconnectDatabase } = require('../src/config/database');

async function run() {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;
  const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const studentEmail = `student-${runId}@test.edu`;
  const studentPassword = 'Password123!';
  const adminEmail = `admin-${runId}@test.edu`;
  const adminPassword = 'AdminPass456!';

  const createdEmails = [];

  try {
    console.log('=== AI College Companion: Phase 3 Auth & RBAC Tests ===\n');

    // 1. Weak password / invalid email rejected
    const badReg = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'A', email: 'not-an-email', password: 'short' }),
    });
    assert.strictEqual(badReg.status, 400);
    console.log('1. Registration input validation (400) PASSED');

    // 2. Student registration (also attempts role escalation to ADMIN — must stay STUDENT!)
    const regRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Student',
        email: studentEmail,
        password: studentPassword,
        role: 'ADMIN',
      }),
    });
    const regData = await regRes.json();
    assert.strictEqual(regRes.status, 201, `Expected 201, got ${regRes.status}: ${regData.message}`);
    createdEmails.push(studentEmail);
    assert.strictEqual(regData.user.role, 'STUDENT', 'Public registration must enforce STUDENT role');
    assert.strictEqual(regData.user.password, undefined, 'Password must never be returned');
    assert.ok(regData.token, 'JWT token must be returned on register');
    assert.ok(regData.profile, 'Initial StudentProfile should be created');

    const storedStudent = await prisma.user.findUnique({ where: { email: studentEmail } });
    assert.notStrictEqual(storedStudent.password, studentPassword, 'Password must be hashed');
    assert.ok(await bcrypt.compare(studentPassword, storedStudent.password), 'Stored hash must verify password');
    console.log('2. Student registration + bcrypt hash + role lock + profile creation (201) PASSED');

    // 3. Duplicate email rejection
    const dupRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Duplicate Student',
        email: studentEmail,
        password: studentPassword,
      }),
    });
    assert.strictEqual(dupRes.status, 409);
    console.log('3. Duplicate email rejection (409) PASSED');

    // 4. Login with correct credentials
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: studentEmail, password: studentPassword }),
    });
    const loginData = await loginRes.json();
    assert.strictEqual(loginRes.status, 200);
    assert.ok(loginData.token);
    assert.strictEqual(loginData.user.password, undefined);
    const studentToken = loginData.token;
    console.log('4. Student login with correct credentials (200) PASSED');

    // 5. Login with incorrect password & unknown email
    const badPwdRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: studentEmail, password: 'WrongPassword99' }),
    });
    const unknownEmailRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `missing-${runId}@test.edu`, password: 'WrongPassword99' }),
    });
    assert.strictEqual(badPwdRes.status, 401);
    assert.strictEqual(unknownEmailRes.status, 401);
    const badPwdBody = await badPwdRes.json();
    const unknownBody = await unknownEmailRes.json();
    assert.strictEqual(badPwdBody.message, unknownBody.message, 'Error message should prevent email enumeration');
    console.log('5. Incorrect password & unknown email rejection (401 generic) PASSED');

    // 6. JWT verification & protected route checks
    const noTokenRes = await fetch(`${baseUrl}/auth/profile`);
    const badTokenRes = await fetch(`${baseUrl}/auth/profile`, {
      headers: { Authorization: 'Bearer tampered.jwt.token' },
    });
    const docsNoTokenRes = await fetch(`${baseUrl}/documents`);
    assert.strictEqual(noTokenRes.status, 401);
    assert.strictEqual(badTokenRes.status, 401);
    assert.strictEqual(docsNoTokenRes.status, 401);

    const profileRes = await fetch(`${baseUrl}/auth/profile`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    const profileData = await profileRes.json();
    assert.strictEqual(profileRes.status, 200);
    assert.strictEqual(profileData.user.email, studentEmail);
    assert.strictEqual(profileData.user.password, undefined);
    console.log('6. JWT verification & protected routes (401 / 200) PASSED');

    // 7. StudentProfile PUT/GET + validation
    const invalidCgpaRes = await fetch(`${baseUrl}/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({ cgpa: 11.2 }),
    });
    assert.strictEqual(invalidCgpaRes.status, 400);

    const updateProfRes = await fetch(`${baseUrl}/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({
        name: 'Updated Student Name',
        department: 'Computer Science',
        graduationYear: 2027,
        cgpa: 8.65,
        currentArrears: 0,
        previousArrears: 1,
        technicalSkills: ['React', 'Node.js', 'PostgreSQL'],
        programmingLanguages: ['Python', 'JavaScript'],
      }),
    });
    const updateProfData = await updateProfRes.json();
    assert.strictEqual(updateProfRes.status, 200);
    assert.strictEqual(updateProfData.user.name, 'Updated Student Name');
    assert.strictEqual(updateProfData.profile.cgpa, 8.65);
    assert.strictEqual(updateProfData.profile.technicalSkills.length, 3);
    console.log('7. Student profile retrieval, update & validation (200 / 400) PASSED');

    // 8. Student accessing ADMIN route must be denied (403)
    const studentAdminRes = await fetch(`${baseUrl}/auth/admin-check`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.strictEqual(studentAdminRes.status, 403);
    console.log('8. Student blocked from ADMIN route (403) PASSED');

    // 9. Admin login + ADMIN route access (200)
    const adminHash = await bcrypt.hash(adminPassword, 12);
    await prisma.user.create({
      data: {
        name: 'Test Admin',
        email: adminEmail,
        password: adminHash,
        role: 'ADMIN',
      },
    });
    createdEmails.push(adminEmail);

    const adminLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: adminEmail, password: adminPassword }),
    });
    const adminLoginData = await adminLoginRes.json();
    assert.strictEqual(adminLoginRes.status, 200);
    assert.strictEqual(adminLoginData.user.role, 'ADMIN');

    const adminCheckRes = await fetch(`${baseUrl}/auth/admin-check`, {
      headers: { Authorization: `Bearer ${adminLoginData.token}` },
    });
    assert.strictEqual(adminCheckRes.status, 200);
    console.log('9. Admin login & ADMIN route access (200) PASSED');

    // 10. Logout endpoint
    const logoutNoToken = await fetch(`${baseUrl}/auth/logout`, { method: 'POST' });
    const logoutOk = await fetch(`${baseUrl}/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.strictEqual(logoutNoToken.status, 401);
    assert.strictEqual(logoutOk.status, 200);
    console.log('10. Logout endpoint & auth guard (401 / 200) PASSED');

    console.log('\nALL PHASE 3 AUTH & RBAC TESTS PASSED.');
  } finally {
    if (createdEmails.length > 0) {
      await prisma.user.deleteMany({
        where: { email: { in: createdEmails } },
      });
      console.log('Cleaned up temporary test accounts.');
    }
    server.close();
    await disconnectDatabase();
  }
}

run().catch((err) => {
  console.error('\nPhase 3 Auth Tests FAILED:', err.message);
  process.exit(1);
});

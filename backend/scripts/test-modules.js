const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const assert = require('assert');
const bcrypt = require('bcryptjs');
const app = require('../src/app');
const { prisma, disconnectDatabase } = require('../src/config/database');
const storageService = require('../src/services/storageService');
const { evaluateEligibility } = require('../src/controllers/placementController');

function buildTestPdf(pageTexts = []) {
  const escapePdfText = (s) =>
    String(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

  const objects = [];
  const addObj = (body) => {
    objects.push(body);
    return objects.length;
  };

  const catalogId = addObj('');
  const pagesId = addObj('');
  const fontId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');

  const pageIds = [];
  for (const rawText of pageTexts) {
    const lines = [];
    const words = String(rawText || '').trim().split(/\s+/).filter(Boolean);
    let current = '';
    for (const w of words) {
      if ((current + ' ' + w).length > 80) {
        lines.push(current);
        current = w;
      } else {
        current = current ? `${current} ${w}` : w;
      }
    }
    if (current) lines.push(current);

    let stream = 'BT\n/F1 10 Tf\n50 750 Td\n14 TL\n';
    for (const line of lines) {
      stream += `(${escapePdfText(line)}) Tj T*\n`;
    }
    stream += 'ET\n';

    const contentId = addObj(
      `<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}endstream`
    );
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}

function makeFormData(buffer, filename, category, isCollegeWide = false) {
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: 'application/pdf' }), filename);
  form.append('category', category);
  if (isCollegeWide) form.append('isCollegeWide', 'true');
  return form;
}

async function run() {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;
  const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const emails = [
    `mod-eligible-${runId}@test.edu`,
    `mod-ineligible-${runId}@test.edu`,
    `mod-admin-${runId}@test.edu`,
  ];
  const password = 'ModTestPassword123!';
  const storedFiles = [];
  let usersCreated = false;

  try {
    console.log('=== AI College Companion: Phase 6 Live Module Integration Tests ===\n');

    // 1. Deterministic placement unit checks (Missing info)
    const missingEval = evaluateEligibility(
      { minCgpa: 7.5, maxActiveArrears: 0, eligibleDepartments: ['CSE'], graduationYears: [2027], requiredSkills: ['Python'] },
      { cgpa: null, department: null, currentArrears: 0, graduationYear: null, technicalSkills: [], programmingLanguages: [] }
    );
    assert.strictEqual(missingEval.status, 'NEEDS_MORE_INFO');
    assert.ok(missingEval.missingCriteria.length >= 2);
    assert.ok(missingEval.skillGaps.includes('Python'));
    console.log('1. Placement missing-info & skill gap deterministic check PASSED');

    // 2. Unauthorized access across all 3 modules
    const [u1, u2, u3] = await Promise.all([
      fetch(`${baseUrl}/academic/study-plans`),
      fetch(`${baseUrl}/placement/recommendations`),
      fetch(`${baseUrl}/regulations/compare`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      }),
    ]);
    assert.strictEqual(u1.status, 401);
    assert.strictEqual(u2.status, 401);
    assert.strictEqual(u3.status, 401);
    console.log('2. Unauthorized module endpoints blocked (401) PASSED');

    // Provision users with realistic StudentProfiles
    const hash = await bcrypt.hash(password, 10);
    await prisma.user.create({
      data: {
        name: 'Eligible Student',
        email: emails[0],
        password: hash,
        role: 'STUDENT',
        studentProfile: {
          create: {
            department: 'Computer Science',
            graduationYear: 2027,
            cgpa: 8.4,
            currentArrears: 0,
            previousArrears: 0,
            technicalSkills: ['SQL', 'React'],
            programmingLanguages: ['Python', 'JavaScript'],
          },
        },
      },
    });
    await prisma.user.create({
      data: {
        name: 'Ineligible Student',
        email: emails[1],
        password: hash,
        role: 'STUDENT',
        studentProfile: {
          create: {
            department: 'Mechanical Engineering',
            graduationYear: 2027,
            cgpa: 6.2,
            currentArrears: 2,
            previousArrears: 3,
            technicalSkills: ['AutoCAD'],
            programmingLanguages: [],
          },
        },
      },
    });
    await prisma.user.create({
      data: {
        name: 'Module Admin',
        email: emails[2],
        password: hash,
        role: 'ADMIN',
      },
    });
    usersCreated = true;

    const loginAs = async (email) => {
      const res = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      assert.strictEqual(res.status, 200);
      return data.token;
    };

    const tokenEligible = await loginAs(emails[0]);
    const tokenIneligible = await loginAs(emails[1]);
    const tokenAdmin = await loginAs(emails[2]);

    const uploadDoc = async (token, pdfBuf, name, category, wide = false) => {
      const res = await fetch(`${baseUrl}/documents/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: makeFormData(pdfBuf, name, category, wide),
      });
      const data = await res.json();
      assert.strictEqual(res.status, 201, `Upload ${name} failed: ${data.message}`);
      const dbDoc = await prisma.document.findUnique({ where: { id: data.document.id } });
      storedFiles.push(dbDoc.fileName);
      return data.document;
    };

    // Upload test PDFs (college-wide for regulations & placement, private for syllabus)
    const syllabusPdf = buildTestPdf([
      'CS3401 Operating Systems Syllabus. Unit 1: Process Management, Process Scheduling Algorithms, Threads, CPU Scheduling, Deadlocks and Bankers Algorithm.',
      'Unit 2: Memory Management, Paging, Segmentation, Virtual Memory, Page Replacement Algorithms including LRU and FIFO.',
    ]);
    const placementPdf = buildTestPdf([
      'TCS Digital Placement Drive 2027 Criteria. Minimum CGPA required: 7.5. Eligible departments: Computer Science, Information Technology, ECE. Maximum active arrears allowed: 0. Maximum history of arrears allowed: 1. Eligible graduation year: 2027. Required skills: Python, SQL, System Design.',
    ]);
    const reg2021Pdf = buildTestPdf([
      'Regulation 2021 Official Handbook. Attendance: Minimum 75 percent attendance is required to appear for semester examinations. Internal Assessments: Internal assessment carries 20 marks and end semester exam carries 80 marks. Arrears: Maximum 4 standing arrears allowed for promotion to final year.',
    ]);
    const reg2025Pdf = buildTestPdf([
      'Regulation 2025 Official Handbook. Attendance: Minimum 80 percent attendance is required to appear for semester examinations. Internal Assessments: Internal assessment carries 40 marks and end semester exam carries 60 marks. Arrears: Maximum 4 standing arrears allowed for promotion to final year. Mandatory Internship: Students must complete a 6-week industry internship before graduation.',
    ]);

    const syllabusDoc = await uploadDoc(tokenEligible, syllabusPdf, 'cs3401_os_syllabus.pdf', 'Syllabus');
    const placementDoc = await uploadDoc(tokenAdmin, placementPdf, 'tcs_digital_2027.pdf', 'Placement', true);
    const reg2021Doc = await uploadDoc(tokenAdmin, reg2021Pdf, 'regulation_2021.pdf', 'Regulations', true);
    const reg2025Doc = await uploadDoc(tokenAdmin, reg2025Pdf, 'regulation_2025.pdf', 'Regulations', true);
    console.log('3. Uploaded & embedded 4 live PDFs (Syllabus, Placement, Reg 2021, Reg 2025) PASSED');

    // === ACADEMIC ASSISTANT ===
    const sylRes = await fetch(`${baseUrl}/academic/important-topics`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenEligible}` },
      body: JSON.stringify({ documentId: syllabusDoc.id, subject: 'Operating Systems' }),
    });
    const sylData = await sylRes.json();
    assert.strictEqual(sylRes.status, 200, sylData.message);
    assert.ok(sylData.analysis.units.length >= 2);
    assert.ok(sylData.sources.length >= 1);
    console.log(`4. Academic syllabus extraction (${sylData.analysis.units.length} units + citations) PASSED`);

    const planRes = await fetch(`${baseUrl}/academic/study-plan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenEligible}` },
      body: JSON.stringify({
        documentId: syllabusDoc.id,
        subject: 'Operating Systems',
        daysRemaining: 7,
        hoursPerDay: 3,
      }),
    });
    const planData = await planRes.json();
    assert.strictEqual(planRes.status, 201, planData.message);
    assert.ok(planData.studyPlan.planData.schedule.length >= 1);
    const planId = planData.studyPlan.id;

    // Cross-user study plan isolation
    const stealPlan = await fetch(`${baseUrl}/academic/study-plans/${planId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenIneligible}` },
    });
    assert.strictEqual(stealPlan.status, 403);
    console.log('5. Academic study plan generation, DB persistence & cross-user protection PASSED');

    const qRes = await fetch(`${baseUrl}/academic/practice-questions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenEligible}` },
      body: JSON.stringify({
        documentId: syllabusDoc.id,
        subject: 'Operating Systems',
        marksFilter: 'ALL',
        includeAnswers: true,
      }),
    });
    const qData = await qRes.json();
    assert.strictEqual(qRes.status, 200, qData.message);
    assert.ok(qData.disclaimer.includes('NOT official'));
    assert.ok(qData.units.length >= 1);
    console.log('6. Academic practice questions + disclaimer + citations PASSED');

    const acadChatRes = await fetch(`${baseUrl}/academic/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenEligible}` },
      body: JSON.stringify({
        documentId: syllabusDoc.id,
        question: 'Which page replacement algorithms are included in Unit 2?',
      }),
    });
    const acadChatData = await acadChatRes.json();
    assert.strictEqual(acadChatRes.status, 200, acadChatData.message);
    assert.ok(/LRU|FIFO/i.test(acadChatData.assistantMessage.content));
    assert.ok(acadChatData.sources.some((s) => s.pageNumber === 2));
    console.log('7. Academic RAG chat citing exact page 2 PASSED');

    // Cross-user syllabus access blocked
    const stealSyl = await fetch(`${baseUrl}/academic/important-topics`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenIneligible}` },
      body: JSON.stringify({ documentId: syllabusDoc.id }),
    });
    assert.strictEqual(stealSyl.status, 403);
    console.log('8. Academic private syllabus access isolation (403) PASSED');

    // === PLACEMENT ASSISTANT ===
    const elRes = await fetch(`${baseUrl}/placement/check-eligibility`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenEligible}` },
      body: JSON.stringify({ documentId: placementDoc.id, companyName: 'TCS Digital' }),
    });
    const elData = await elRes.json();
    assert.strictEqual(elRes.status, 200, elData.message);
    assert.strictEqual(elData.check.status, 'ELIGIBLE');
    assert.ok(elData.check.skillGaps.some((s) => /system design/i.test(s)), 'Should detect System Design skill gap');
    assert.ok(elData.check.sources.some((s) => s.fileName === 'tcs_digital_2027.pdf' && s.pageNumber === 1));
    console.log('9. Placement ELIGIBLE detection + skill gap (System Design) + citation PASSED');

    const inelRes = await fetch(`${baseUrl}/placement/check-eligibility`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenIneligible}` },
      body: JSON.stringify({ documentId: placementDoc.id, companyName: 'TCS Digital' }),
    });
    const inelData = await inelRes.json();
    assert.strictEqual(inelRes.status, 200, inelData.message);
    assert.strictEqual(inelData.check.status, 'NOT_ELIGIBLE');
    console.log('10. Placement NOT_ELIGIBLE detection (CGPA, arrears, dept) PASSED');

    const recRes = await fetch(`${baseUrl}/placement/recommendations`, {
      headers: { Authorization: `Bearer ${tokenEligible}` },
    });
    const recData = await recRes.json();
    assert.strictEqual(recRes.status, 200);
    assert.strictEqual(recData.dashboard.totalAnalyzed, 1);
    assert.strictEqual(recData.dashboard.eligibleCount, 1);
    console.log('11. Placement dashboard live DB aggregation PASSED');

    // === REGULATION ANALYZER ===
    const regExplainRes = await fetch(`${baseUrl}/regulations/explain`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenEligible}` },
      body: JSON.stringify({ mode: 'analyze', documentId: reg2025Doc.id }),
    });
    const regExplainData = await regExplainRes.json();
    assert.strictEqual(regExplainRes.status, 200, regExplainData.message);
    assert.ok(regExplainData.analysis.rules.length >= 2);
    assert.ok(regExplainData.analysis.rules[0].officialText);
    assert.ok(regExplainData.analysis.rules[0].aiExplanation);
    console.log('12. Regulation extraction (official text vs AI explanation) PASSED');

    const cmpRes = await fetch(`${baseUrl}/regulations/compare`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenEligible}` },
      body: JSON.stringify({
        baseDocumentId: reg2021Doc.id,
        newDocumentId: reg2025Doc.id,
      }),
    });
    const cmpData = await cmpRes.json();
    assert.strictEqual(cmpRes.status, 200, cmpData.message);
    assert.ok(cmpData.comparison.modifiedRules.length >= 1, 'Should detect modified attendance/internal rules');
    assert.ok(cmpData.comparison.addedRules.length >= 1, 'Should detect added internship rule');
    assert.ok(cmpData.sources.length >= 2, 'Should cite both regulation PDFs');
    console.log(
      `13. Regulation compare (modified=${cmpData.comparison.modifiedRules.length}, added=${cmpData.comparison.addedRules.length}, unchanged=${cmpData.comparison.unchangedRules.length}) PASSED`
    );

    const regAskRes = await fetch(`${baseUrl}/regulations/explain`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenEligible}` },
      body: JSON.stringify({
        mode: 'ask',
        documentId: reg2025Doc.id,
        question: 'What is the minimum attendance percentage in Regulation 2025?',
      }),
    });
    const regAskData = await regAskRes.json();
    assert.strictEqual(regAskRes.status, 200, regAskData.message);
    assert.ok(/80/.test(regAskData.assistantMessage.content));
    assert.ok(regAskData.sources.some((s) => s.fileName === 'regulation_2025.pdf'));
    console.log('14. Regulation RAG Q&A citing exact document & page PASSED');

    // === RESUME VS JOB DESCRIPTION ===
    const resumeRes = await fetch(`${baseUrl}/placement/analyze-resume`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenEligible}` },
      body: JSON.stringify({
        resumeText: 'Final year CS student skilled in Python, SQL, React, and JavaScript. Built REST APIs with Node.js.',
        jobDescription: 'Looking for Software Engineer proficient in Python, SQL, Docker, and Kubernetes.',
      }),
    });
    const resumeData = await resumeRes.json();
    assert.strictEqual(resumeRes.status, 200, resumeData.message);
    assert.ok(resumeData.analysis.matchedSkills.length >= 1);
    assert.ok(resumeData.analysis.skillGaps.length >= 1);
    console.log('15. Placement Resume vs JD analysis PASSED');

    // === ADMIN STATS RBAC ===
    const studentStatsRes = await fetch(`${baseUrl}/auth/admin-stats`, {
      headers: { Authorization: `Bearer ${tokenEligible}` },
    });
    assert.strictEqual(studentStatsRes.status, 403);

    const adminStatsRes = await fetch(`${baseUrl}/auth/admin-stats`, {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    });
    const adminStatsData = await adminStatsRes.json();
    assert.strictEqual(adminStatsRes.status, 200);
    assert.ok(adminStatsData.stats.totalUsers >= 3);
    assert.ok(adminStatsData.stats.collegeWideDocuments >= 3);
    console.log('16. Admin stats endpoint & RBAC (403 student / 200 admin) PASSED');

    console.log('\nALL PHASE 6 LIVE MODULE INTEGRATION TESTS PASSED.');
  } finally {
    if (usersCreated) {
      try {
        await prisma.user.deleteMany({ where: { email: { in: emails } } });
      } catch (e) {
        console.error('Cleanup error:', e.message);
      }
    }
    for (const f of storedFiles) {
      await storageService.deleteFile(f);
    }
    console.log('Cleaned up temporary test users, plans, checks, docs, chats, and PDFs.');
    server.close();
    await disconnectDatabase();
  }
}

run().catch((err) => {
  console.error('\nPhase 6 Module Tests FAILED:', err.message);
  process.exit(1);
});

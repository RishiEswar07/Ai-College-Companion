const { prisma } = require('../config/database');
const { generateJson } = require('../services/geminiService');
const { getAuthorizedDocumentWithChunks, buildValidatedSources } = require('../services/documentAccessService');
const { AppError } = require('../middleware/errorMiddleware');

function normalizeToken(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9+#.]+/g, ' ')
    .trim();
}

/**
 * Deterministically evaluates extracted company criteria against the student's actual StudentProfile.
 * Never lets an LLM guess numerical comparisons (CGPA, arrears, graduation year).
 */
function evaluateEligibility(criteria, profile) {
  const reasons = [];
  const missingCriteria = [];
  const skillGaps = [];
  const recommendedTopics = [];
  let hasFailure = false;
  let hasMissingInfo = false;

  const studentCgpa =
    profile?.cgpa !== null && profile?.cgpa !== undefined ? Number(profile.cgpa) : null;
  const studentDept = profile?.department ? normalizeToken(profile.department) : '';
  const studentGradYear =
    profile?.graduationYear !== null && profile?.graduationYear !== undefined
      ? Number(profile.graduationYear)
      : null;
  const studentCurrentArrears =
    profile?.currentArrears !== null && profile?.currentArrears !== undefined
      ? Number(profile.currentArrears)
      : null;
  const studentPrevArrears =
    profile?.previousArrears !== null && profile?.previousArrears !== undefined
      ? Number(profile.previousArrears)
      : null;

  const studentAllSkills = [
    ...(Array.isArray(profile?.technicalSkills) ? profile.technicalSkills : []),
    ...(Array.isArray(profile?.programmingLanguages) ? profile.programmingLanguages : []),
  ].map(normalizeToken);

  // 1. Minimum CGPA
  if (criteria.minCgpa !== null && criteria.minCgpa !== undefined && !Number.isNaN(Number(criteria.minCgpa))) {
    const reqCgpa = Number(criteria.minCgpa);
    if (studentCgpa === null) {
      hasMissingInfo = true;
      missingCriteria.push(`CGPA is missing in your profile (company requires minimum ${reqCgpa}).`);
    } else if (studentCgpa >= reqCgpa) {
      reasons.push(`CGPA met: ${studentCgpa} >= required ${reqCgpa}.`);
    } else {
      hasFailure = true;
      reasons.push(`CGPA not met: ${studentCgpa} is below required ${reqCgpa}.`);
      recommendedTopics.push(`Improve academic CGPA to reach at least ${reqCgpa}.`);
    }
  } else {
    missingCriteria.push('Minimum CGPA is not specified in the uploaded document.');
  }

  // 2. Active / Current Arrears
  if (
    criteria.maxActiveArrears !== null &&
    criteria.maxActiveArrears !== undefined &&
    !Number.isNaN(Number(criteria.maxActiveArrears))
  ) {
    const maxActive = Number(criteria.maxActiveArrears);
    if (studentCurrentArrears === null) {
      hasMissingInfo = true;
      missingCriteria.push(`Current arrears missing in profile (company allows at most ${maxActive}).`);
    } else if (studentCurrentArrears <= maxActive) {
      reasons.push(`Current arrears met: ${studentCurrentArrears} <= allowed ${maxActive}.`);
    } else {
      hasFailure = true;
      reasons.push(`Current arrears not met: ${studentCurrentArrears} exceeds allowed ${maxActive}.`);
      recommendedTopics.push('Clear standing/active arrears to meet company policy.');
    }
  }

  // 3. History of Arrears
  if (
    criteria.maxHistoryArrears !== null &&
    criteria.maxHistoryArrears !== undefined &&
    !Number.isNaN(Number(criteria.maxHistoryArrears))
  ) {
    const maxHistory = Number(criteria.maxHistoryArrears);
    if (studentPrevArrears === null) {
      hasMissingInfo = true;
      missingCriteria.push(`Previous arrears count missing in profile (company allows at most ${maxHistory}).`);
    } else if (studentPrevArrears <= maxHistory) {
      reasons.push(`History of arrears met: ${studentPrevArrears} <= allowed ${maxHistory}.`);
    } else {
      hasFailure = true;
      reasons.push(`History of arrears not met: ${studentPrevArrears} exceeds allowed ${maxHistory}.`);
    }
  }

  // 4. Eligible Departments
  if (Array.isArray(criteria.eligibleDepartments) && criteria.eligibleDepartments.length > 0) {
    if (!studentDept) {
      hasMissingInfo = true;
      missingCriteria.push(
        `Department is missing in your profile (eligible: ${criteria.eligibleDepartments.join(', ')}).`
      );
    } else {
      const deptMatched = criteria.eligibleDepartments.some((d) => {
        const nd = normalizeToken(d);
        return nd === 'all' || studentDept.includes(nd) || nd.includes(studentDept);
      });
      if (deptMatched) {
        reasons.push(`Department eligible: ${profile.department}.`);
      } else {
        hasFailure = true;
        reasons.push(
          `Department not eligible: ${profile.department} is not listed in (${criteria.eligibleDepartments.join(', ')}).`
        );
      }
    }
  }

  // 5. Graduation Year
  if (Array.isArray(criteria.graduationYears) && criteria.graduationYears.length > 0) {
    const validYears = criteria.graduationYears.map(Number).filter((n) => !Number.isNaN(n));
    if (validYears.length > 0) {
      if (studentGradYear === null) {
        hasMissingInfo = true;
        missingCriteria.push(`Graduation year is missing in your profile (eligible: ${validYears.join(', ')}).`);
      } else if (validYears.includes(studentGradYear)) {
        reasons.push(`Graduation year eligible: ${studentGradYear}.`);
      } else {
        hasFailure = true;
        reasons.push(
          `Graduation year not eligible: ${studentGradYear} is not in (${validYears.join(', ')}).`
        );
      }
    }
  }

  // 6. Required Skills (informational skill gap — never fakes rejection if doc lists preferred skills)
  if (Array.isArray(criteria.requiredSkills) && criteria.requiredSkills.length > 0) {
    for (const skill of criteria.requiredSkills) {
      const normSkill = normalizeToken(skill);
      const matched = studentAllSkills.some(
        (s) => s === normSkill || s.includes(normSkill) || normSkill.includes(s)
      );
      if (matched) {
        reasons.push(`Skill matched: ${skill}.`);
      } else {
        skillGaps.push(skill);
        recommendedTopics.push(`Build proficiency in ${skill}.`);
      }
    }
  }

  // If the document itself contained zero measurable eligibility rules
  const hasAnyCriterion =
    criteria.minCgpa != null ||
    criteria.maxActiveArrears != null ||
    criteria.maxHistoryArrears != null ||
    (Array.isArray(criteria.eligibleDepartments) && criteria.eligibleDepartments.length > 0) ||
    (Array.isArray(criteria.graduationYears) && criteria.graduationYears.length > 0);

  if (!hasAnyCriterion) {
    hasMissingInfo = true;
    missingCriteria.push('No explicit CGPA, arrear, department, or batch criteria were found in this document.');
  }

  let status = 'ELIGIBLE';
  if (hasFailure) {
    status = 'NOT_ELIGIBLE';
  } else if (hasMissingInfo) {
    status = 'NEEDS_MORE_INFO';
  }

  const summary =
    status === 'ELIGIBLE'
      ? skillGaps.length > 0
        ? `Eligible based on academic criteria, with ${skillGaps.length} skill gap(s) to strengthen.`
        : 'You meet all extracted eligibility criteria from the uploaded company document.'
      : status === 'NOT_ELIGIBLE'
        ? 'You do not satisfy one or more mandatory criteria stated in the uploaded company document.'
        : 'More information is required (either in your student profile or in the uploaded company document) to confirm eligibility.';

  return {
    status,
    summary,
    reasons,
    missingCriteria,
    skillGaps,
    recommendedTopics: [...new Set(recommendedTopics)],
  };
}

/**
 * POST /api/placement/check-eligibility
 */
const checkEligibility = async (req, res, next) => {
  try {
    const { documentId, companyName } = req.body;
    const { document, contextText } = await getAuthorizedDocumentWithChunks(documentId, req.user);
    const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user.id } });

    const prompt = `COMPANY PLACEMENT DOCUMENT EXCERPTS:
${contextText}

${companyName ? `COMPANY HINT: ${companyName}` : ''}

Extract ONLY eligibility criteria EXPLICITLY stated in the document above. Use null (or empty array []) for any field NOT explicitly stated. NEVER guess or assume standard campus criteria!

Return valid JSON matching this exact shape:
{
  "companyName": "string (company name from document)",
  "minCgpa": number or null,
  "eligibleDepartments": ["string"],
  "maxActiveArrears": number or null,
  "maxHistoryArrears": number or null,
  "graduationYears": [2027],
  "requiredSkills": ["string"],
  "additionalNotes": "string or null",
  "sourcePages": [1]
}`;

    const systemInstruction =
      'You are a strict placement criteria extractor. Extract ONLY criteria written verbatim in the uploaded company PDF. Use null for unstated numerical limits and [] for unstated lists. Never assume or invent rules. Respond strictly with valid JSON.';

    const { data, model } = await generateJson({ prompt, systemInstruction, maxOutputTokens: 1500 });

    const evaluation = evaluateEligibility(data, profile);
    const validatedSources = buildValidatedSources(document, data.sourcePages);
    const finalSources =
      validatedSources.length > 0
        ? validatedSources
        : [{ documentId: document.id, fileName: document.originalFileName, pageNumber: document.chunks[0].pageNumber }];

    const savedCheck = await prisma.placementCheck.create({
      data: {
        userId: req.user.id,
        documentId: document.id,
        companyName: data.companyName || companyName || document.originalFileName,
        status: evaluation.status,
        summary: evaluation.summary,
        reasons: evaluation.reasons,
        missingCriteria: evaluation.missingCriteria,
        skillGaps: evaluation.skillGaps,
        recommendedTopics: evaluation.recommendedTopics,
        extractedCriteria: {
          minCgpa: data.minCgpa ?? null,
          eligibleDepartments: Array.isArray(data.eligibleDepartments) ? data.eligibleDepartments : [],
          maxActiveArrears: data.maxActiveArrears ?? null,
          maxHistoryArrears: data.maxHistoryArrears ?? null,
          graduationYears: Array.isArray(data.graduationYears) ? data.graduationYears : [],
          requiredSkills: Array.isArray(data.requiredSkills) ? data.requiredSkills : [],
          additionalNotes: data.additionalNotes || null,
        },
        sources: finalSources,
      },
    });

    return res.status(200).json({
      success: true,
      check: savedCheck,
      model,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/placement/analyze-resume
 * Compares student resume text against either a JD text or an authorized placement PDF.
 */
const analyzeResume = async (req, res, next) => {
  try {
    const { resumeText, jobDescription = '', documentId = null } = req.body;
    let jdContext = jobDescription.trim();
    let sources = [];

    if (documentId) {
      const docData = await getAuthorizedDocumentWithChunks(documentId, req.user);
      jdContext = jdContext
        ? `${jdContext}\n\nUPLOADED COMPANY DOCUMENT:\n${docData.contextText}`
        : docData.contextText;
      sources = docData.sources;
    }

    if (!jdContext) {
      return next(
        new AppError('Please provide a job description or select an uploaded placement PDF.', 400)
      );
    }

    const prompt = `STUDENT RESUME SUMMARY:
${resumeText.trim()}

TARGET JOB DESCRIPTION / COMPANY CRITERIA:
${jdContext}

Compare the resume against the job requirements honestly. Do NOT invent skills or qualifications not present in the resume.

Return valid JSON matching this exact shape:
{
  "matchScore": 75,
  "matchedSkills": ["skill found in both"],
  "skillGaps": ["required skill missing from resume"],
  "recommendedTopics": ["concrete preparation topic to close gaps"],
  "summary": "concise honest assessment"
}`;

    const systemInstruction =
      'You are a placement resume reviewer. Compare resume skills strictly against the provided job requirements without inventing facts. Respond strictly with valid JSON.';

    const { data, model } = await generateJson({ prompt, systemInstruction, maxOutputTokens: 1500 });

    return res.status(200).json({
      success: true,
      analysis: {
        matchScore: Number(data.matchScore) || 0,
        matchedSkills: Array.isArray(data.matchedSkills) ? data.matchedSkills : [],
        skillGaps: Array.isArray(data.skillGaps) ? data.skillGaps : [],
        recommendedTopics: Array.isArray(data.recommendedTopics) ? data.recommendedTopics : [],
        summary: data.summary || '',
      },
      sources,
      model,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/placement/recommendations
 * Computes the student's live placement dashboard from real PlacementChecks in Supabase.
 */
const getRecommendations = async (req, res, next) => {
  try {
    const checks = await prisma.placementCheck.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
      include: {
        document: {
          select: { id: true, originalFileName: true },
        },
      },
    });

    const eligibleCount = checks.filter((c) => c.status === 'ELIGIBLE').length;
    const notEligibleCount = checks.filter((c) => c.status === 'NOT_ELIGIBLE').length;
    const needsInfoCount = checks.filter((c) => c.status === 'NEEDS_MORE_INFO').length;

    const skillGapFreq = new Map();
    const recommendedSet = new Set();

    for (const check of checks) {
      if (Array.isArray(check.skillGaps)) {
        for (const s of check.skillGaps) {
          const key = String(s).trim();
          if (key) skillGapFreq.set(key, (skillGapFreq.get(key) || 0) + 1);
        }
      }
      if (Array.isArray(check.recommendedTopics)) {
        for (const t of check.recommendedTopics) {
          const key = String(t).trim();
          if (key) recommendedSet.add(key);
        }
      }
    }

    const topSkillGaps = Array.from(skillGapFreq.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([skill, count]) => ({ skill, count }))
      .slice(0, 12);

    return res.status(200).json({
      success: true,
      dashboard: {
        totalAnalyzed: checks.length,
        eligibleCount,
        notEligibleCount,
        needsInfoCount,
        topSkillGaps,
        recommendedAreas: Array.from(recommendedSet).slice(0, 10),
      },
      checks,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * DELETE /api/placement/checks/:id
 */
const deleteCheck = async (req, res, next) => {
  try {
    const check = await prisma.placementCheck.findUnique({
      where: { id: req.params.id },
      select: { id: true, userId: true },
    });
    if (!check) return next(new AppError('Placement check not found.', 404));
    if (check.userId !== req.user.id) {
      return next(new AppError('Access denied. You do not own this record.', 403));
    }

    await prisma.placementCheck.delete({ where: { id: check.id } });
    return res.status(200).json({ success: true, message: 'Placement check deleted.' });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  checkEligibility,
  analyzeResume,
  getRecommendations,
  deleteCheck,
  evaluateEligibility,
};

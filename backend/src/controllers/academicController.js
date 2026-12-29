const { prisma } = require('../config/database');
const { generateJson } = require('../services/geminiService');
const { answerQuestion } = require('../services/ragService');
const { getAuthorizedDocumentWithChunks, buildValidatedSources } = require('../services/documentAccessService');
const { AppError } = require('../middleware/errorMiddleware');

const PRACTICE_DISCLAIMER =
  'AI-generated practice questions are intended strictly as study aids and are NOT official or guaranteed examination questions.';

/**
 * POST /api/academic/important-topics
 * Extracts structured syllabus (subjects, units, topics, subtopics, important topics) strictly from source PDF.
 */
const extractImportantTopics = async (req, res, next) => {
  try {
    const { documentId, subject } = req.body;
    const { document, contextText } = await getAuthorizedDocumentWithChunks(documentId, req.user);

    const prompt = `SOURCE DOCUMENT EXCERPTS:
${contextText}

${subject ? `TARGET SUBJECT FOCUS: ${subject}` : ''}

Extract the exact academic syllabus structure present ONLY in the excerpts above. Do NOT invent any unit, topic, or subtopic that is not explicitly present in the excerpts.

Return valid JSON matching this exact shape:
{
  "subjectName": "string (name found in document, or empty string if unspecified)",
  "courseCode": "string or null",
  "units": [
    {
      "unitNumber": "Unit 1",
      "title": "Exact unit title from document",
      "topics": ["topic from document"],
      "subtopics": ["subtopic from document"],
      "importantTopics": ["key/foundational topic selected strictly from this unit's listed topics"],
      "pages": [1]
    }
  ],
  "overallImportantTopics": [
    { "topic": "string", "unit": "string", "reason": "brief study rationale grounded in the syllabus", "pageNumber": 1 }
  ],
  "notes": "string (note if any details are missing or truncated)"
}`;

    const systemInstruction =
      'You are an academic syllabus analyst. Extract ONLY subjects, units, topics, and subtopics explicitly present in the uploaded syllabus text. Never fabricate or add external topics not written in the document. Respond strictly with valid JSON.';

    const { data, model } = await generateJson({ prompt, systemInstruction, maxOutputTokens: 2500 });

    const citedPages = [];
    if (Array.isArray(data.units)) {
      data.units.forEach((u) => {
        if (Array.isArray(u.pages)) citedPages.push(...u.pages);
      });
    }
    const sources = buildValidatedSources(document, citedPages);

    return res.status(200).json({
      success: true,
      analysis: {
        subjectName: data.subjectName || subject || document.originalFileName,
        courseCode: data.courseCode || null,
        units: Array.isArray(data.units) ? data.units : [],
        overallImportantTopics: Array.isArray(data.overallImportantTopics)
          ? data.overallImportantTopics
          : [],
        notes: data.notes || '',
      },
      sources: sources.length > 0 ? sources : [{ documentId: document.id, fileName: document.originalFileName, pageNumber: document.chunks[0].pageNumber }],
      model,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/academic/study-plan
 * Generates a realistic day-wise study plan grounded in the syllabus PDF and saves it to StudyPlans.
 */
const generateStudyPlan = async (req, res, next) => {
  try {
    const {
      documentId,
      subject,
      daysRemaining,
      hoursPerDay,
      examDate = null,
      difficulty = 'Balanced',
    } = req.body;

    const days = Number(daysRemaining);
    const hours = Number(hoursPerDay);
    const { document, contextText } = await getAuthorizedDocumentWithChunks(documentId, req.user);

    const prompt = `SYLLABUS EXCERPTS:
${contextText}

STUDENT STUDY PARAMETERS:
- Subject: ${subject}
- Available preparation days: ${days}
- Daily study hours: ${hours}
- Study focus mode: ${difficulty}
${examDate ? `- Exam date: ${examDate}` : ''}

Create a realistic day-wise study plan covering ALL units/topics present in the syllabus excerpts across exactly ${Math.min(days, 30)} day entries (if days > 30, group into representative phases/milestones clearly labeled with Day ranges so the JSON stays concise).
Include dedicated revision and practice sessions. Do NOT invent syllabus topics absent from the excerpts.

Return valid JSON matching this exact shape:
{
  "overview": "concise summary of strategy",
  "totalEstimatedHours": ${days * hours},
  "schedule": [
    {
      "day": "Day 1",
      "focus": "Unit / Topic title from document",
      "hours": ${hours},
      "type": "Learning" | "Revision" | "Practice",
      "tasks": ["concrete study task grounded in document topics"],
      "pages": [1]
    }
  ],
  "revisionTips": ["practical tip"]
}`;

    const systemInstruction =
      'You are an academic study planner. Build practical, balanced day-wise exam schedules grounded STRICTLY in the uploaded syllabus topics. Include learning, revision, and practice sessions. Respond strictly with valid JSON.';

    const { data, model } = await generateJson({ prompt, systemInstruction, maxOutputTokens: 3000 });

    const citedPages = [];
    if (Array.isArray(data.schedule)) {
      data.schedule.forEach((d) => {
        if (Array.isArray(d.pages)) citedPages.push(...d.pages);
      });
    }
    const sources = buildValidatedSources(document, citedPages);
    const finalSources =
      sources.length > 0
        ? sources
        : [{ documentId: document.id, fileName: document.originalFileName, pageNumber: document.chunks[0].pageNumber }];

    const savedPlan = await prisma.studyPlan.create({
      data: {
        userId: req.user.id,
        documentId: document.id,
        subject: subject.trim(),
        daysRemaining: days,
        hoursPerDay: hours,
        examDate: examDate ? new Date(examDate) : null,
        difficulty,
        planData: {
          overview: data.overview || '',
          totalEstimatedHours: data.totalEstimatedHours || days * hours,
          schedule: Array.isArray(data.schedule) ? data.schedule : [],
          revisionTips: Array.isArray(data.revisionTips) ? data.revisionTips : [],
        },
        sources: finalSources,
      },
    });

    return res.status(201).json({
      success: true,
      message: 'Study plan generated and saved.',
      studyPlan: savedPlan,
      model,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/academic/study-plans
 * Lists the authenticated user's saved study plans.
 */
const getStudyPlans = async (req, res, next) => {
  try {
    const plans = await prisma.studyPlan.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
      include: {
        document: {
          select: { id: true, originalFileName: true, category: true },
        },
      },
    });

    return res.status(200).json({
      success: true,
      count: plans.length,
      studyPlans: plans,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * DELETE /api/academic/study-plans/:id
 */
const deleteStudyPlan = async (req, res, next) => {
  try {
    const plan = await prisma.studyPlan.findUnique({
      where: { id: req.params.id },
      select: { id: true, userId: true },
    });
    if (!plan) return next(new AppError('Study plan not found.', 404));
    if (plan.userId !== req.user.id) {
      return next(new AppError('Access denied. You do not own this study plan.', 403));
    }

    await prisma.studyPlan.delete({ where: { id: plan.id } });
    return res.status(200).json({ success: true, message: 'Study plan deleted.' });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/academic/practice-questions
 * Generates unit-wise 2-mark, 5-mark, and 10-mark practice questions grounded in the syllabus PDF.
 */
const generatePracticeQuestions = async (req, res, next) => {
  try {
    const {
      documentId,
      subject,
      marksFilter = 'ALL',
      includeAnswers = true,
    } = req.body;

    const { document, contextText } = await getAuthorizedDocumentWithChunks(documentId, req.user);

    const marksInstruction =
      marksFilter === 'ALL'
        ? 'Generate a balanced mix of 2-mark, 5-mark, and 10-mark questions across the units present.'
        : `Focus strictly on ${marksFilter}-mark questions across the units present.`;

    const prompt = `SYLLABUS / ACADEMIC EXCERPTS:
${contextText}

${subject ? `SUBJECT: ${subject}` : ''}
REQUIREMENT: ${marksInstruction}
${includeAnswers ? 'Include concise, helpful model answers/explanations grounded strictly in the topic concepts.' : 'Set answer to null for each question.'}

Ground EVERY question strictly in topics explicitly present in the excerpts. Do NOT claim these are official exam questions.

Return valid JSON matching this exact shape:
{
  "subjectName": "string",
  "units": [
    {
      "unit": "Unit 1",
      "questions": [
        {
          "marks": 2,
          "question": "string",
          "topic": "exact topic from document",
          "answer": ${includeAnswers ? '"concise explanation/answer"' : 'null'},
          "pageNumber": 1
        }
      ]
    }
  ]
}`;

    const systemInstruction =
      'You are an academic exam-prep tutor creating practice questions grounded strictly in uploaded syllabus/academic documents. Never fabricate topics outside the source text. Respond strictly with valid JSON.';

    const { data, model } = await generateJson({ prompt, systemInstruction, maxOutputTokens: 3000 });

    const citedPages = [];
    if (Array.isArray(data.units)) {
      data.units.forEach((u) => {
        if (Array.isArray(u.questions)) {
          u.questions.forEach((q) => {
            if (q.pageNumber) citedPages.push(q.pageNumber);
          });
        }
      });
    }
    const sources = buildValidatedSources(document, citedPages);

    return res.status(200).json({
      success: true,
      disclaimer: PRACTICE_DISCLAIMER,
      subjectName: data.subjectName || subject || document.originalFileName,
      units: Array.isArray(data.units) ? data.units : [],
      sources:
        sources.length > 0
          ? sources
          : [{ documentId: document.id, fileName: document.originalFileName, pageNumber: document.chunks[0].pageNumber }],
      model,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/academic/chat
 * Academic Q&A using the existing Gemini pgvector RAG pipeline, persisting to Chats/Messages.
 */
const askAcademicQuestion = async (req, res, next) => {
  try {
    const { question, documentId = null, chatId = null } = req.body;

    if (documentId) {
      await getAuthorizedDocumentWithChunks(documentId, req.user);
    }

    let existingChat = null;
    if (chatId) {
      existingChat = await prisma.chat.findUnique({
        where: { id: chatId },
        select: { id: true, userId: true },
      });
      if (!existingChat) return next(new AppError('Conversation not found.', 404));
      if (existingChat.userId !== req.user.id) {
        return next(new AppError('Access denied. You do not own this conversation.', 403));
      }
    }

    const ragResult = await answerQuestion({
      question: question.trim(),
      user: req.user,
      category: documentId ? null : 'Syllabus',
      documentIds: documentId ? [documentId] : null,
    });

    const saved = await prisma.$transaction(async (tx) => {
      const chat = existingChat
        ? await tx.chat.update({
            where: { id: existingChat.id },
            data: { updatedAt: new Date() },
          })
        : await tx.chat.create({
            data: {
              userId: req.user.id,
              title: question.trim().slice(0, 72),
              moduleType: 'ACADEMIC',
            },
          });

      const userMessage = await tx.message.create({
        data: { chatId: chat.id, role: 'USER', content: question.trim() },
      });

      const assistantMessage = await tx.message.create({
        data: {
          chatId: chat.id,
          role: 'ASSISTANT',
          content: ragResult.answer,
          sources: ragResult.sources,
        },
      });

      return { chat, userMessage, assistantMessage };
    });

    return res.status(200).json({
      success: true,
      chat: saved.chat,
      userMessage: saved.userMessage,
      assistantMessage: saved.assistantMessage,
      sources: ragResult.sources,
      grounded: ragResult.grounded,
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  extractImportantTopics,
  generateStudyPlan,
  getStudyPlans,
  deleteStudyPlan,
  generatePracticeQuestions,
  askAcademicQuestion,
};

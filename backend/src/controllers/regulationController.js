const { prisma } = require('../config/database');
const { generateJson } = require('../services/geminiService');
const { answerQuestion } = require('../services/ragService');
const { getAuthorizedDocumentWithChunks, buildValidatedSources } = require('../services/documentAccessService');
const { AppError } = require('../middleware/errorMiddleware');

/**
 * POST /api/regulations/compare
 * Compares two authorized regulation PDFs and produces a structured diff grounded in both documents.
 */
const compareRegulations = async (req, res, next) => {
  try {
    const { baseDocumentId, newDocumentId, focusTopic = '' } = req.body;

    if (baseDocumentId === newDocumentId) {
      return next(new AppError('Please select two different regulation documents to compare.', 400));
    }

    const baseDoc = await getAuthorizedDocumentWithChunks(baseDocumentId, req.user, { maxChars: 22000 });
    const newDoc = await getAuthorizedDocumentWithChunks(newDocumentId, req.user, { maxChars: 22000 });

    const prompt = `BASE (OLD) REGULATION — "${baseDoc.document.originalFileName}":
${baseDoc.contextText}

UPDATED (NEW) REGULATION — "${newDoc.document.originalFileName}":
${newDoc.contextText}

${focusTopic ? `FOCUS TOPIC: ${focusTopic}` : ''}

Compare ONLY rules explicitly written in BOTH documents above. Do NOT claim a rule changed, was added, or was removed unless directly supported by the text. Provide exact 1-based page numbers from each document (use null when absent from that document).

Return valid JSON matching this exact shape:
{
  "summary": "high-level factual summary of changes",
  "addedRules": [
    { "category": "Attendance|Exams|Credits|Arrears|Internal Assessments|Graduation|Progression|Other", "topic": "string", "newRule": "text in new regulation", "newPage": 1, "explanation": "plain-language AI explanation" }
  ],
  "removedRules": [
    { "category": "string", "topic": "string", "oldRule": "text in old regulation", "oldPage": 1, "explanation": "plain-language AI explanation" }
  ],
  "modifiedRules": [
    { "category": "string", "topic": "string", "oldRule": "text in old regulation", "oldPage": 1, "newRule": "text in new regulation", "newPage": 1, "explanation": "plain-language AI explanation" }
  ],
  "unchangedRules": [
    { "category": "string", "topic": "string", "rule": "text present in both", "oldPage": 1, "newPage": 1 }
  ]
}`;

    const systemInstruction =
      'You are an exact college regulation diff analyst. Only report added, removed, modified, or unchanged rules directly supported by the uploaded PDFs. Always separate official regulation wording from AI explanation. Respond strictly with valid JSON.';

    const { data, model } = await generateJson({ prompt, systemInstruction, maxOutputTokens: 3500 });

    const basePages = [];
    const newPages = [];
    for (const r of data.removedRules || []) if (r.oldPage) basePages.push(r.oldPage);
    for (const r of data.addedRules || []) if (r.newPage) newPages.push(r.newPage);
    for (const r of data.modifiedRules || []) {
      if (r.oldPage) basePages.push(r.oldPage);
      if (r.newPage) newPages.push(r.newPage);
    }
    for (const r of data.unchangedRules || []) {
      if (r.oldPage) basePages.push(r.oldPage);
      if (r.newPage) newPages.push(r.newPage);
    }

    const sources = [
      ...buildValidatedSources(baseDoc.document, basePages),
      ...buildValidatedSources(newDoc.document, newPages),
    ];

    return res.status(200).json({
      success: true,
      comparison: {
        baseDocument: { id: baseDoc.document.id, fileName: baseDoc.document.originalFileName },
        newDocument: { id: newDoc.document.id, fileName: newDoc.document.originalFileName },
        summary: data.summary || '',
        addedRules: Array.isArray(data.addedRules) ? data.addedRules : [],
        removedRules: Array.isArray(data.removedRules) ? data.removedRules : [],
        modifiedRules: Array.isArray(data.modifiedRules) ? data.modifiedRules : [],
        unchangedRules: Array.isArray(data.unchangedRules) ? data.unchangedRules : [],
      },
      sources,
      model,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/regulations/explain
 * Dual-mode:
 *  - mode='analyze': extracts & summarizes official rules across key regulation categories.
 *  - mode='ask': answers a regulation question via the existing pgvector RAG pipeline and persists to Chats/Messages.
 */
const explainRegulation = async (req, res, next) => {
  try {
    const {
      mode = req.body.question ? 'ask' : 'analyze',
      documentId = null,
      question = '',
      chatId = null,
    } = req.body;

    if (mode === 'ask') {
      if (!question || question.trim().length < 2) {
        return next(new AppError('Please enter a regulation question.', 400));
      }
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
        category: documentId ? null : 'Regulations',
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
                moduleType: 'REGULATION',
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
        mode: 'ask',
        chat: saved.chat,
        userMessage: saved.userMessage,
        assistantMessage: saved.assistantMessage,
        sources: ragResult.sources,
        grounded: ragResult.grounded,
      });
    }

    // mode === 'analyze'
    if (!documentId) {
      return next(new AppError('Please select a regulation PDF to analyze.', 400));
    }

    const { document, contextText } = await getAuthorizedDocumentWithChunks(documentId, req.user);

    const prompt = `OFFICIAL REGULATION DOCUMENT — "${document.originalFileName}":
${contextText}

Extract rules ONLY from the official document above across these categories when present:
- Attendance
- Internal Assessments
- Semester Examinations
- Credits
- Arrears
- Graduation Requirements
- Academic Progression

Clearly distinguish the official regulation text from your plain-language AI explanation. Do NOT invent rules for categories not covered in the document.

Return valid JSON matching this exact shape:
{
  "documentTitle": "string",
  "overallSummary": "plain-language AI summary grounded in document",
  "rules": [
    {
      "category": "Attendance",
      "officialText": "quoted or closely paraphrased official regulation rule",
      "aiExplanation": "simple student-friendly explanation",
      "important": true,
      "pageNumber": 1
    }
  ]
}`;

    const systemInstruction =
      'You are a college regulation analyzer. Extract official rules strictly from the uploaded regulation PDF and clearly separate officialText from aiExplanation. Respond strictly with valid JSON.';

    const { data, model } = await generateJson({ prompt, systemInstruction, maxOutputTokens: 3000 });

    const citedPages = (data.rules || []).map((r) => r.pageNumber).filter(Boolean);
    const sources = buildValidatedSources(document, citedPages);

    return res.status(200).json({
      success: true,
      mode: 'analyze',
      analysis: {
        documentTitle: data.documentTitle || document.originalFileName,
        overallSummary: data.overallSummary || '',
        rules: Array.isArray(data.rules) ? data.rules : [],
      },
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

module.exports = {
  compareRegulations,
  explainRegulation,
};

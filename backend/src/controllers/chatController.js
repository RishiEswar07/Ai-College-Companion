const { prisma } = require('../config/database');
const { answerQuestion } = require('../services/ragService');
const { AppError } = require('../middleware/errorMiddleware');

const VALID_MODULE_TYPES = ['COLLEGE', 'ACADEMIC', 'PLACEMENT', 'REGULATION'];

function buildChatTitle(question) {
  const cleaned = String(question || '').trim().replace(/\s+/g, ' ');
  return cleaned.length > 72 ? `${cleaned.slice(0, 69)}...` : cleaned;
}

/**
 * POST /api/chat/ask
 * Runs the grounded RAG pipeline, creates/updates the conversation, and persists both messages.
 */
const askQuestion = async (req, res, next) => {
  try {
    const {
      question,
      chatId,
      category = null,
      moduleType = 'COLLEGE',
    } = req.body;

    const normalizedModule = VALID_MODULE_TYPES.includes(String(moduleType).toUpperCase())
      ? String(moduleType).toUpperCase()
      : 'COLLEGE';

    let existingChat = null;
    if (chatId) {
      existingChat = await prisma.chat.findUnique({
        where: { id: chatId },
        select: { id: true, userId: true, title: true, moduleType: true },
      });
      if (!existingChat) {
        return next(new AppError('Conversation not found.', 404));
      }
      if (existingChat.userId !== req.user.id) {
        return next(new AppError('Access denied. You do not own this conversation.', 403));
      }
    }

    // Run complete RAG pipeline BEFORE saving assistant message
    const ragResult = await answerQuestion({
      question: question.trim(),
      user: req.user,
      category,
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
              title: buildChatTitle(question),
              moduleType: normalizedModule,
            },
          });

      const userMessage = await tx.message.create({
        data: {
          chatId: chat.id,
          role: 'USER',
          content: question.trim(),
        },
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
      retrievedCount: ragResult.retrievedCount,
      threshold: ragResult.threshold,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/chat/history
 * Returns only the authenticated user's conversations with message counts and optional filters.
 */
const getChatHistory = async (req, res, next) => {
  try {
    const { moduleType, search } = req.query;
    const whereClauses = [{ userId: req.user.id }];

    if (moduleType && String(moduleType).toUpperCase() !== 'ALL') {
      const upper = String(moduleType).trim().toUpperCase();
      if (VALID_MODULE_TYPES.includes(upper)) {
        whereClauses.push({ moduleType: upper });
      }
    }

    if (search && String(search).trim()) {
      whereClauses.push({
        title: {
          contains: String(search).trim(),
          mode: 'insensitive',
        },
      });
    }

    const chats = await prisma.chat.findMany({
      where: { AND: whereClauses },
      orderBy: { updatedAt: 'desc' },
      include: {
        _count: { select: { messages: true } },
      },
    });

    return res.status(200).json({
      success: true,
      count: chats.length,
      chats: chats.map((chat) => ({
        id: chat.id,
        title: chat.title,
        moduleType: chat.moduleType,
        messageCount: chat._count.messages,
        createdAt: chat.createdAt,
        updatedAt: chat.updatedAt,
      })),
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/chat/:id
 * Returns a single conversation and its ordered messages strictly for its owner.
 */
const getChatById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const chat = await prisma.chat.findUnique({
      where: { id },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            role: true,
            content: true,
            sources: true,
            createdAt: true,
          },
        },
      },
    });

    if (!chat) {
      return next(new AppError('Conversation not found.', 404));
    }

    if (chat.userId !== req.user.id) {
      return next(new AppError('Access denied. You do not own this conversation.', 403));
    }

    return res.status(200).json({
      success: true,
      chat: {
        id: chat.id,
        title: chat.title,
        moduleType: chat.moduleType,
        createdAt: chat.createdAt,
        updatedAt: chat.updatedAt,
        messages: chat.messages,
      },
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * DELETE /api/chat/:id
 * Deletes a conversation and cascades all messages strictly for its owner.
 */
const deleteChat = async (req, res, next) => {
  try {
    const { id } = req.params;
    const chat = await prisma.chat.findUnique({
      where: { id },
      select: { id: true, userId: true, title: true },
    });

    if (!chat) {
      return next(new AppError('Conversation not found.', 404));
    }

    if (chat.userId !== req.user.id) {
      return next(new AppError('Access denied. You do not own this conversation.', 403));
    }

    await prisma.chat.delete({ where: { id: chat.id } });

    return res.status(200).json({
      success: true,
      message: 'Conversation deleted successfully.',
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  askQuestion,
  getChatHistory,
  getChatById,
  deleteChat,
};

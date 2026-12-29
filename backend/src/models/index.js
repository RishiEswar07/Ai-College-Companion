const { prisma } = require('../config/database');

module.exports = {
  userModel: prisma.user,
  documentModel: prisma.document,
  documentChunkModel: prisma.documentChunk,
  chatModel: prisma.chat,
  messageModel: prisma.message,
  studentProfileModel: prisma.studentProfile,
};

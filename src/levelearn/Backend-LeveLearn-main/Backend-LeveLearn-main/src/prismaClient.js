const { PrismaClient } = require('@prisma/client');
const { immutabilityExtension } = require('./lib/versioning');

// Penjaga immutabilitas versi soal/pembahasan & respons mentah (ADR-0017 §5) berlaku untuk semua pemakai client ini.
const prisma = new PrismaClient().$extends(immutabilityExtension);

module.exports = prisma;

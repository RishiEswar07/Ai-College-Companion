const fs = require('fs');
const path = require('path');

/**
 * Safe runtime diagnostic for DATABASE_URL and DIRECT_URL.
 * NEVER prints passwords, usernames, full URLs, query values, API keys, or JWT secrets.
 */
function classifyFirstChar(value) {
  if (!value || value.length === 0) return 'empty';
  const ch = value[0];
  if (ch === '"' || ch === "'" || ch === '\u201c' || ch === '\u201d' || ch === '\u2018' || ch === '\u2019') {
    return `quote (charCode ${ch.charCodeAt(0)})`;
  }
  if (ch === '\uFEFF') return 'utf8-bom (charCode 65279)';
  if (/\s/.test(ch)) return `whitespace (charCode ${ch.charCodeAt(0)})`;
  if (/[A-Za-z]/.test(ch)) return `letter (charCode ${ch.charCodeAt(0)})`;
  return `other (charCode ${ch.charCodeAt(0)})`;
}

function classifyScheme(value) {
  if (!value) return 'empty';
  const lower = value.toLowerCase();
  if (lower.startsWith('postgresql://')) return 'postgresql://';
  if (lower.startsWith('postgres://')) return 'postgres://';
  if (/^["'\u201c\u201d\u2018\u2019]/.test(value)) return 'starts-with-quote';
  if (/^(database_url|direct_url)\s*=/i.test(value)) return 'duplicate-key-prefix';
  if (/^\s/.test(value)) return 'starts-with-whitespace';
  if (/^\uFEFF/.test(value)) return 'starts-with-bom';
  if (/^prisma(\+postgres)?:\/\//i.test(value)) return 'prisma-accelerate-scheme';
  if (/^https?:\/\//i.test(value)) return 'http-scheme-not-postgres';
  return 'other-unrecognized';
}

function inspectUrlVar(name) {
  const raw = process.env[name];
  const exists = raw !== undefined;

  if (!exists) {
    return {
      variable: name,
      exists: false,
      note: 'Environment variable is NOT set in this process.',
    };
  }

  const trimmed = raw.trim();
  const hasLeadingOrTrailingWhitespace = raw !== trimmed;
  const hasInternalWhitespaceOrNewline = /\s/.test(trimmed);
  const hasLeadingQuote = /^["'\u201c\u201d\u2018\u2019]/.test(trimmed);
  const hasTrailingQuote = /["'\u201c\u201d\u2018\u2019]$/.test(trimmed);
  const hasDuplicateKeyPrefix = /^(database_url|direct_url)\s*=/i.test(trimmed);
  const startsWithValidScheme = /^postgres(ql)?:\/\//i.test(trimmed);
  const hasPlaceholders = /[<>\[\]]/.test(trimmed);

  // Structural character checks without exposing any substring
  const atCount = (trimmed.match(/@/g) || []).length;
  let urlParseSucceeded = false;
  let hostnameValid = false;
  let hostnameType = 'unknown';
  let portValid = false;
  let portValue = null;
  let hasSslModeRequire = false;

  try {
    const parsed = new URL(trimmed);
    urlParseSucceeded = true;
    const host = parsed.hostname || '';
    hostnameValid =
      host.length > 0 &&
      /^[a-zA-Z0-9.-]+$/.test(host) &&
      !host.startsWith('.') &&
      !host.endsWith('.');

    if (host.endsWith('.pooler.supabase.com')) hostnameType = 'supabase-pooler';
    else if (host.endsWith('.supabase.co')) hostnameType = 'supabase-direct';
    else if (host === 'localhost' || host === '127.0.0.1') hostnameType = 'localhost';
    else if (hostnameValid) hostnameType = 'other-valid-host';

    if (parsed.port === '') {
      portValid = true;
      portValue = 'default (5432)';
    } else {
      const p = Number(parsed.port);
      portValid = Number.isInteger(p) && p >= 1 && p <= 65535;
      portValue = portValid ? p : 'invalid';
    }

    hasSslModeRequire = parsed.searchParams.get('sslmode') === 'require';
  } catch {
    urlParseSucceeded = false;
  }

  return {
    variable: name,
    exists: true,
    length: raw.length,
    emptyOrWhitespaceOnly: trimmed.length === 0,
    firstCharClassification: classifyFirstChar(raw),
    detectedSchemeClass: classifyScheme(raw),
    startsWithPostgresScheme: startsWithValidScheme,
    hasLeadingOrTrailingQuotes: hasLeadingQuote || hasTrailingQuote,
    hasLeadingQuote,
    hasTrailingQuote,
    hasLeadingOrTrailingWhitespace,
    hasInternalWhitespaceOrNewline,
    hasDuplicateKeyPrefix,
    hasPlaceholderBrackets: hasPlaceholders,
    atSignCount: atCount,
    multipleAtSignsWarning: atCount > 1,
    urlParseSucceeded,
    hostnameValid,
    hostnameType,
    portValid,
    port: portValue,
    hasSslModeRequire,
  };
}

function main() {
  // Intentionally check raw process.env FIRST (exactly what Render passes to Prisma)
  const cwd = process.cwd();
  const hasDotEnvFile = fs.existsSync(path.join(cwd, '.env'));
  const schemaPath = path.join(cwd, 'prisma', 'schema.prisma');
  const hasSchema = fs.existsSync(schemaPath);
  const prismaConfigFiles = fs
    .readdirSync(cwd)
    .filter((f) => /^prisma\.config\./i.test(f));

  const report = {
    runtime: {
      nodeVersion: process.version,
      nodeEnv: process.env.NODE_ENV || 'unset',
      hasDotEnvFileInCwd: hasDotEnvFile,
      hasSchemaInCwd: hasSchema,
      prismaConfigOverrides: prismaConfigFiles,
    },
    prismaMigrationNote:
      'In backend/prisma/schema.prisma, both url=env("DATABASE_URL") and directUrl=env("DIRECT_URL") are declared. Prisma migrate deploy validates BOTH URLs and connects using DIRECT_URL.',
    checks: [inspectUrlVar('DATABASE_URL'), inspectUrlVar('DIRECT_URL')],
  };

  console.log(JSON.stringify(report, null, 2));

  const failed = report.checks.some(
    (c) =>
      !c.exists ||
      !c.startsWithPostgresScheme ||
      c.hasLeadingOrTrailingQuotes ||
      c.hasLeadingOrTrailingWhitespace ||
      c.hasInternalWhitespaceOrNewline ||
      c.hasDuplicateKeyPrefix ||
      c.hasPlaceholderBrackets ||
      !c.urlParseSucceeded ||
      !c.hostnameValid ||
      !c.portValid
  );

  if (failed) {
    console.error(
      '\nDIAGNOSTIC RESULT: INVALID — One or more database URL variables failed format validation above.'
    );
    process.exit(1);
  }

  console.log('\nDIAGNOSTIC RESULT: VALID — Both DATABASE_URL and DIRECT_URL pass safe format checks.');
}

main();

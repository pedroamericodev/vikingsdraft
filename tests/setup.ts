/**
 * Banco de teste isolado (prisma/<TEST_DB_NAME>.db), recriado por
 * scripts/test.mjs antes de cada execução. Nunca aponta para o dev.db.
 */
const dbName = (process.env.TEST_DB_NAME ?? "test").replace(/[^a-z0-9_-]/gi, "");
process.env.DATABASE_URL = `file:./${dbName}.db`;
process.env.AUTH_SECRET = process.env.AUTH_SECRET ?? "test-secret-test-secret-test-secret";
process.env.ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "test";
process.env.INTEGRATION_API_TOKEN = process.env.INTEGRATION_API_TOKEN ?? "test-token";

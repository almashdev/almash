// The highest migration number this build was made for (section 4). Every response carries x-almash-schema with it;
// GET /api/health compares it with the database's. src/lib/schema-marker.test.ts fails until it matches db/migrations.
export const SCHEMA_MARKER = '0019';

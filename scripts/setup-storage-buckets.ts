/**
 * scripts/setup-storage-buckets.ts
 *
 * Creates the two private storage buckets for the Zillions app.
 * Run once after deploying migration 001_zillions_schema.sql.
 *
 * Usage:
 *   npx tsx scripts/setup-storage-buckets.ts
 *
 * Requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local
 */

import { createClient } from "@supabase/supabase-js";
import * as fs from "fs";
import * as path from "path";
import * as dotenv from "dotenv";

// Load .env.local
const envPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY"
  );
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey);

const buckets = [
  {
    name: "design-uploads",
    options: {
      public: false,
      fileSizeLimit: 50 * 1024 * 1024, // 50 MB
      allowedMimeTypes: [
        "image/png",
        "image/jpeg",
        "image/gif",
        "image/svg+xml",
        "application/pdf",
        "application/postscript",
        "image/vnd.adobe.photoshop",
      ],
    },
  },
  {
    name: "canvas-renders",
    options: {
      public: false,
      fileSizeLimit: 10 * 1024 * 1024, // 10 MB
      allowedMimeTypes: ["image/png"],
    },
  },
];

async function main() {
  for (const bucket of buckets) {
    const { data, error } = await supabase.storage.createBucket(
      bucket.name,
      bucket.options
    );

    if (error) {
      if (error.message.includes("already exists")) {
        console.log(`✓ Bucket "${bucket.name}" already exists — skipping`);
      } else {
        console.error(`✗ Failed to create bucket "${bucket.name}":`, error.message);
      }
    } else {
      console.log(`✓ Created bucket "${bucket.name}"`);
    }
  }

  console.log("\nDone. Now run migration 003_zillions_storage.sql in the");
  console.log("Supabase SQL editor to set up storage RLS policies.");
}

main();

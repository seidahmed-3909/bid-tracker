import "dotenv/config";
import { seedWorkspaceData } from "./seed-data";
import { pool } from "./index";

async function main() {
  const result = await seedWorkspaceData();
  console.log(result.seeded ? "Database seeded successfully." : "Database already seeded; skipped.");
  await pool.end();
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});

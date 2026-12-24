#!/usr/bin/env node
/**
 * Promote an existing Wanderlust user to the "admin" role.
 *
 * Usage:
 *   npm run make-admin -- you@example.com
 *   npm run make-admin -- username
 *
 * Admin accounts log in through the normal /login page.
 */
require("dotenv").config();
const mongoose = require("mongoose");
const User = require("../models/user");

async function main() {
  const identifier = (process.argv[2] || "").trim();
  if (!identifier) {
    console.error("Usage: npm run make-admin -- <email-or-username>");
    process.exit(1);
  }

  const dbUrl = process.env.ATLASDB_URL || process.env.DB_URL;
  if (!dbUrl) {
    console.error("Missing ATLASDB_URL in .env");
    process.exit(1);
  }

  await mongoose.connect(dbUrl);
  try {
    const user = await User.findOne({
      $or: [{ email: identifier.toLowerCase() }, { username: identifier }]
    });

    if (!user) {
      console.error(`No user found matching "${identifier}".`);
      process.exitCode = 1;
      return;
    }

    user.role = "admin";
    await user.save();
    console.log(`✓ ${user.username} <${user.email}> is now an administrator.`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error("Failed to promote user:", err.message);
  process.exit(1);
});

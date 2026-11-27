// backfill_tokens.js
// Run with: node backfill_tokens.js
// This script iterates over all InterviewRound documents and generates a candidateToken
// for any round that does not already have one.

const path = require('path');
const mongoose = require('mongoose');
const crypto = require('crypto');

// Load .env from the hrms-back root
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const mongoUri = process.env.MONGO_URI;
if (!mongoUri) {
  console.error('MONGO_URI not set in .env');
  process.exit(1);
}

async function main() {
  try {
    await mongoose.connect(mongoUri);
    console.log('Connected to MongoDB');
    const InterviewRound = require(path.resolve(__dirname, '../models/InterviewRound'));

    const roundsWithoutToken = await InterviewRound.find({ candidateToken: { $exists: false } });
    console.log(`Found ${roundsWithoutToken.length} rounds without a token`);

    for (const round of roundsWithoutToken) {
      round.candidateToken = crypto.randomUUID();
      await round.save();
      console.log(`Backfilled token for round ${round._id}`);
    }

    console.log('Backfill completed');
    process.exit(0);
  } catch (err) {
    console.error('Error during backfill:', err);
    process.exit(1);
  }
}

main();

const dns = require('node:dns');
const path = require('node:path');

require('dotenv').config({
  path: process.env.ENV_FILE
    ? path.resolve(process.cwd(), process.env.ENV_FILE)
    : path.join(__dirname, '..', '.env'),
});

if (
  process.env.MONGO_URI &&
  process.env.MONGO_URI.startsWith('mongodb+srv://')
) {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
}

const mongoose = require('mongoose');
const User = require('../models/User');

async function main() {
  const args = process.argv.slice(2);
  const revoke = args.includes('--revoke');
  const email = args.find((arg) => !arg.startsWith('--'));

  if (!email) {
    console.error('Usage: npm run make-admin -- <email> [--revoke]');
    process.exitCode = 1;
    return;
  }
  if (!process.env.MONGO_URI) {
    console.error('MONGO_URI is not configured');
    process.exitCode = 1;
    return;
  }

  await mongoose.connect(process.env.MONGO_URI, {
    serverSelectionTimeoutMS: 10000,
  });

  const role = revoke ? 'user' : 'admin';
  const user = await User.findOneAndUpdate(
    { email: email.trim().toLowerCase() },
    { $set: { role } },
    { new: true }
  );

  if (!user) {
    console.error(`No user found with email: ${email}`);
    process.exitCode = 1;
  } else {
    console.log(`${user.email} is now ${role}.`);
  }

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err.message);
  try {
    await mongoose.disconnect();
  } catch {
    // ignore disconnect errors
  }
  process.exitCode = 1;
});

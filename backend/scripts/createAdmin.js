const dotenv = require('dotenv');
const bcrypt = require('bcryptjs');

dotenv.config();

const { connectMongoDB, disconnectMongoDB } = require('../config/mongodb');
const User = require('../models/User');
const { isValidEmail } = require('../utils/validators');

/**
 * Separate Admin Creation Script (Module 4).
 * Public registration only creates student accounts; admins must be created via this CLI script.
 *
 * Usage:
 *   node scripts/createAdmin.js "<Name>" "<Email>" "<Password>"
 * Or using environment variables:
 *   ADMIN_NAME="..." ADMIN_EMAIL="..." ADMIN_PASSWORD="..." node scripts/createAdmin.js
 */
const createAdmin = async () => {
  const name = (process.argv[2] || process.env.ADMIN_NAME || '').trim();
  const email = (process.argv[3] || process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.argv[4] || process.env.ADMIN_PASSWORD || '';

  if (!name || !isValidEmail(email) || password.length < 6) {
    console.error(
      'Usage: node scripts/createAdmin.js "<Name>" "<admin@domain.com>" "<min6charPassword>"'
    );
    process.exit(1);
  }

  try {
    await connectMongoDB();

    const existing = await User.findOne({ email });
    if (existing) {
      if (existing.role === 'admin') {
        console.log(`[CreateAdmin] Admin account already exists for ${email}.`);
      } else {
        existing.role = 'admin';
        await existing.save();
        console.log(`[CreateAdmin] Existing user ${email} promoted to admin.`);
      }
      return;
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const admin = await User.create({
      name,
      email,
      password: hashedPassword,
      role: 'admin'
    });

    console.log(`[CreateAdmin] Admin created successfully: ${admin.email} (id: ${admin._id})`);
  } catch (err) {
    console.error('[CreateAdmin] Failed:', err.message);
    process.exitCode = 1;
  } finally {
    await disconnectMongoDB();
  }
};

createAdmin();

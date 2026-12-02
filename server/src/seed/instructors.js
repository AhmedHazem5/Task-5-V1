import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { migrateInstructorPasswords } from '../migrations/instructorPasswords.js';
import { hashInstructorPassword, Instructor } from '../models/Instructor.js';

// Demo credentials. Only the derived hashes are written to MongoDB.
const instructors = [
  {
    name: 'Prof. Alice Smith',
    username: 'prof.smith',
    password: 'password123',
    department: 'CS',
    role: 'instructor',
    privateEmail: 'alice.smith@university.edu',
    privatePhone: '+1-555-0101'
  },
  {
    name: 'Prof. Brian Jones',
    username: 'prof.jones',
    password: 'mathRules!',
    department: 'Math',
    role: 'instructor',
    privateEmail: 'brian.jones@university.edu',
    privatePhone: '+1-555-0102'
  },
  {
    name: 'Prof. Chen Lee',
    username: 'prof.lee',
    password: 'linalg2024',
    department: 'Math',
    role: 'instructor',
    privateEmail: 'chen.lee@university.edu',
    privatePhone: '+1-555-0103'
  },
  {
    name: 'Portal Administrator',
    username: 'admin',
    password: 'S3cr3t-Admin-Pw!',
    department: 'IT',
    role: 'superadmin',
    apiKey: 'acl_live_9f3b2c7d8e4a1b6f0d5c2a9e',
    privateEmail: 'root@university.edu',
    privatePhone: '+1-555-0000'
  }
];

async function run() {
  await connectDB();
  try {
    await migrateInstructorPasswords();
    await Instructor.init();
    const now = new Date();
    let inserted = 0;
    for (const { password, ...profile } of instructors) {
      const passwordHash = await hashInstructorPassword(password);
      const result = await Instructor.updateOne(
        { username: profile.username },
        { $setOnInsert: { ...profile, passwordHash, createdAt: now, updatedAt: now } },
        { upsert: true, timestamps: false }
      );
      inserted += result.upsertedCount;
    }
    console.log(`Added ${inserted} demo instructor(s).`);
  } finally {
    await mongoose.disconnect();
  }
}

run().catch(() => {
  console.error('Instructor seed failed.');
  process.exitCode = 1;
});

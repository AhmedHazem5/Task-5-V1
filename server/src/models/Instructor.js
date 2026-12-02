import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import mongoose from 'mongoose';

const deriveKey = promisify(scrypt);
const keyLength = 32;
const scryptOptions = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

export async function hashInstructorPassword(password) {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt, keyLength, scryptOptions);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}

const instructorSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    username: { type: String, required: true, unique: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    department: { type: String },
    role: { type: String, default: 'instructor' }, // 'instructor' | 'superadmin'

    apiKey: { type: String, select: false },
    privateEmail: { type: String, select: false },
    privatePhone: { type: String, select: false }
  },
  { timestamps: true }
);

instructorSchema.methods.comparePassword = async function (password) {
  const hash = /^([a-f0-9]{32}):([a-f0-9]{64})$/.exec(this.passwordHash);
  if (!hash) return false;

  const salt = Buffer.from(hash[1], 'hex');
  const expected = Buffer.from(hash[2], 'hex');
  const key = await deriveKey(password, salt, keyLength, scryptOptions);
  return timingSafeEqual(key, expected);
};

export const Instructor = mongoose.model('Instructor', instructorSchema);

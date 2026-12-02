import { afterAll, beforeAll, expect, test } from '@jest/globals';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import app from '../src/app.js';
import { migrateInstructorPasswords } from '../src/migrations/instructorPasswords.js';
import { hashInstructorPassword, Instructor } from '../src/models/Instructor.js';

const username = 'prof.test';
const password = 'é'.repeat(40) + ' demo password';
const runCommand = promisify(execFile);
let database;
let instructorId;

beforeAll(async () => {
  database = await MongoMemoryServer.create({
    binary: { version: process.env.MONGOMS_VERSION || '7.0.24' }
  });
  await mongoose.connect(database.getUri());
  const { insertedId } = await Instructor.collection.insertOne({
    name: 'Prof. Alice [Smith]',
    username,
    password,
    department: 'Math',
    role: 'instructor',
    apiKey: 'fixture-key',
    privateEmail: 'fixture@example.com',
    privatePhone: '555-0100'
  });
  instructorId = insertedId;
  await Instructor.create({
    name: 'Prof. Tim Example',
    username: 'prof.example',
    passwordHash: await hashInstructorPassword(password),
    department: 'CS',
    role: 'instructor'
  });

  await migrateInstructorPasswords();
}, 120_000);

afterAll(async () => {
  await mongoose.disconnect();
  await database?.stop();
});

test('preserves existing credentials while replacing plaintext with a salted hash', async () => {
  const collection = Instructor.collection;
  const migrated = await collection.findOne({ _id: instructorId });
  const fresh = await collection.findOne({ username: 'prof.example' });
  expect(migrated).not.toHaveProperty('password');
  expect(migrated.passwordHash).toMatch(/^[a-f0-9]{32}:[a-f0-9]{64}$/);
  expect(migrated.passwordHash).not.toBe(fresh.passwordHash);

  await migrateInstructorPasswords();
  expect((await collection.findOne({ _id: instructorId })).passwordHash)
    .toBe(migrated.passwordHash);

  await request(app).post('/api/instructors/login').send({ username, password })
    .expect(200, {
      instructor: {
        id: instructorId.toString(),
        name: 'Prof. Alice [Smith]',
        username,
        department: 'Math',
        role: 'instructor'
      }
    });
  await request(app).post('/api/instructors/login')
    .send({ username, password: password + '!' })
    .expect(401, { message: 'Invalid credentials' });
});

test.each([
  { username: ['prof.test'], password },
  { username, password: { value: 'text' } },
  { username, password: 123 },
  { username, password, extra: true },
  { username, password, '$invalid': true },
  { username, password: { 'invalid.key': 'text' } }
])('rejects invalid login body %#', async (body) => {
  await request(app).post('/api/instructors/login').send(body).expect(400);
});

test.each([
  { name: ['Alice', 'Tim'] },
  { name: { value: 'Alice' } },
  { name: 'Alice\0Smith' },
  { '$invalid': 'text' },
  { role: { '$invalid': 'text' } },
  { password: 'text' },
  { passwordHash: 'text' },
  { apiKey: 'text' },
  { privateEmail: 'text' },
  { privatePhone: 'text' }
])('rejects invalid search parameters %#', async (query) => {
  await request(app).get('/api/instructors/search').query(query).expect(400);
});

test('search and directory return only public fields', async () => {
  const alice = {
    _id: instructorId.toString(),
    name: 'Prof. Alice [Smith]',
    department: 'Math',
    role: 'instructor'
  };

  for (const name of ['smith', '[Smith]']) {
    await request(app).get('/api/instructors/search')
      .query({ name })
      .expect(200, { count: 1, instructors: [alice] });
  }
  await request(app).get('/api/instructors/search')
    .query({ department: 'Math', role: 'instructor' })
    .expect(200, { count: 1, instructors: [alice] });

  const { body } = await request(app).get('/api/instructors').expect(200);
  expect(body.instructors).toHaveLength(2);
  expect(body.instructors[0]).toEqual(alice);
  expect(Object.keys(body.instructors[1]).sort()).toEqual(Object.keys(alice).sort());
});

test('seeding adds missing accounts without replacing stored credentials', async () => {
  const seedScript = fileURLToPath(new URL('../src/seed/instructors.js', import.meta.url));
  const options = { env: { ...process.env, MONGO_URI: database.getUri() } };
  await runCommand(process.execPath, [seedScript], options);
  const seeded = await Instructor.collection.findOne({ username: 'prof.smith' });
  expect(seeded).not.toHaveProperty('password');
  expect(seeded.passwordHash).toMatch(/^[a-f0-9]{32}:[a-f0-9]{64}$/);

  await runCommand(process.execPath, [seedScript], options);
  expect(await Instructor.collection.findOne({ username: 'prof.smith' })).toEqual(seeded);
  expect(await Instructor.collection.countDocuments({ _id: instructorId })).toBe(1);
}, 15_000);

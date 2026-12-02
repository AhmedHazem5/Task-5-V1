import { hashInstructorPassword, Instructor } from '../models/Instructor.js';

export async function migrateInstructorPasswords() {
  const collection = Instructor.collection;
  const legacyFilter = { password: { $type: 'string' }, passwordHash: { $exists: false } };
  const legacyAccounts = collection.find(legacyFilter, {
    projection: { password: 1 }
  });

  for await (const { _id, password } of legacyAccounts) {
    const passwordHash = await hashInstructorPassword(password);
    // Replace both fields atomically so concurrent starts and retries can skip migrated rows.
    await collection.updateOne(
      { _id, ...legacyFilter },
      { $set: { passwordHash }, $unset: { password: '' } }
    );
  }
}

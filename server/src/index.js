import dotenv from 'dotenv';
dotenv.config();
import app from './app.js';
import { connectDB } from './config/db.js';
import { migrateInstructorPasswords } from './migrations/instructorPasswords.js';

const PORT = process.env.PORT || 4000;

async function bootstrap() {
  await connectDB();
  await migrateInstructorPasswords();
  app.listen(PORT, () => {
    console.log(`API listening on http://localhost:${PORT}`);
  });
}
bootstrap().catch(() => {
  console.error('API startup failed while preparing instructor accounts');
  process.exit(1);
});

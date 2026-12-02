import { Router } from 'express';
import mongoSanitize from 'express-mongo-sanitize';
import {
  loginInstructor,
  getDirectory,
  searchInstructors
} from '../controllers/instructorController.js';

const router = Router();

function rejectUnsafeKeys(req, res, next) {
  if (mongoSanitize.has(req.body ?? {}) || mongoSanitize.has(req.query)) {
    return res.status(400).json({ message: 'Invalid request keys' });
  }
  next();
}

router.post('/login', rejectUnsafeKeys, loginInstructor);
router.get('/', getDirectory);
router.get('/search', rejectUnsafeKeys, searchInstructors);

export default router;

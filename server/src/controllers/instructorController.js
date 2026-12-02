import Joi from 'joi';
import { Instructor } from '../models/Instructor.js';

const publicFields = 'name department role';
const loginSchema = Joi.object({
  username: Joi.string().required(),
  password: Joi.string().required()
}).required();
const searchSchema = Joi.object({
  name: Joi.string().max(120).pattern(/^[^\0]*$/).allow(''),
  department: Joi.string().max(120),
  role: Joi.string().max(120)
}).required();

export async function loginInstructor(req, res, next) {
  try {
    const { value, error } = loginSchema.validate(req.body, { convert: false });
    if (error) {
      return res.status(400).json({ message: 'Provide a username and password as strings' });
    }

    const instructor = await Instructor.findOne({ username: value.username })
      .select(`${publicFields} username +passwordHash`);
    if (!instructor || !(await instructor.comparePassword(value.password))) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    return res.json({
      instructor: {
        id: instructor.id,
        name: instructor.name,
        username: instructor.username,
        department: instructor.department,
        role: instructor.role
      }
    });
  } catch (err) {
    next(err);
  }
}

export async function getDirectory(req, res, next) {
  try {
    const instructors = await Instructor.find()
      .select(publicFields)
      .sort({ name: 1 })
      .lean();
    res.json({ instructors });
  } catch (err) {
    next(err);
  }
}

export async function searchInstructors(req, res, next) {
  try {
    const { value, error } = searchSchema.validate(req.query, { convert: false });
    if (error) {
      return res.status(400).json({ message: 'Use name, department, or role with a single text value' });
    }

    const { name, department, role } = value;
    const filter = {};
    if (name?.trim()) {
      const literalName = name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.name = new RegExp(literalName, 'i');
    }
    if (department !== undefined) filter.department = department;
    if (role !== undefined) filter.role = role;

    const instructors = await Instructor.find(filter).select(publicFields).lean();
    res.json({ count: instructors.length, instructors });
  } catch (err) {
    next(err);
  }
}

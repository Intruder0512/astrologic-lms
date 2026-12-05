const crypto = require('crypto');
const asyncHandler = require('express-async-handler');
const User = require('../models/User');
const Student = require('../models/Student');
const Course = require('../models/Course');
const Batch = require('../models/Batch');

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ROLES = ['admin', 'instructor', 'student'];

// @desc    List every user (all roles) with search, filters and paging
// @route   GET /api/admin/users?q=&role=&status=&page=&limit=
// @access  Private/Admin
const listUsers = asyncHandler(async (req, res) => {
  const { q, role, status } = req.query;
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 25, 1), 100);

  const filter = {};
  if (role && ROLES.includes(role)) filter.role = role;
  if (status === 'active') filter.isActive = true;
  if (status === 'inactive') filter.isActive = false;
  if (q && String(q).trim()) {
    const rx = new RegExp(escapeRegex(String(q).trim().slice(0, 60)), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }, { whatsapp: rx }];
  }

  const [users, total, roleCounts] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    User.countDocuments(filter),
    User.aggregate([{ $group: { _id: '$role', n: { $sum: 1 } } }]),
  ]);

  const students = await Student.find({ user: { $in: users.map((u) => u._id) } })
    .populate('enrollments.course', 'title')
    .populate('enrollments.batch', 'batchName')
    .lean();
  const byUser = new Map(students.map((s) => [String(s.user), s]));

  const rows = users.map((u) => {
    const st = byUser.get(String(u._id));
    return {
      id: u._id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      whatsapp: u.whatsapp,
      role: u.role,
      isActive: u.isActive,
      lastLoginAt: u.lastLoginAt,
      createdAt: u.createdAt,
      student: st
        ? {
            id: st._id,
            admissionStatus: st.admissionStatus,
            enrollments: (st.enrollments || []).map((e) => ({
              courseId: e.course?._id,
              course: e.course?.title,
              batchId: e.batch?._id,
              batch: e.batch?.batchName,
              status: e.status,
            })),
          }
        : null,
    };
  });

  const counts = { admin: 0, instructor: 0, student: 0 };
  roleCounts.forEach((r) => {
    counts[r._id] = r.n;
  });

  res.json({ success: true, total, page, pages: Math.ceil(total / limit), counts, users: rows });
});

// @desc    Create a user of any role (students get an approved profile)
// @route   POST /api/admin/users
// @access  Private/Admin
const createUser = asyncHandler(async (req, res) => {
  const { name, email, password, phone, role = 'student' } = req.body;
  if (!name || !email || !password) {
    res.status(400);
    throw new Error('Name, email and password are required');
  }
  if (String(password).length < 6) {
    res.status(400);
    throw new Error('Password must be at least 6 characters');
  }
  if (!ROLES.includes(role)) {
    res.status(400);
    throw new Error('Role must be admin, instructor or student');
  }
  if (await User.findOne({ email: String(email).toLowerCase() })) {
    res.status(400);
    throw new Error('An account with this email already exists');
  }

  const user = await User.create({ name, email, password, phone, role });
  if (role === 'student') {
    await Student.create({ user: user._id, admissionStatus: 'approved' });
  }
  res.status(201).json({ success: true, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
});

// @desc    Update name/phone/role/active flag
// @route   PUT /api/admin/users/:id
// @access  Private/Admin
const updateUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) {
    res.status(404);
    throw new Error('User not found');
  }
  const isSelf = String(user._id) === String(req.user._id);
  const { name, phone, whatsapp, role, isActive, microsoftUpn } = req.body;

  if (isSelf && ((role && role !== user.role) || isActive === false)) {
    res.status(400);
    throw new Error('You cannot change your own role or deactivate your own account');
  }
  if (role !== undefined && !ROLES.includes(role)) {
    res.status(400);
    throw new Error('Role must be admin, instructor or student');
  }

  if (name !== undefined && String(name).trim()) user.name = String(name).trim();
  if (phone !== undefined) user.phone = phone;
  if (whatsapp !== undefined) user.whatsapp = whatsapp;
  if (microsoftUpn !== undefined) user.microsoftUpn = microsoftUpn;
  if (isActive !== undefined) user.isActive = !!isActive;
  if (role !== undefined && role !== user.role) {
    user.role = role;
    if (role === 'student' && !(await Student.findOne({ user: user._id }))) {
      await Student.create({ user: user._id, admissionStatus: 'approved' });
    }
  }
  await user.save();

  res.json({ success: true, user: { id: user._id, name: user.name, role: user.role, isActive: user.isActive } });
});

// @desc    Reset a user's password to a generated temporary one (shown once)
// @route   POST /api/admin/users/:id/reset-password
// @access  Private/Admin
const resetUserPassword = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id).select('+password');
  if (!user) {
    res.status(404);
    throw new Error('User not found');
  }
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(10);
  const temp = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  user.password = temp;
  await user.save();
  res.json({ success: true, temporaryPassword: temp, message: 'Share this with the user now; it is not shown again.' });
});

// @desc    Enroll a student user in a course (optionally in a batch). Used for
//          offline admissions and manual corrections.
// @route   POST /api/admin/users/:id/enroll   { courseId, batchId? }
// @access  Private/Admin
const enrollUser = asyncHandler(async (req, res) => {
  const { courseId, batchId } = req.body;
  const user = await User.findById(req.params.id);
  if (!user || user.role !== 'student') {
    res.status(400);
    throw new Error('Only student accounts can be enrolled in a course');
  }
  const course = await Course.findById(courseId);
  if (!course) {
    res.status(404);
    throw new Error('Course not found');
  }

  let batch = null;
  if (batchId) {
    batch = await Batch.findById(batchId);
    if (!batch || String(batch.course) !== String(course._id)) {
      res.status(400);
      throw new Error('That batch does not belong to this course');
    }
  }

  let student = await Student.findOne({ user: user._id });
  if (!student) student = await Student.create({ user: user._id, admissionStatus: 'approved' });

  let enrollment = student.enrollments.find((e) => String(e.course) === String(course._id));
  const previousBatch = enrollment?.batch ? String(enrollment.batch) : null;
  if (!enrollment) {
    student.enrollments.push({ course: course._id, status: 'active' });
    enrollment = student.enrollments[student.enrollments.length - 1];
  }
  enrollment.status = 'active';

  if (batch && previousBatch !== String(batch._id)) {
    if (batch.enrolledCount >= batch.maxCapacity) {
      res.status(400);
      throw new Error('That batch is full');
    }
    enrollment.batch = batch._id;
    batch.enrolledCount += 1;
    await batch.save();
    if (previousBatch) await Batch.updateOne({ _id: previousBatch, enrolledCount: { $gt: 0 } }, { $inc: { enrolledCount: -1 } });
  }
  student.admissionStatus = batch || enrollment.batch ? 'batch_allocated' : 'approved';
  await student.save();

  res.json({ success: true, message: `Enrolled in ${course.title}` });
});

// @desc    Pause, resume, complete or drop an enrollment
// @route   PUT /api/admin/users/:id/enrollment   { courseId, status }
// @access  Private/Admin
const setEnrollmentStatus = asyncHandler(async (req, res) => {
  const { courseId, status } = req.body;
  if (!['active', 'completed', 'dropped', 'suspended'].includes(status)) {
    res.status(400);
    throw new Error('Status must be active, completed, dropped or suspended');
  }
  const student = await Student.findOne({ user: req.params.id });
  const enrollment = student?.enrollments.find((e) => String(e.course) === String(courseId));
  if (!enrollment) {
    res.status(404);
    throw new Error('Enrollment not found');
  }
  enrollment.status = status;
  await student.save();
  res.json({ success: true });
});

module.exports = { listUsers, createUser, updateUser, resetUserPassword, enrollUser, setEnrollmentStatus };

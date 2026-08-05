const asyncHandler = require('express-async-handler');
const Course = require('../models/Course');
const Batch = require('../models/Batch');

// @desc    List published courses with filters (Section 4.3)
// @route   GET /api/courses
// @access  Public
// Query params: category, level, mode, language, instructor, certification, search, page, limit
const getCourses = asyncHandler(async (req, res) => {
  const {
    category,
    level,
    mode,
    language,
    instructor,
    certification,
    search,
    page = 1,
    limit = 12,
  } = req.query;

  const filter = { status: 'published' };

  if (category) filter.category = category;
  if (level) filter.level = level;
  if (mode) filter.mode = mode;
  if (language) filter.language = language;
  if (instructor) filter.instructors = instructor;
  if (certification === 'true') filter.certificateOffered = true;
  if (search) {
    filter.$or = [
      { title: { $regex: search, $options: 'i' } },
      { shortDescription: { $regex: search, $options: 'i' } },
    ];
  }

  const skip = (Number(page) - 1) * Number(limit);

  const [courses, total] = await Promise.all([
    Course.find(filter)
      .populate('instructors', 'name')
      .select('-syllabus -faqs -description') // keep catalogue payload light
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit)),
    Course.countDocuments(filter),
  ]);

  res.json({
    success: true,
    count: courses.length,
    total,
    page: Number(page),
    pages: Math.ceil(total / Number(limit)),
    courses,
  });
});

// @desc    Get single course detail page with upcoming batches (Section 4.4)
// @route   GET /api/courses/:slug
// @access  Public
const getCourseBySlug = asyncHandler(async (req, res) => {
  const course = await Course.findOne({ slug: req.params.slug, status: 'published' }).populate(
    'instructors',
    'name'
  );

  if (!course) {
    res.status(404);
    throw new Error('Course not found');
  }

  const batches = await Batch.find({
    course: course._id,
    status: { $in: ['upcoming', 'ongoing'] },
  }).sort({ startDate: 1 });

  res.json({ success: true, course, batches });
});

// @desc    Create a course
// @route   POST /api/admin/courses
// @access  Private/Admin
function buildCourseData(body, file, existingImage) {
  const data = {
    title: body.title,
    courseCode: body.courseCode,
    category: body.category,
    level: body.level,
    mode: body.mode,
    shortDescription: body.shortDescription,
    description: body.description,
    status: body.status,
    language: body.language || 'both',
    certificateOffered: body.certificateOffered === 'false' ? false : true,
  };
  if (body.fee !== undefined && body.fee !== '') data.fee = Number(body.fee);
  if (body.durationWeeks !== undefined && body.durationWeeks !== '') {
    data.durationWeeks = Number(body.durationWeeks);
  }
  if (file) {
    data.image = `/uploads/courses/${file.filename}`;
  } else if (existingImage !== undefined) {
    data.image = existingImage; // keep whatever was already set when no new file is uploaded
  }
  return data;
}

// @desc    Create a course
// @route   POST /api/admin/courses
// @access  Private/Admin
const createCourse = asyncHandler(async (req, res) => {
  const course = await Course.create(buildCourseData(req.body, req.file));
  res.status(201).json({ success: true, course });
});

// @desc    Update a course
// @route   PUT /api/admin/courses/:id
// @access  Private/Admin
const updateCourse = asyncHandler(async (req, res) => {
  const existing = await Course.findById(req.params.id);
  if (!existing) {
    res.status(404);
    throw new Error('Course not found');
  }

  const course = await Course.findByIdAndUpdate(
    req.params.id,
    buildCourseData(req.body, req.file, existing.image),
    { new: true, runValidators: true }
  );

  res.json({ success: true, course });
});

// @desc    Delete (archive) a course - soft delete preferred over hard delete
// @route   DELETE /api/admin/courses/:id
// @access  Private/Admin
const archiveCourse = asyncHandler(async (req, res) => {
  const course = await Course.findByIdAndUpdate(
    req.params.id,
    { status: 'archived' },
    { new: true }
  );

  if (!course) {
    res.status(404);
    throw new Error('Course not found');
  }

  res.json({ success: true, message: 'Course archived', course });
});

// @desc    List all courses for admin (any status)
// @route   GET /api/admin/courses
// @access  Private/Admin
const getAllCoursesAdmin = asyncHandler(async (req, res) => {
  const courses = await Course.find().populate('instructors', 'name').sort({ createdAt: -1 });
  res.json({ success: true, count: courses.length, courses });
});

// @desc    Re-sync the course catalogue from the maintained seed data
//          (src/utils/seedCourses.js) into the live database. Exists
//          because this project's hosting doesn't allow running npm/CLI
//          scripts via SSH - this is the only way to push seed-file
//          content changes (syllabus, duration, eligibility, etc.) into
//          production without a code-level database migration.
// @route   POST /api/admin/reseed-courses
// @access  Private/Admin
const reseedCourses = asyncHandler(async (req, res) => {
  const { upsertCourses } = require('../utils/seedCourses');
  const { created, updated } = await upsertCourses();
  res.json({
    success: true,
    message: `Course data re-synced: ${created} created, ${updated} updated.`,
    created,
    updated,
  });
});

module.exports = {
  getCourses,
  getCourseBySlug,
  createCourse,
  updateCourse,
  archiveCourse,
  getAllCoursesAdmin,
  reseedCourses,
};

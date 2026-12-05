const asyncHandler = require('express-async-handler');
const Course = require('../models/Course');
const Batch = require('../models/Batch');
const CourseModule = require('../models/CourseModule');
const Lesson = require('../models/Lesson');
const LessonProgress = require('../models/LessonProgress');
const Submission = require('../models/Submission');
const Announcement = require('../models/Announcement');
const Student = require('../models/Student');
const { sendEmail, emailTemplates } = require('../utils/sendEmail');
const r2 = require('../utils/r2');

const LESSON_TYPES = ['video', 'pdf', 'live_class', 'quiz', 'assignment', 'text', 'link'];

// Admin may manage any course; an instructor only the courses they are assigned to.
const assertCanManage = async (courseId, user) => {
  const course = await Course.findById(courseId);
  if (!course) {
    const err = new Error('Course not found');
    err.statusCode = 404;
    throw err;
  }
  if (user.role !== 'admin' && !(course.instructors || []).some((i) => String(i) === String(user._id))) {
    const err = new Error('You are not assigned as an instructor for this course');
    err.statusCode = 403;
    throw err;
  }
  return course;
};

const httpUrl = (v) => {
  if (v === undefined || v === null || String(v).trim() === '') return undefined;
  const s = String(v).trim();
  if (!/^https?:\/\/[^\s]+$/i.test(s)) {
    const err = new Error('Links must start with http:// or https://');
    err.statusCode = 400;
    throw err;
  }
  return s;
};

const cleanQuiz = (questions) => {
  if (!Array.isArray(questions)) return [];
  return questions.map((q, i) => {
    const type = q.type === 'true_false' ? 'true_false' : 'mcq';
    const question = String(q.question || '').trim();
    if (!question) {
      const err = new Error(`Question ${i + 1} is empty`);
      err.statusCode = 400;
      throw err;
    }
    const options = type === 'true_false' ? ['True', 'False'] : (q.options || []).map((o) => String(o).trim()).filter(Boolean);
    const idx = Number(q.correctAnswerIndex);
    if (options.length < 2 || !Number.isInteger(idx) || idx < 0 || idx >= options.length) {
      const err = new Error(`Question ${i + 1} needs at least 2 options and one marked correct answer`);
      err.statusCode = 400;
      throw err;
    }
    return { question, type, options, correctAnswerIndex: idx };
  });
};

// Only whitelisted lesson fields are ever copied from the request body.
const lessonFields = (body, partial) => {
  const out = {};
  const set = (k, v) => {
    if (v !== undefined) out[k] = v;
  };
  if (body.title !== undefined) {
    if (!String(body.title).trim()) {
      const err = new Error('Lesson title is required');
      err.statusCode = 400;
      throw err;
    }
    out.title = String(body.title).trim();
  }
  if (body.type !== undefined) {
    if (!LESSON_TYPES.includes(body.type)) {
      const err = new Error(`Lesson type must be one of: ${LESSON_TYPES.join(', ')}`);
      err.statusCode = 400;
      throw err;
    }
    out.type = body.type;
  }
  if ('videoUrl' in body) set('videoUrl', httpUrl(body.videoUrl) ?? '');
  if ('externalUrl' in body) set('externalUrl', httpUrl(body.externalUrl) ?? '');
  if ('pdfUrl' in body && !String(body.pdfUrl || '').startsWith('private:')) set('pdfUrl', httpUrl(body.pdfUrl) ?? '');
  if ('textContent' in body) set('textContent', String(body.textContent || '').slice(0, 50000));
  if ('assignmentInstructions' in body) set('assignmentInstructions', String(body.assignmentInstructions || '').slice(0, 10000));
  if ('assignmentDueDate' in body) set('assignmentDueDate', body.assignmentDueDate ? new Date(body.assignmentDueDate) : null);
  if ('releaseDate' in body) set('releaseDate', body.releaseDate ? new Date(body.releaseDate) : null);
  if ('passingPercentage' in body) {
    const n = Number(body.passingPercentage);
    set('passingPercentage', Number.isFinite(n) ? Math.min(Math.max(n, 0), 100) : 60);
  }
  if ('published' in body) set('published', !!body.published);
  if ('quizQuestions' in body) set('quizQuestions', cleanQuiz(body.quizQuestions));
  if (!partial && !out.type) {
    const err = new Error('Lesson type is required');
    err.statusCode = 400;
    throw err;
  }
  return out;
};

// @route GET /api/content/courses
const listManageableCourses = asyncHandler(async (req, res) => {
  const filter = req.user.role === 'admin' ? {} : { instructors: req.user._id };
  const courses = await Course.find(filter).select('title courseCode status instructors').sort({ title: 1 }).lean();
  res.json({ success: true, courses });
});

// @route GET /api/content/courses/:courseId/outline
const getOutline = asyncHandler(async (req, res) => {
  await assertCanManage(req.params.courseId, req.user);
  const [modules, lessons] = await Promise.all([
    CourseModule.find({ course: req.params.courseId }).sort({ order: 1, createdAt: 1 }).lean(),
    Lesson.find({ course: req.params.courseId }).sort({ order: 1, createdAt: 1 }).lean(),
  ]);
  res.json({
    success: true,
    modules: modules.map((m) => ({ ...m, lessons: lessons.filter((l) => String(l.module) === String(m._id)) })),
  });
});

const createModule = asyncHandler(async (req, res) => {
  await assertCanManage(req.params.courseId, req.user);
  const title = String(req.body.title || '').trim();
  if (!title) {
    res.status(400);
    throw new Error('Module title is required');
  }
  const last = await CourseModule.findOne({ course: req.params.courseId }).sort({ order: -1 });
  const module = await CourseModule.create({
    course: req.params.courseId,
    title,
    description: req.body.description,
    order: (last?.order ?? -1) + 1,
  });
  res.status(201).json({ success: true, module });
});

const updateModule = asyncHandler(async (req, res) => {
  const module = await CourseModule.findById(req.params.id);
  if (!module) {
    res.status(404);
    throw new Error('Module not found');
  }
  await assertCanManage(module.course, req.user);
  if (req.body.title !== undefined && String(req.body.title).trim()) module.title = String(req.body.title).trim();
  if (req.body.description !== undefined) module.description = req.body.description;
  if (req.body.published !== undefined) module.published = !!req.body.published;
  await module.save();
  res.json({ success: true, module });
});

const deleteModule = asyncHandler(async (req, res) => {
  const module = await CourseModule.findById(req.params.id);
  if (!module) {
    res.status(404);
    throw new Error('Module not found');
  }
  await assertCanManage(module.course, req.user);
  const lessons = await Lesson.find({ module: module._id }).select('_id videoKey');
  const ids = lessons.map((l) => l._id);
  await Promise.all(lessons.map((l) => r2.removeObject(l.videoKey)));
  await Promise.all([
    LessonProgress.deleteMany({ lesson: { $in: ids } }),
    Submission.deleteMany({ lesson: { $in: ids } }),
    Lesson.deleteMany({ module: module._id }),
    module.deleteOne(),
  ]);
  res.json({ success: true, message: 'Module and its lessons deleted' });
});

const createLesson = asyncHandler(async (req, res) => {
  const module = await CourseModule.findById(req.params.moduleId);
  if (!module) {
    res.status(404);
    throw new Error('Module not found');
  }
  await assertCanManage(module.course, req.user);
  const fields = lessonFields(req.body, false);
  if (!fields.title) {
    res.status(400);
    throw new Error('Lesson title is required');
  }
  const last = await Lesson.findOne({ module: module._id }).sort({ order: -1 });
  const lesson = await Lesson.create({ ...fields, course: module.course, module: module._id, order: (last?.order ?? -1) + 1 });
  res.status(201).json({ success: true, lesson });
});

const updateLesson = asyncHandler(async (req, res) => {
  const lesson = await Lesson.findById(req.params.id);
  if (!lesson) {
    res.status(404);
    throw new Error('Lesson not found');
  }
  await assertCanManage(lesson.course, req.user);
  Object.assign(lesson, lessonFields(req.body, true));
  await lesson.save();
  res.json({ success: true, lesson });
});

const deleteLesson = asyncHandler(async (req, res) => {
  const lesson = await Lesson.findById(req.params.id);
  if (!lesson) {
    res.status(404);
    throw new Error('Lesson not found');
  }
  await assertCanManage(lesson.course, req.user);
  await r2.removeObject(lesson.videoKey);
  await Promise.all([
    LessonProgress.deleteMany({ lesson: lesson._id }),
    Submission.deleteMany({ lesson: lesson._id }),
    lesson.deleteOne(),
  ]);
  res.json({ success: true });
});

// @desc  Attach an uploaded PDF to a lesson (stored privately)
// @route POST /api/content/lessons/:id/pdf   (multipart: file)
const uploadLessonPdf = asyncHandler(async (req, res) => {
  const lesson = await Lesson.findById(req.params.id);
  if (!lesson) {
    res.status(404);
    throw new Error('Lesson not found');
  }
  await assertCanManage(lesson.course, req.user);
  if (!req.file) {
    res.status(400);
    throw new Error('Choose a PDF file to upload');
  }
  lesson.pdfUrl = `private:${req.file.filename}`;
  lesson.type = 'pdf';
  await lesson.save();
  res.json({ success: true, lesson });
});

// @desc  Step 1 of a video upload: get a short-lived signed URL the browser uploads to directly
// @route POST /api/content/lessons/:id/video-upload   { contentType, size, name }
const requestVideoUpload = asyncHandler(async (req, res) => {
  const lesson = await Lesson.findById(req.params.id);
  if (!lesson) {
    res.status(404);
    throw new Error('Lesson not found');
  }
  await assertCanManage(lesson.course, req.user);
  const ext = r2.VIDEO_TYPES[req.body.contentType];
  if (!ext) {
    res.status(400);
    throw new Error('Upload an MP4, WebM or MOV video');
  }
  const size = Number(req.body.size);
  if (!Number.isFinite(size) || size <= 0 || size > r2.MAX_VIDEO_BYTES) {
    res.status(400);
    throw new Error('Video must be smaller than 2 GB');
  }
  const key = r2.newVideoKey(lesson.course, lesson._id, ext);
  const uploadUrl = await r2.signUpload(key, req.body.contentType);
  res.json({ success: true, uploadUrl, key, contentType: req.body.contentType });
});

// @desc  Step 2: confirm the upload landed in R2, then attach it to the lesson
// @route POST /api/content/lessons/:id/video-complete   { key, name }
const completeVideoUpload = asyncHandler(async (req, res) => {
  const lesson = await Lesson.findById(req.params.id);
  if (!lesson) {
    res.status(404);
    throw new Error('Lesson not found');
  }
  await assertCanManage(lesson.course, req.user);
  const key = String(req.body.key || '');
  // The key must be one issued for THIS lesson
  if (!r2.isVideoKey(key) || !key.startsWith(`videos/${lesson.course}/${lesson._id}/`)) {
    res.status(400);
    throw new Error('Invalid upload');
  }
  const info = await r2.objectInfo(key);
  if (!info) {
    res.status(400);
    throw new Error('The video did not finish uploading. Please try again.');
  }
  const previous = lesson.videoKey;
  lesson.videoKey = key;
  lesson.videoName = String(req.body.name || '').slice(0, 200);
  lesson.type = 'video';
  lesson.videoUrl = '';
  await lesson.save();
  if (previous && previous !== key) await r2.removeObject(previous);
  res.json({ success: true, lesson });
});

// @desc  Staff preview of an uploaded video
// @route GET /api/content/lessons/:id/video-url
const getVideoUrlStaff = asyncHandler(async (req, res) => {
  const lesson = await Lesson.findById(req.params.id);
  if (!lesson?.videoKey) {
    res.status(404);
    throw new Error('No uploaded video on this lesson');
  }
  await assertCanManage(lesson.course, req.user);
  res.json({ success: true, url: await r2.signDownload(lesson.videoKey) });
});

// @route GET /api/content/storage-status  (does the server have R2 settings?)
const storageStatus = asyncHandler(async (req, res) => {
  res.json({ success: true, videoUploads: r2.isConfigured() });
});

// @desc  Persist drag/arrow ordering. Body: { modules: [moduleId...], lessons: { moduleId: [lessonId...] } }
// @route PUT /api/content/courses/:courseId/reorder
const reorder = asyncHandler(async (req, res) => {
  await assertCanManage(req.params.courseId, req.user);
  const { modules = [], lessons = {} } = req.body;
  const ops = [];
  modules.forEach((id, i) => ops.push({ updateOne: { filter: { _id: id, course: req.params.courseId }, update: { order: i } } }));
  if (ops.length) await CourseModule.bulkWrite(ops);

  const lessonOps = [];
  Object.entries(lessons).forEach(([moduleId, ids]) => {
    (ids || []).forEach((id, i) =>
      lessonOps.push({ updateOne: { filter: { _id: id, course: req.params.courseId }, update: { order: i, module: moduleId } } })
    );
  });
  if (lessonOps.length) await Lesson.bulkWrite(lessonOps);
  res.json({ success: true });
});

// @desc  Course batches (for the announcement and report pickers)
// @route GET /api/content/courses/:courseId/batches
const getBatches = asyncHandler(async (req, res) => {
  await assertCanManage(req.params.courseId, req.user);
  const batches = await Batch.find({ course: req.params.courseId }).select('batchName status startDate enrolledCount').sort({ startDate: -1 }).lean();
  res.json({ success: true, batches });
});

// @desc  Post an announcement to a whole course or one batch, and email the audience
// @route POST /api/content/announcements   { courseId, batchId?, title, message }
const postAnnouncement = asyncHandler(async (req, res) => {
  const { courseId, batchId, title, message } = req.body;
  const course = await assertCanManage(courseId, req.user);
  if (!String(title || '').trim() || !String(message || '').trim()) {
    res.status(400);
    throw new Error('Title and message are required');
  }
  if (batchId) {
    const batch = await Batch.findById(batchId);
    if (!batch || String(batch.course) !== String(course._id)) {
      res.status(400);
      throw new Error('That batch does not belong to this course');
    }
  }

  const announcement = await Announcement.create({
    course: courseId,
    batch: batchId || undefined,
    title: String(title).trim().slice(0, 150),
    message: String(message).trim().slice(0, 4000),
    postedBy: req.user._id,
  });

  const audience = (e) =>
    String(e.course) === String(courseId) && e.status === 'active' && (!batchId || String(e.batch) === String(batchId));
  const students = (
    await Student.find({ admissionStatus: { $in: ['approved', 'batch_allocated'] }, 'enrollments.course': courseId }).populate('user', 'name email isActive')
  ).filter((s) => s.user && s.user.isActive && s.enrollments.some(audience));

  const results = await Promise.allSettled(
    students.map((s) => sendEmail({ to: s.user.email, ...emailTemplates.announcementPosted(s.user.name, course.title, announcement) }))
  );
  announcement.emailSent = results.some((r) => r.status === 'fulfilled');
  await announcement.save();

  res.status(201).json({ success: true, announcement, notifiedStudents: students.length });
});

// @route GET /api/content/courses/:courseId/announcements
const listAnnouncements = asyncHandler(async (req, res) => {
  await assertCanManage(req.params.courseId, req.user);
  const items = await Announcement.find({ course: req.params.courseId })
    .populate('batch', 'batchName')
    .populate('postedBy', 'name')
    .sort({ createdAt: -1 })
    .limit(30)
    .lean();
  res.json({ success: true, announcements: items });
});

module.exports = {
  assertCanManage,
  listManageableCourses,
  getOutline,
  createModule,
  updateModule,
  deleteModule,
  createLesson,
  updateLesson,
  deleteLesson,
  uploadLessonPdf,
  requestVideoUpload,
  completeVideoUpload,
  getVideoUrlStaff,
  storageStatus,
  reorder,
  getBatches,
  postAnnouncement,
  listAnnouncements,
};

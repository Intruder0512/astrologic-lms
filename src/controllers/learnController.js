const crypto = require('crypto');
const asyncHandler = require('express-async-handler');
const Student = require('../models/Student');
const Lesson = require('../models/Lesson');
const CourseModule = require('../models/CourseModule');
const LessonProgress = require('../models/LessonProgress');
const Submission = require('../models/Submission');
const Certificate = require('../models/Certificate');
const Course = require('../models/Course');
const User = require('../models/User');
const { courseProgress } = require('../utils/courseProgress');
const { sendPrivateFile } = require('../utils/privateFiles');
const r2 = require('../utils/r2');

const fail = (res, code, msg) => {
  res.status(code);
  throw new Error(msg);
};

// Student must be actively enrolled and admitted.
const requireEnrollment = async (userId, courseId) => {
  const student = await Student.findOne({ user: userId });
  const enrollment = student?.enrollments.find((e) => String(e.course) === String(courseId) && e.status === 'active');
  if (!student || !enrollment || !['approved', 'batch_allocated'].includes(student.admissionStatus)) {
    const err = new Error('You are not actively enrolled in this course');
    err.statusCode = 403;
    throw err;
  }
  return student;
};

// Lesson the student is allowed to open right now (published + released).
const openableLesson = async (lessonId, userId) => {
  const lesson = await Lesson.findById(lessonId);
  if (!lesson) {
    const err = new Error('Lesson not found');
    err.statusCode = 404;
    throw err;
  }
  const student = await requireEnrollment(userId, lesson.course);
  const module = await CourseModule.findById(lesson.module).select('published');
  if (lesson.published === false || module?.published === false || (lesson.releaseDate && lesson.releaseDate > new Date())) {
    const err = new Error('This lesson is not available yet');
    err.statusCode = 403;
    throw err;
  }
  return { lesson, student };
};

// @desc   "My courses": every active enrollment with live progress (the student home)
// @route  GET /api/students/me/courses
const getMyCourses = asyncHandler(async (req, res) => {
  const student = await Student.findOne({ user: req.user._id })
    .populate('enrollments.course', 'title slug')
    .populate('enrollments.batch', 'batchName startDate');
  const admitted = !!student && ['approved', 'batch_allocated'].includes(student.admissionStatus);
  const active = admitted ? student.enrollments.filter((e) => e.status === 'active' && e.course) : [];
  const courses = await Promise.all(
    active.map(async (e) => {
      const p = await courseProgress(student._id, e.course._id);
      const cert = await Certificate.findOne({ student: student._id, course: e.course._id }).select('certificateId');
      return {
        courseId: e.course._id,
        title: e.course.title,
        batch: e.batch?.batchName || null,
        done: p.done,
        total: p.total,
        percent: p.percent,
        complete: p.complete,
        certificateId: cert?.certificateId || null,
      };
    })
  );
  res.json({ success: true, admissionStatus: student?.admissionStatus || null, courses });
});

// @route POST /api/students/me/lessons/:id/quiz   { answers: [index|null, ...] }
const submitQuiz = asyncHandler(async (req, res) => {
  const { lesson, student } = await openableLesson(req.params.id, req.user._id);
  if (lesson.type !== 'quiz' || !lesson.quizQuestions.length) fail(res, 400, 'This lesson is not a quiz');

  const answers = Array.isArray(req.body.answers) ? req.body.answers : [];
  const results = lesson.quizQuestions.map((q, i) => Number(answers[i]) === q.correctAnswerIndex);
  const correct = results.filter(Boolean).length;
  const score = Math.round((correct / lesson.quizQuestions.length) * 100);
  const passed = score >= (lesson.passingPercentage ?? 60);

  const existing = await LessonProgress.findOne({ student: student._id, lesson: lesson._id });
  const best = Math.max(existing?.quizScorePercentage ?? 0, score);
  const alreadyPassed = existing?.completed === true;
  await LessonProgress.findOneAndUpdate(
    { student: student._id, lesson: lesson._id },
    {
      $set: {
        quizScorePercentage: best,
        completed: alreadyPassed || passed,
        ...(passed && !alreadyPassed ? { completedAt: new Date() } : {}),
      },
      $inc: { quizAttempts: 1 },
      $setOnInsert: { course: lesson.course },
    },
    { upsert: true }
  );

  res.json({
    success: true,
    scorePercentage: score,
    correct,
    total: lesson.quizQuestions.length,
    passed,
    passingPercentage: lesson.passingPercentage ?? 60,
    results, // per-question right/wrong only; answer keys are never sent
    bestScore: best,
  });
});

// @route POST /api/students/me/lessons/:id/assignment   multipart: text, file
const submitAssignment = asyncHandler(async (req, res) => {
  const { lesson, student } = await openableLesson(req.params.id, req.user._id);
  if (lesson.type !== 'assignment') fail(res, 400, 'This lesson is not an assignment');

  const text = String(req.body.text || '').trim().slice(0, 10000);
  if (!text && !req.file) fail(res, 400, 'Write an answer or attach a file before submitting');

  const existing = await Submission.findOne({ student: student._id, lesson: lesson._id });
  if (existing?.status === 'graded') fail(res, 400, 'This assignment has already been graded');

  const data = {
    text,
    submittedAt: new Date(),
    late: !!(lesson.assignmentDueDate && lesson.assignmentDueDate < new Date()),
  };
  if (req.file) {
    data.fileUrl = req.file.filename;
    data.originalName = req.file.originalname;
  }
  const submission = await Submission.findOneAndUpdate(
    { student: student._id, lesson: lesson._id },
    { $set: data, $setOnInsert: { course: lesson.course, status: 'submitted' } },
    { upsert: true, new: true }
  );
  await LessonProgress.findOneAndUpdate(
    { student: student._id, lesson: lesson._id },
    { $set: { completed: true, completedAt: new Date() }, $setOnInsert: { course: lesson.course } },
    { upsert: true }
  );
  res.json({ success: true, submission: { status: submission.status, late: submission.late, submittedAt: submission.submittedAt } });
});

// @route GET /api/students/me/lessons/:id/file     (uploaded PDF material)
const getLessonFile = asyncHandler(async (req, res) => {
  const { lesson } = await openableLesson(req.params.id, req.user._id);
  if (!String(lesson.pdfUrl || '').startsWith('private:')) fail(res, 404, 'No uploaded file on this lesson');
  sendPrivateFile(res, 'materials', lesson.pdfUrl.slice(8), `${lesson.title}.pdf`);
});

// @route GET /api/students/me/lessons/:id/video-url   (signed, expires in 4 hours)
const getVideoUrl = asyncHandler(async (req, res) => {
  const { lesson } = await openableLesson(req.params.id, req.user._id);
  if (!lesson.videoKey) fail(res, 404, 'No uploaded video on this lesson');
  res.json({ success: true, url: await r2.signDownload(lesson.videoKey), expiresInSeconds: 4 * 3600 });
});

// @route GET /api/students/me/lessons/:id/my-submission-file
const getMySubmissionFile = asyncHandler(async (req, res) => {
  const student = await Student.findOne({ user: req.user._id });
  const sub = student && (await Submission.findOne({ student: student._id, lesson: req.params.id }));
  if (!sub?.fileUrl) fail(res, 404, 'No file on this submission');
  sendPrivateFile(res, 'assignments', sub.fileUrl, sub.originalName);
});

// @route GET /api/students/me/courses/:courseId/certificate
// Issues the certificate the first time every lesson is complete.
const getCertificate = asyncHandler(async (req, res) => {
  const student = await requireEnrollment(req.user._id, req.params.courseId);
  const progress = await courseProgress(student._id, req.params.courseId);
  if (!progress.complete) {
    fail(res, 400, `Finish every lesson to earn your certificate (${progress.done} of ${progress.total} done)`);
  }
  const course = await Course.findById(req.params.courseId).select('title');
  const user = await User.findById(req.user._id).select('name');

  let cert = await Certificate.findOne({ student: student._id, course: course._id });
  if (!cert) {
    cert = await Certificate.create({
      certificateId: `ICAS-LKO-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      student: student._id,
      course: course._id,
      studentName: user.name,
      courseTitle: course.title,
    });
  }
  res.json({
    success: true,
    certificate: { certificateId: cert.certificateId, studentName: cert.studentName, courseTitle: cert.courseTitle, issuedAt: cert.issuedAt },
  });
});

// @desc   Public certificate check (no login)
// @route  GET /api/certificates/:certificateId
const verifyCertificate = asyncHandler(async (req, res) => {
  const id = String(req.params.certificateId || '').toUpperCase().slice(0, 40);
  const cert = await Certificate.findOne({ certificateId: id }).lean();
  if (!cert) fail(res, 404, 'No certificate found with that ID');
  res.json({
    success: true,
    certificate: { certificateId: cert.certificateId, studentName: cert.studentName, courseTitle: cert.courseTitle, issuedAt: cert.issuedAt },
  });
});

module.exports = {
  requireEnrollment,
  getMyCourses,
  submitQuiz,
  submitAssignment,
  getLessonFile,
  getVideoUrl,
  getMySubmissionFile,
  getCertificate,
  verifyCertificate,
};

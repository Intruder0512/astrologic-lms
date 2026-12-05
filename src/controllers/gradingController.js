const asyncHandler = require('express-async-handler');
const Student = require('../models/Student');
const Lesson = require('../models/Lesson');
const LessonProgress = require('../models/LessonProgress');
const LiveClass = require('../models/LiveClass');
const Submission = require('../models/Submission');
const Certificate = require('../models/Certificate');
const { assertCanManage } = require('./contentController');
const { getRequiredLessons } = require('../utils/courseProgress');
const { sendPrivateFile } = require('../utils/privateFiles');

// @route GET /api/content/courses/:courseId/submissions?status=&lessonId=
const listSubmissions = asyncHandler(async (req, res) => {
  await assertCanManage(req.params.courseId, req.user);
  const filter = { course: req.params.courseId };
  if (['submitted', 'graded'].includes(req.query.status)) filter.status = req.query.status;
  if (req.query.lessonId) filter.lesson = req.query.lessonId;

  const subs = await Submission.find(filter)
    .populate({ path: 'student', populate: { path: 'user', select: 'name email' } })
    .populate('lesson', 'title assignmentDueDate')
    .sort({ submittedAt: -1 })
    .limit(200)
    .lean();

  res.json({
    success: true,
    submissions: subs.map((x) => ({
      id: x._id,
      studentName: x.student?.user?.name || 'Unknown',
      studentEmail: x.student?.user?.email,
      lessonTitle: x.lesson?.title,
      text: x.text,
      hasFile: !!x.fileUrl,
      originalName: x.originalName,
      submittedAt: x.submittedAt,
      late: x.late,
      status: x.status,
      grade: x.grade,
      feedback: x.feedback,
    })),
  });
});

// @route PUT /api/content/submissions/:id/grade   { grade, feedback }
const gradeSubmission = asyncHandler(async (req, res) => {
  const sub = await Submission.findById(req.params.id);
  if (!sub) {
    res.status(404);
    throw new Error('Submission not found');
  }
  await assertCanManage(sub.course, req.user);
  const grade = Number(req.body.grade);
  if (!Number.isFinite(grade) || grade < 0 || grade > 100) {
    res.status(400);
    throw new Error('Grade must be a number from 0 to 100');
  }
  sub.grade = grade;
  sub.feedback = String(req.body.feedback || '').slice(0, 4000);
  sub.status = 'graded';
  sub.gradedBy = req.user._id;
  sub.gradedAt = new Date();
  await sub.save();
  res.json({ success: true });
});

// @route GET /api/content/submissions/:id/file
const getSubmissionFile = asyncHandler(async (req, res) => {
  const sub = await Submission.findById(req.params.id);
  if (!sub?.fileUrl) {
    res.status(404);
    throw new Error('No file on this submission');
  }
  await assertCanManage(sub.course, req.user);
  sendPrivateFile(res, 'assignments', sub.fileUrl, sub.originalName);
});

// @route GET /api/content/lessons/:id/file   (staff preview of an uploaded PDF)
const getLessonFileStaff = asyncHandler(async (req, res) => {
  const lesson = await Lesson.findById(req.params.id);
  if (!lesson || !String(lesson.pdfUrl || '').startsWith('private:')) {
    res.status(404);
    throw new Error('No uploaded file on this lesson');
  }
  await assertCanManage(lesson.course, req.user);
  sendPrivateFile(res, 'materials', lesson.pdfUrl.slice(8), `${lesson.title}.pdf`);
});

// @desc  One row per active student: progress, quiz average, assignments, attendance, certificate
// @route GET /api/content/courses/:courseId/report?batch=
const courseReport = asyncHandler(async (req, res) => {
  const course = await assertCanManage(req.params.courseId, req.user);
  const courseId = course._id;

  const inScope = (e) =>
    String(e.course) === String(courseId) && e.status === 'active' && (!req.query.batch || String(e.batch?._id || e.batch) === String(req.query.batch));
  const students = (
    await Student.find({ admissionStatus: { $in: ['approved', 'batch_allocated'] }, 'enrollments.course': courseId })
      .populate('user', 'name email phone')
      .populate('enrollments.batch', 'batchName')
      .lean()
  ).filter((s) => s.enrollments.some(inScope));

  const required = await getRequiredLessons(courseId);
  const requiredIds = new Set(required.map((l) => String(l._id)));
  const quizLessons = new Set((await Lesson.find({ course: courseId, type: 'quiz' }).select('_id').lean()).map((l) => String(l._id)));
  const studentIds = students.map((s) => s._id);

  const [progress, subs, certs, classes] = await Promise.all([
    LessonProgress.find({ course: courseId, student: { $in: studentIds } }).lean(),
    Submission.find({ course: courseId, student: { $in: studentIds } }).lean(),
    Certificate.find({ course: courseId, student: { $in: studentIds } }).select('student certificateId').lean(),
    LiveClass.find({ course: courseId, status: { $ne: 'cancelled' }, scheduledEnd: { $lt: new Date() } }).select('batch attendance').lean(),
  ]);

  const rows = students
    .filter((s) => s.user)
    .map((s) => {
      const en = s.enrollments.find((e) => String(e.course) === String(courseId));
      const mine = progress.filter((p) => String(p.student) === String(s._id));
      const done = mine.filter((p) => p.completed && requiredIds.has(String(p.lesson))).length;
      const quizScores = mine.filter((p) => quizLessons.has(String(p.lesson)) && p.quizScorePercentage != null).map((p) => p.quizScorePercentage);
      const mySubs = subs.filter((x) => String(x.student) === String(s._id));
      const grades = mySubs.filter((x) => x.status === 'graded').map((x) => x.grade);
      const held = classes.filter((c) => en?.batch && String(c.batch) === String(en.batch._id));
      const present = held.filter((c) => c.attendance.some((a) => String(a.student) === String(s._id) && a.present)).length;
      return {
        studentId: s._id,
        name: s.user.name,
        email: s.user.email,
        phone: s.user.phone,
        batch: en?.batch?.batchName || null,
        lessonsDone: done,
        lessonsTotal: requiredIds.size,
        progressPercent: requiredIds.size ? Math.round((done / requiredIds.size) * 100) : 0,
        quizAverage: quizScores.length ? Math.round(quizScores.reduce((a, b) => a + b, 0) / quizScores.length) : null,
        assignmentsSubmitted: mySubs.length,
        assignmentsGraded: grades.length,
        assignmentAverage: grades.length ? Math.round(grades.reduce((a, b) => a + b, 0) / grades.length) : null,
        classesHeld: held.length,
        classesPresent: present,
        attendancePercent: held.length ? Math.round((present / held.length) * 100) : null,
        certificateId: certs.find((c) => String(c.student) === String(s._id))?.certificateId || null,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  res.json({ success: true, course: { id: course._id, title: course.title }, total: rows.length, rows });
});

module.exports = { listSubmissions, gradeSubmission, getSubmissionFile, getLessonFileStaff, courseReport };

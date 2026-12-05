const asyncHandler = require('express-async-handler');
const Student = require('../models/Student');
const CourseModule = require('../models/CourseModule');
const Lesson = require('../models/Lesson');
const LiveClass = require('../models/LiveClass');
const LessonProgress = require('../models/LessonProgress');
const Announcement = require('../models/Announcement');
const Submission = require('../models/Submission');
const Certificate = require('../models/Certificate');
const { courseProgress } = require('../utils/courseProgress');

// Helper: confirm the student is actively enrolled (approved or batch-allocated) in a course

const getEnrolledStudentOrFail = async (userId, courseId) => {
  const student = await Student.findOne({ user: userId });
  if (!student) {
    const err = new Error('Student profile not found');
    err.statusCode = 404;
    throw err;
  }
  const enrollment = student.enrollments.find(
    (e) => String(e.course) === String(courseId) && e.status === 'active'
  );
  if (!enrollment || !['approved', 'batch_allocated'].includes(student.admissionStatus)) {
    const err = new Error('You are not actively enrolled in this course');
    err.statusCode = 403;
    throw err;
  }
  return { student, enrollment };
};

// @desc    Get modules + lessons for a course the student is enrolled in
// @route   GET /api/students/me/courses/:courseId/content
// @access  Private/Student
const getCourseContent = asyncHandler(async (req, res) => {
  const { student } = await getEnrolledStudentOrFail(req.user._id, req.params.courseId);
  const courseId = req.params.courseId;

  const modules = await CourseModule.find({ course: courseId, published: { $ne: false } }).sort({ order: 1, createdAt: 1 });
  const lessons = await Lesson.find({ course: courseId, published: { $ne: false } })
    .sort({ order: 1, createdAt: 1 })
    .populate('liveClass', 'title scheduledStart scheduledEnd teamsJoinUrl status');

  const [progress, submissions, certificate, overall] = await Promise.all([
    LessonProgress.find({ student: student._id, course: courseId }),
    Submission.find({ student: student._id, course: courseId }),
    Certificate.findOne({ student: student._id, course: courseId }).select('certificateId'),
    courseProgress(student._id, courseId),
  ]);
  const progressMap = new Map(progress.map((p) => [String(p.lesson), p]));
  const subMap = new Map(submissions.map((x) => [String(x.lesson), x]));

  const now = new Date();
  const modulesWithLessons = modules.map((m) => ({
    ...m.toObject(),
    lessons: lessons
      .filter((l) => String(l.module) === String(m._id))
      .map((l) => {
        const lessonObj = l.toObject();
        const locked = !!(l.releaseDate && new Date(l.releaseDate) > now);
        if (locked) {
          // Drip content: show that it exists and when it opens, but nothing else
          return { _id: lessonObj._id, title: lessonObj.title, type: lessonObj.type, order: lessonObj.order, locked: true, releaseDate: lessonObj.releaseDate, completed: false };
        }
        // Quiz answer keys never leave the server
        if (lessonObj.quizQuestions) {
          lessonObj.quizQuestions = lessonObj.quizQuestions.map(({ correctAnswerIndex, ...q }) => q);
        }
        // Uploaded videos are streamed through short-lived signed links, never by raw key
        if (lessonObj.videoKey) {
          lessonObj.videoKey = undefined;
          lessonObj.hasUploadedVideo = true;
        }
        // Uploaded PDFs are fetched through the authenticated file endpoint
        if (String(lessonObj.pdfUrl || '').startsWith('private:')) {
          lessonObj.pdfUrl = undefined;
          lessonObj.hasUploadedFile = true;
        }
        const p = progressMap.get(String(l._id));
        lessonObj.completed = p?.completed || false;
        lessonObj.quizScorePercentage = p?.quizScorePercentage;
        lessonObj.quizAttempts = p?.quizAttempts || 0;
        const sub = subMap.get(String(l._id));
        if (sub) {
          lessonObj.submission = {
            status: sub.status,
            text: sub.text,
            hasFile: !!sub.fileUrl,
            originalName: sub.originalName,
            submittedAt: sub.submittedAt,
            late: sub.late,
            grade: sub.grade,
            feedback: sub.feedback,
          };
        }
        return lessonObj;
      }),
  }));

  res.json({
    success: true,
    modules: modulesWithLessons,
    progress: { total: overall.total, done: overall.done, percent: overall.percent, complete: overall.complete },
    certificateId: certificate?.certificateId || null,
  });
});

// @desc    Mark a reading/watching lesson complete. Quizzes and assignments complete
//          through their own endpoints, so a student cannot award themselves a score.
// @route   POST /api/students/me/lessons/:id/complete
// @access  Private/Student
const completeLesson = asyncHandler(async (req, res) => {
  const lesson = await Lesson.findById(req.params.id);
  if (!lesson) {
    res.status(404);
    throw new Error('Lesson not found');
  }
  if (['quiz', 'assignment'].includes(lesson.type)) {
    res.status(400);
    throw new Error(lesson.type === 'quiz' ? 'Pass the quiz to complete this lesson' : 'Submit the assignment to complete this lesson');
  }
  if (lesson.published === false || (lesson.releaseDate && lesson.releaseDate > new Date())) {
    res.status(403);
    throw new Error('This lesson is not available yet');
  }

  const { student } = await getEnrolledStudentOrFail(req.user._id, lesson.course);

  const progress = await LessonProgress.findOneAndUpdate(
    { student: student._id, lesson: lesson._id },
    { $set: { completed: true, completedAt: new Date() }, $setOnInsert: { course: lesson.course } },
    { upsert: true, new: true }
  );

  res.json({ success: true, progress });
});

// @desc    Get upcoming/past live classes across all enrolled, batch-allocated courses (calendar data)
// @route   GET /api/students/me/calendar?from=&to=
// @access  Private/Student
const getMyCalendar = asyncHandler(async (req, res) => {
  const student = await Student.findOne({ user: req.user._id });
  if (!student) {
    res.status(404);
    throw new Error('Student profile not found');
  }

  const batchIds = student.enrollments
    .filter((e) => e.status === 'active' && e.batch)
    .map((e) => e.batch);

  if (!batchIds.length) {
    return res.json({ success: true, count: 0, liveClasses: [] });
  }

  const { from, to } = req.query;
  const where = { batch: { $in: batchIds }, status: { $ne: 'cancelled' } };
  if (from || to) {
    where.scheduledStart = {};
    if (from) where.scheduledStart.$gte = new Date(from);
    if (to) where.scheduledStart.$lte = new Date(to);
  }

  const liveClasses = await LiveClass.find(where)
    .populate('course', 'title')
    .populate('batch', 'batchName')
    .populate('instructor', 'name')
    .select('-attendance -teamsMeetingId -teamsOrganizerUpn') // don't leak internal Teams IDs or other students' attendance
    .sort({ scheduledStart: 1 });

  res.json({ success: true, count: liveClasses.length, liveClasses });
});

// @desc    Get announcements for the student's enrolled courses
// @route   GET /api/students/me/announcements
// @access  Private/Student
const getMyAnnouncements = asyncHandler(async (req, res) => {
  const student = await Student.findOne({ user: req.user._id });
  if (!student) {
    res.status(404);
    throw new Error('Student profile not found');
  }

  const courseIds = student.enrollments.filter((e) => e.status === 'active').map((e) => e.course);
  const batchIds = student.enrollments.filter((e) => e.status === 'active' && e.batch).map((e) => e.batch);

  const announcements = await Announcement.find({
    course: { $in: courseIds },
    $or: [{ batch: { $in: batchIds } }, { batch: { $exists: false } }],
  })
    .populate('course', 'title')
    .populate('postedBy', 'name')
    .sort({ createdAt: -1 })
    .limit(50);

  res.json({ success: true, count: announcements.length, announcements });
});

module.exports = { getCourseContent, completeLesson, getMyCalendar, getMyAnnouncements };

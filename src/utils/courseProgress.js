const CourseModule = require('../models/CourseModule');
const Lesson = require('../models/Lesson');
const LessonProgress = require('../models/LessonProgress');

// Lessons that count toward completion: published, in a published module.
// Live-class lessons are excluded (attendance is tracked separately).
const getRequiredLessons = async (courseId) => {
  const modules = await CourseModule.find({ course: courseId, published: { $ne: false } }).select('_id').lean();
  const ids = modules.map((m) => m._id);
  return Lesson.find({
    course: courseId,
    module: { $in: ids },
    published: { $ne: false },
    type: { $ne: 'live_class' },
  })
    .select('_id')
    .lean();
};

// Returns { total, done, percent, complete } for one student in one course.
const courseProgress = async (studentId, courseId, requiredLessons) => {
  const required = requiredLessons || (await getRequiredLessons(courseId));
  const ids = required.map((l) => l._id);
  const done = ids.length
    ? await LessonProgress.countDocuments({ student: studentId, course: courseId, lesson: { $in: ids }, completed: true })
    : 0;
  const total = ids.length;
  return { total, done, percent: total ? Math.round((done / total) * 100) : 0, complete: total > 0 && done >= total };
};

module.exports = { getRequiredLessons, courseProgress };

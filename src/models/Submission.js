const mongoose = require('mongoose');

// A student's answer to an assignment-type lesson.
const submissionSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    lesson: { type: mongoose.Schema.Types.ObjectId, ref: 'Lesson', required: true },
    course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
    text: { type: String, maxlength: 10000 },
    fileUrl: String,
    originalName: String,
    submittedAt: { type: Date, default: Date.now },
    late: { type: Boolean, default: false },
    // Grading (instructor / admin)
    status: { type: String, enum: ['submitted', 'graded'], default: 'submitted' },
    grade: { type: Number, min: 0, max: 100 },
    feedback: { type: String, maxlength: 4000 },
    gradedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    gradedAt: Date,
  },
  { timestamps: true }
);

submissionSchema.index({ student: 1, lesson: 1 }, { unique: true });
submissionSchema.index({ course: 1, status: 1 });

module.exports = mongoose.model('Submission', submissionSchema);

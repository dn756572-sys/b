const { dbUtils, sql } = require('../config/database/sqlserver.config');

const departmentSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Department name is required'],
    unique: true,
    trim: true
  },
  code: {
    type: String,
    required: [true, 'Department code is required'],
    unique: true,
    uppercase: true,
    trim: true
  },
  description: {
    type: String,
    trim: true
  },
  dean: {
    name: String,
    email: String,
    office: String
  },
  contact: {
    phone: String,
    email: String,
    officeLocation: String
  },
  isActive: {
    type: Boolean,
    default: true
  },
  metadata: {
    facultyCount: {
      type: Number,
      default: 0
    },
    courseCount: {
      type: Number,
      default: 0
    },
    studentCount: {
      type: Number,
      default: 0
    }
  }
}, {
  timestamps: true
});

// Indexes
departmentSchema.index({ code: 1 });
departmentSchema.index({ isActive: 1 });

// Virtual for courses
departmentSchema.virtual('courses', {
  ref: 'Course',
  localField: '_id',
  foreignField: 'department'
});

// Virtual for faculty
departmentSchema.virtual('faculty', {
  ref: 'User',
  localField: '_id',
  foreignField: 'department'
});

// Update counts
departmentSchema.statics.updateCounts = async function(departmentId) {
  const [courseCount, facultyCount, studentCount] = await Promise.all([
    mongoose.model('Course').countDocuments({ 
      department: departmentId,
      isActive: true 
    }),
    mongoose.model('User').countDocuments({ 
      department: departmentId,
      role: 'faculty',
      isActive: true 
    }),
    mongoose.model('User').countDocuments({ 
      department: departmentId,
      role: 'student',
      isActive: true 
    })
  ]);

  await this.findByIdAndUpdate(departmentId, {
    'metadata.courseCount': courseCount,
    'metadata.facultyCount': facultyCount,
    'metadata.studentCount': studentCount
  });
};

module.exports = mongoose.model('Department', departmentSchema);
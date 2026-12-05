import Student from "../models/studentSchema.js";
import Course from "../models/courseSchema.js";

// ==========================================
// STARTUP CHECK: model file update hui ya nahi
// ==========================================
["photo", "motherName", "dateOfBirth", "gender", "bloodGroup", "address", "admissionDate"].forEach((field) => {
  if (!Student.schema.path(field)) {
    console.error(
      `❌ Student schema has NO "${field}" field -> it will NOT be saved. Update models/studentSchema.js`
    );
  }
});

console.log("✅ studentController v3 loaded (aadhaar, photo, new fields, duplicate check)");

// ==========================================
// HELPERS
// ==========================================

// Student ke saare fields jo frontend se aa sakte hain
const STUDENT_FIELDS = [
  "photo",
  "registrationNo",
  "name",
  "email",
  "phone",
  "parentName",
  "parentContact",
  "aadhaarNo",
  "motherName",
  "fatherOccupation",
  "dateOfBirth",
  "gender",
  "maritalStatus",
  "bloodGroup",
  "education",
  "address",
  "admissionDate",
  "courseId",
  "enrollmentDate",
  "status",
];

// khali date ("") se CastError aata hai, isliye usko undefined bana do
const DATE_FIELDS = ["dateOfBirth", "admissionDate", "enrollmentDate"];

// phone / parent contact / aadhaar me space ya "-" ho to hata do,
// taaki "98765 43210" aur "9876543210" alag number na ginein
const normalizeValue = (field, value) => {
  if (typeof value !== "string") return value;
  if (["phone", "parentContact", "aadhaarNo"].includes(field)) return value.replace(/[\s-]/g, "");
  if (field === "registrationNo") return value.trim();
  return value;
};

const pickStudentData = (body) => {
  const data = {};
  STUDENT_FIELDS.forEach((field) => {
    if (body[field] !== undefined) {
      data[field] = DATE_FIELDS.includes(field) && body[field] === "" ? undefined : normalizeValue(field, body[field]);
    }
  });
  return data;
};

const DUPLICATE_LABELS = {
  registrationNo: "Registration number",
  email: "Email",
  phone: "Contact number",
  parentContact: "Parent contact number",
  aadhaarNo: "Aadhaar number",
};

// DB ke unique index par depend nahi: create/update se pehle khud check
// (registrationNo, email, phone, parentContact, aadhaarNo)
const findDuplicate = async (data, excludeId) => {
  const checks = [
    ["registrationNo", data.registrationNo?.trim()],
    ["email", data.email?.trim().toLowerCase()],
    ["phone", data.phone?.trim()],
    ["parentContact", data.parentContact?.trim()],
    ["aadhaarNo", data.aadhaarNo?.trim()],
  ];

  for (const [field, value] of checks) {
    if (!value) continue;
    const query = { [field]: value };
    if (excludeId) query._id = { $ne: excludeId };
    if (await Student.exists(query)) return field;
  }
  return null;
};

// ek jagah se saare errors handle
const handleError = (error, res, fallbackMessage) => {
  // duplicate key (unique field)
  if (error.code === 11000) {
    const field = Object.keys(error.keyPattern || error.keyValue || {})[0];
    return res.status(409).json({
      message: `${DUPLICATE_LABELS[field] || field || "Value"} already exists`,
    });
  }

  if (error.name === "ValidationError") {
    const message = Object.values(error.errors || {})
      .map((e) => e.message)
      .join(", ");
    return res.status(400).json({ message: message || error.message });
  }

  if (error.name === "CastError") {
    return res.status(400).json({ message: error.message });
  }

  return res.status(500).json({
    message: fallbackMessage,
    error: error.message,
  });
};

// ==========================================
// CREATE STUDENT
// ==========================================
export const createStudent = async (req, res) => {
  try {
    const data = pickStudentData(req.body);
    console.log("[students] create - photo received:", data.photo ? `${Math.round(data.photo.length / 1024)} KB` : "NONE");

    // Check course exists
    const course = await Course.findById(data.courseId);

    if (!course) {
      return res.status(404).json({
        message: "Selected course not found",
      });
    }

    // duplicate check
    const duplicateField = await findDuplicate(data);
    if (duplicateField) {
      return res.status(409).json({
        message: `${DUPLICATE_LABELS[duplicateField]} already exists`,
      });
    }

    const student = await Student.create({
      ...data,
      status: data.status || "Active",
    });

    res.status(201).json({
      message: "Student created successfully",
      student: {
        ...student.toObject(),
        aadhaarNo: undefined,
      },
    });
  } catch (error) {
    handleError(error, res, "Error creating student");
  }
};

// ==========================================
// GET ALL STUDENTS WITH STATUS FILTER + SEARCH
// ==========================================
export const getAllStudents = async (req, res) => {
  try {
    const { status, search } = req.query;

    const filter = {};

    // STATUS FILTER
    const allowedStatuses = ["Active", "Pending", "Inactive"];

    if (status && allowedStatuses.includes(status)) {
      filter.status = status;
    }

    // SEARCH FILTER
    if (search && search.trim()) {
      const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const searchRegex = new RegExp(escapedSearch, "i");

      filter.$or = [
        { name: searchRegex },
        { phone: searchRegex },
        { registrationNo: searchRegex },
      ];
    }

    // photo bhi aayegi (default me sab fields select hote hain, aadhaar chhodke)
    const students = await Student.find(filter)
      .populate("courseId", "name category fee duration")
      .sort({ createdAt: -1 });

    res.status(200).json({
      message: "Students fetched successfully",
      count: students.length,
      students,
    });
  } catch (error) {
    res.status(500).json({
      message: "Error fetching students",
      error: error.message,
    });
  }
};

// ==========================================
// GET SINGLE STUDENT
// ==========================================
export const getStudentById = async (req, res) => {
  try {
    // aadhaarNo schema me select:false hai, edit form ke liye yahan +aadhaarNo zaroori hai
    const student = await Student.findById(req.params.id)
      .select("+aadhaarNo")
      .populate("courseId", "name category fee duration");

    if (!student) {
      return res.status(404).json({
        message: "Student not found",
      });
    }

    console.log("[students] get one - aadhaar returned:", Boolean(student.aadhaarNo), "| photo returned:", Boolean(student.photo));

    res.status(200).json({
      message: "Student fetched successfully",
      student,
    });
  } catch (error) {
    if (error.name === "CastError") {
      return res.status(400).json({
        message: "Invalid student ID",
      });
    }

    res.status(500).json({
      message: "Error fetching student",
      error: error.message,
    });
  }
};

// ==========================================
// UPDATE STUDENT
// ==========================================
export const updateStudent = async (req, res) => {
  try {
    const student = await Student.findById(req.params.id).select("+aadhaarNo");

    if (!student) {
      return res.status(404).json({
        message: "Student not found",
      });
    }

    // Validate selected course
    if (req.body.courseId) {
      const course = await Course.findById(req.body.courseId);

      if (!course) {
        return res.status(404).json({
          message: "Selected course not found",
        });
      }
    }

    const data = pickStudentData(req.body);
    console.log("[students] update - photo received:", data.photo ? `${Math.round(data.photo.length / 1024)} KB` : "NONE");

    // duplicate check (is student ko chhodke)
    const duplicateField = await findDuplicate(data, student._id);
    if (duplicateField) {
      return res.status(409).json({
        message: `${DUPLICATE_LABELS[duplicateField]} already exists`,
      });
    }

    // Update allowed fields
    Object.keys(data).forEach((field) => {
      student[field] = data[field];
    });

    await student.save();

    const updatedStudent = await Student.findById(student._id)
      .select("+aadhaarNo")
      .populate("courseId", "name category fee duration");

    res.status(200).json({
      message: "Student updated successfully",
      student: updatedStudent,
    });
  } catch (error) {
    handleError(error, res, "Error updating student");
  }
};

// ==========================================
// DELETE STUDENT
// ==========================================
export const deleteStudent = async (req, res) => {
  try {
    const student = await Student.findByIdAndDelete(req.params.id);

    if (!student) {
      return res.status(404).json({
        message: "Student not found",
      });
    }

    res.status(200).json({
      message: "Student deleted successfully",
    });
  } catch (error) {
    if (error.name === "CastError") {
      return res.status(400).json({
        message: "Invalid student ID",
      });
    }

    res.status(500).json({
      message: "Error deleting student",
      error: error.message,
    });
  }
};
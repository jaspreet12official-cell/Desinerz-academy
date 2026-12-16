
import Student from "../models/studentSchema.js";

const requireStudent = async (req, res, next) => {
  try {
    if (!req.session?.studentId) {
      return res.status(401).json({
        success: false,
        message: "Please login first.",
      });
    }

    const student = await Student.findById(
      req.session.studentId
    );

    if (!student) {
      req.session.studentId = null;

      return res.status(401).json({
        success: false,
        message: "Student account not found.",
      });
    }

    req.student = student;

    next();
  } catch (error) {
    console.error("Student Authentication Error:", error);

    return res.status(500).json({
      success: false,
      message: "Student authentication failed.",
    });
  }
};

export default requireStudent;

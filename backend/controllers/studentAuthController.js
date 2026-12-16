
import fs from "fs";
import path from "path";

import Student from "../models/studentSchema.js";
import Fee from "../models/feeSchema.js";
import Certificate from "../models/certificateSchema.js";

const uploadDirectory = path.join(
  process.cwd(),
  "uploads",
  "certificates"
);

// Format DOB as DDMMYYYY
const formatDOB = (date) => {
  if (!date) return "";

  const dob = new Date(date);

  if (Number.isNaN(dob.getTime())) return "";

  const day = String(dob.getUTCDate()).padStart(2, "0");
  const month = String(dob.getUTCMonth() + 1).padStart(2, "0");
  const year = dob.getUTCFullYear();

  return `${day}${month}${year}`;
};

// Validate actual DDMMYYYY date
const isValidDOBFormat = (value) => {
  if (!/^\d{8}$/.test(value)) return false;

  const day = Number(value.slice(0, 2));
  const month = Number(value.slice(2, 4));
  const year = Number(value.slice(4, 8));

  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCDate() === day &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCFullYear() === year
  );
};

// Format EMI month
const formatMonth = (month) => {
  if (!month) return "";

  const [year, monthNumber] = month.split("-");

  const date = new Date(
    Number(year),
    Number(monthNumber) - 1,
    1
  );

  return date.toLocaleDateString("en-IN", {
    month: "short",
    year: "numeric",
  });
};

// Build fresh student dashboard
export const getStudentDashboard = async (student) => {
  const fee = await Fee.findOne({
    studentId: student._id,
  });

  let feeData = {
    total: 0,
    originalTotal: 0,
    discount: 0,
    paid: 0,
    due: 0,
    progress: 0,
    completed: false,
    installments: [],
  };

  if (fee) {
    const emis = fee.emis || [];

    const paid = emis.reduce((total, emi) => {
      return emi.status === "paid"
        ? total + emi.amount
        : total;
    }, 0);

    const total = fee.final;
    const due = Math.max(0, total - paid);

    const currentMonth = new Date()
      .toISOString()
      .slice(0, 7);

    const installments = emis.map((emi, index) => ({
      id: emi._id,
      label:
        index === 0
          ? "Admission fee"
          : `Installment ${index}`,
      month: emi.month,
      due: formatMonth(emi.month),
      amount: emi.amount,
      paid: emi.status === "paid",
      paidOn: emi.paidDate,
      receiptNo: emi.receiptNo,
      overdue:
        emi.status !== "paid" &&
        emi.month < currentMonth,
    }));

    feeData = {
      total,
      originalTotal: fee.total,
      discount: fee.discount,
      paid,
      due,
      progress:
        total > 0
          ? Math.round((paid / total) * 100)
          : 0,
      completed: due <= 0,
      installments,
    };
  }

  // Fetch latest certificate
  const certificate = await Certificate.findOne({
    studentId: student._id,
  });

  let certificateData = {
    exists: false,
    status: "Not Issued",
    issued: null,
    originalName: null,
    canDownload: false,
    message: "Certificate has not been issued yet.",
  };

  if (certificate) {
    const isIssued = certificate.status === "Issued";
    const feeCompleted = feeData.completed && !!fee;

    const filePath = path.join(
      uploadDirectory,
      path.basename(certificate.fileName)
    );

    const fileExists =
      isIssued &&
      feeCompleted &&
      fs.existsSync(filePath);

    certificateData = {
      exists: true,
      status: certificate.status,
      issued: certificate.issuedAt,
      originalName: certificate.originalName,
      canDownload: fileExists,
      message: "",
    };

    if (certificate.status === "Revoked") {
      certificateData.message =
        "This certificate has been withdrawn. Contact the office.";
    } else if (!feeCompleted) {
      certificateData.message =
        "Clear your pending fees to access your certificate.";
    } else if (!fileExists) {
      certificateData.message =
        "Certificate PDF is currently unavailable. Contact the office.";
    } else {
      certificateData.message =
        "Your certificate is available for download.";
    }
  }

  return {
    student: {
      id: student._id,
      name: student.name,
      registrationNo: student.registrationNo,
      phone: student.phone,
      email: student.email,
      course: student.courseId?.name || "",
      enrollmentDate: student.enrollmentDate,
    },

    fees: feeData,

    certificate: certificateData,
  };
};
// View student's certificate
export const viewStudentCertificate = async (req, res) => {
  try {
    const studentId = req.session.studentId;

    const certificate = await Certificate.findOne({ studentId });

    if (!certificate || certificate.status !== "Issued") {
      return res.status(404).json({
        message: "Certificate is not available.",
      });
    }

    const fee = await Fee.findOne({ studentId });

    if (!fee) {
      return res.status(403).json({
        message: "Please clear your fees first.",
      });
    }

    const filePath = path.join(
      uploadDirectory,
      path.basename(certificate.fileName)
    );

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({
        message: "Certificate file not found.",
      });
    }

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `inline; filename="${certificate.originalName}"`
    );

    return res.sendFile(filePath);
  } catch (error) {
    return res.status(500).json({
      message: "Unable to view certificate.",
    });
  }
};

// Download student's certificate
export const downloadStudentCertificate = async (req, res) => {
  try {
    const studentId = req.session.studentId;

    const certificate = await Certificate.findOne({ studentId });

    if (!certificate || certificate.status !== "Issued") {
      return res.status(404).json({
        message: "Certificate is not available.",
      });
    }

    const fee = await Fee.findOne({ studentId });

    if (!fee) {
      return res.status(403).json({
        message: "Please clear your fees first.",
      });
    }

    const filePath = path.join(
      uploadDirectory,
      path.basename(certificate.fileName)
    );

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({
        message: "Certificate file not found.",
      });
    }

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${certificate.originalName}"`
    );

    return res.sendFile(filePath);
  } catch (error) {
    return res.status(500).json({
      message: "Unable to download certificate.",
    });
  }
};
// STUDENT LOGIN
export const studentLogin = async (req, res) => {
  try {
    const { name, registrationNo, dob } = req.body;

    if (
      !name?.trim() ||
      !registrationNo?.trim() ||
      !dob
    ) {
      return res.status(400).json({
        success: false,
        message: "Name, registration number and DOB are required.",
      });
    }

    const cleanName = name.trim();
    const cleanRegNo = registrationNo.trim();
    const cleanDOB = String(dob).trim();

    if (!isValidDOBFormat(cleanDOB)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid DOB in DDMMYYYY format.",
      });
    }

    const student = await Student.findOne({
      registrationNo: cleanRegNo,
    }).populate("courseId", "name");

    if (!student) {
      return res.status(401).json({
        success: false,
        message: "Invalid login details.",
      });
    }

    if (
      student.name.trim().toLowerCase() !==
      cleanName.toLowerCase()
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid login details.",
      });
    }

    const storedDOB = formatDOB(student.dateOfBirth);

    if (!storedDOB || storedDOB !== cleanDOB) {
      return res.status(401).json({
        success: false,
        message: "Invalid login details.",
      });
    }

    // Save authenticated student identity in session
    req.session.studentId = student._id.toString();

    await new Promise((resolve, reject) => {
      req.session.save((error) => {
        if (error) reject(error);
        else resolve();
      });
    });

    const dashboard = await getStudentDashboard(student);

    return res.status(200).json({
      success: true,
      message: "Login successful.",
      dashboard,
    });

  } catch (error) {
    console.error("Student Login Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to login. Please try again.",
    });
  }
};

// GET FRESH STUDENT DASHBOARD
export const getStudentProfile = async (req, res) => {
  try {
    const student = await Student.findById(
      req.session.studentId
    ).populate("courseId", "name");

    if (!student) {
      req.session.studentId = null;

      return res.status(404).json({
        success: false,
        message: "Student account not found.",
      });
    }

    const dashboard = await getStudentDashboard(student);

    return res.status(200).json({
      success: true,
      dashboard,
    });

  } catch (error) {
    console.error("Student Profile Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load student profile.",
    });
  }
};

// STUDENT LOGOUT
export const studentLogout = async (req, res) => {
  try {
    req.session.studentId = null;

    await new Promise((resolve, reject) => {
      req.session.save((error) => {
        if (error) reject(error);
        else resolve();
      });
    });

    return res.status(200).json({
      success: true,
      message: "Student logged out successfully.",
    });

  } catch (error) {
    console.error("Student Logout Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to logout.",
    });
  }
};

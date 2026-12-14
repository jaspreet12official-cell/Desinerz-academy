
import fs from "fs";
import path from "path";

import Certificate from "../models/certificateSchema.js";
import Student from "../models/studentSchema.js";
import Fee from "../models/feeSchema.js";

const uploadDirectory = path.join(
  process.cwd(),
  "uploads",
  "certificates"
);

// Check whether student's complete fee is paid
const isFeeCompleted = (fee) => {
  const paidAmount = fee.emis.reduce((total, emi) => {
    return emi.status === "paid" ? total + emi.amount : total;
  }, 0);

  return fee.final - paidAmount <= 0;
};

// Remove uploaded file if database operation fails
const removeUploadedFile = (file) => {
  if (!file) return;

  const filePath = path.join(
    uploadDirectory,
    path.basename(file.filename)
  );

  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
};

// GET ELIGIBLE STUDENTS
export const getEligibleStudents = async (req, res) => {
  try {
    const fees = await Fee.find().populate({
      path: "studentId",
      select: "name registrationNo phone courseId",
      populate: {
        path: "courseId",
        select: "name",
      },
    });

    const existingCertificates = await Certificate.find()
      .select("studentId");

    const issuedStudentIds = new Set(
      existingCertificates.map((item) =>
        item.studentId.toString()
      )
    );

    const eligibleStudents = fees
      .filter((fee) => {
        return (
          fee.studentId &&
          isFeeCompleted(fee) &&
          !issuedStudentIds.has(fee.studentId._id.toString())
        );
      })
      .map((fee) => fee.studentId);

    return res.status(200).json({
      success: true,
      students: eligibleStudents,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ISSUE CERTIFICATE
export const issueCertificate = async (req, res) => {
  try {
    const { studentId } = req.body;

    if (!studentId) {
      removeUploadedFile(req.file);

      return res.status(400).json({
        success: false,
        message: "Please select a student",
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please upload a certificate PDF",
      });
    }

    const student = await Student.findById(studentId);

    if (!student) {
      removeUploadedFile(req.file);

      return res.status(404).json({
        success: false,
        message: "Student not found",
      });
    }

    // Verify fee completion on backend
    const fee = await Fee.findOne({ studentId });

    if (!fee || !isFeeCompleted(fee)) {
      removeUploadedFile(req.file);

      return res.status(400).json({
        success: false,
        message: "Certificate cannot be issued. Student fees are pending.",
      });
    }

    // Prevent duplicate certificate
    const existingCertificate = await Certificate.findOne({
      studentId,
    });

    if (existingCertificate) {
      removeUploadedFile(req.file);

      return res.status(409).json({
        success: false,
        message: "Certificate already exists for this student",
      });
    }

    const certificate = await Certificate.create({
      studentId,
      fileName: req.file.filename,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      fileSize: req.file.size,
    });

    return res.status(201).json({
      success: true,
      message: "Certificate issued successfully",
      certificate,
    });
  } catch (error) {
    removeUploadedFile(req.file);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// GET ALL CERTIFICATES
export const getAllCertificates = async (req, res) => {
  try {
    const certificates = await Certificate.find()
      .populate({
        path: "studentId",
        select: "name registrationNo phone courseId",
        populate: {
          path: "courseId",
          select: "name",
        },
      })
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      certificates,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// COMMON FILE RESPONSE
const sendCertificateFile = async (req, res, disposition) => {
  const certificate = await Certificate.findById(req.params.id);

  if (!certificate) {
    return res.status(404).json({
      success: false,
      message: "Certificate not found",
    });
  }

  if (certificate.status === "Revoked") {
    return res.status(403).json({
      success: false,
      message: "This certificate has been revoked",
    });
  }

  const filePath = path.join(
    uploadDirectory,
    path.basename(certificate.fileName)
  );

  if (!fs.existsSync(filePath)) {
    return res.status(404).json({
      success: false,
      message: "Certificate PDF not found on server",
    });
  }

  res.setHeader(
    "Content-Type",
    "application/pdf"
  );

  res.setHeader(
    "Content-Disposition",
    `${disposition}; filename="${encodeURIComponent(certificate.originalName)}"`
  );

  return res.sendFile(filePath);
};

// VIEW CERTIFICATE IN BROWSER
export const viewCertificate = async (req, res) => {
  try {
    return await sendCertificateFile(req, res, "inline");
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// DOWNLOAD CERTIFICATE
export const downloadCertificate = async (req, res) => {
  try {
    return await sendCertificateFile(req, res, "attachment");
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// REVOKE / RESTORE CERTIFICATE
export const updateCertificateStatus = async (req, res) => {
  try {
    const { status } = req.body;

    if (!["Issued", "Revoked"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid certificate status",
      });
    }

    const certificate = await Certificate.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true, runValidators: true }
    );

    if (!certificate) {
      return res.status(404).json({
        success: false,
        message: "Certificate not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: `Certificate ${status === "Issued" ? "restored" : "revoked"} successfully`,
      certificate,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

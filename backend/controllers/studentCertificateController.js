
import fs from "fs";
import path from "path";

import Certificate from "../models/certificateSchema.js";
import Fee from "../models/feeSchema.js";

const uploadDirectory = path.join(
  process.cwd(),
  "uploads",
  "certificates"
);

// Verify certificate access
const getAccessibleCertificate = async (studentId) => {
  const certificate = await Certificate.findOne({
    studentId,
  });

  if (!certificate) {
    return {
      error: "Certificate has not been issued yet.",
      status: 404,
    };
  }

  if (certificate.status !== "Issued") {
    return {
      error: "This certificate has been revoked. Contact the office.",
      status: 403,
    };
  }

  const fee = await Fee.findOne({ studentId });

  if (!fee) {
    return {
      error: "Fee record not found.",
      status: 403,
    };
  }

  const paid = (fee.emis || []).reduce(
    (total, emi) =>
      emi.status === "paid" ? total + emi.amount : total,
    0
  );

  if (Math.max(0, fee.final - paid) > 0) {
    return {
      error: "Please clear your pending fees first.",
      status: 403,
    };
  }

  const filePath = path.join(
    uploadDirectory,
    path.basename(certificate.fileName)
  );

  if (!fs.existsSync(filePath)) {
    return {
      error: "Certificate PDF is unavailable.",
      status: 404,
    };
  }

  return { certificate, filePath };
};

// VIEW CERTIFICATE
export const viewStudentCertificate = async (req, res) => {
  try {
    const result = await getAccessibleCertificate(
      req.session.studentId
    );

    if (result.error) {
      return res.status(result.status).json({
        success: false,
        message: result.error,
      });
    }

    return res.sendFile(
      result.filePath,
      {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="${path.basename(result.certificate.originalName)}"`,
        },
      }
    );

  } catch (error) {
    console.error("Student Certificate View Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to view certificate.",
    });
  }
};

// DOWNLOAD CERTIFICATE
export const downloadStudentCertificate = async (req, res) => {
  try {
    const result = await getAccessibleCertificate(
      req.session.studentId
    );

    if (result.error) {
      return res.status(result.status).json({
        success: false,
        message: result.error,
      });
    }

    return res.download(
      result.filePath,
      path.basename(result.certificate.originalName)
    );

  } catch (error) {
    console.error("Student Certificate Download Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to download certificate.",
    });
  }
};


import express from "express";

import {
  getEligibleStudents,
  issueCertificate,
  getAllCertificates,
  viewCertificate,
  downloadCertificate,
  updateCertificateStatus,
} from "../controllers/certificateController.js";

import { requireAdmin } from "../middleware/authMiddleware.js";
import certificateMiddleware from "../middleware/uploadMiddleware.js";

const router = express.Router();

// Admin authentication
router.use(requireAdmin);

// Get students whose fees are fully paid
router.get("/eligible-students", getEligibleStudents);

// Get all certificates
router.get("/", getAllCertificates);

// Issue certificate with PDF upload
router.post(
  "/",
  certificateMiddleware.single("upload"),
  issueCertificate
);

// View certificate PDF
router.get("/:id/view", viewCertificate);

// Download certificate PDF
router.get("/:id/download", downloadCertificate);

// Revoke or restore certificate
router.patch("/:id/status", updateCertificateStatus);

export default router;

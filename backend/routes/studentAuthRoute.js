
import express from "express";

import {
  studentLogin,
  getStudentProfile,
  studentLogout,
} from "../controllers/studentAuthController.js";

import requireStudent from "../middleware/studentMiddleware.js";

const router = express.Router();

// Student Login
router.post("/login", studentLogin);

// Get fresh student dashboard
router.get("/profile", requireStudent, getStudentProfile);

// Student Logout
router.post("/logout", requireStudent, studentLogout);

export default router;

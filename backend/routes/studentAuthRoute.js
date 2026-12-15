
import express from "express";
import { studentLogin } from "../controllers/studentAuthController.js";

const router = express.Router();

// Student Login
router.post("/login", studentLogin);

export default router;

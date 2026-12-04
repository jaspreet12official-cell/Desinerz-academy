// routes/feeRoutes.js
import express from "express";
import {
  getFees,
  getFeeSummary,
  getFeeById,
  createFee,
  updateFee,
  updateEmiPayment,
  deleteFee,
} from "../controllers/feeController.js";
// import { protect } from "../middleware/authMiddleware.js"; // agar baaki routes protected hain
// router.use(protect);

const router = express.Router();

router.get("/", getFees);
router.get("/summary", getFeeSummary); // ":id" se pehle rakhna zaroori hai
router.get("/:id", getFeeById);
router.post("/", createFee);
router.put("/:id", updateFee);
router.patch("/:id/emis/:emiId", updateEmiPayment);
router.delete("/:id", deleteFee);

export default router;
// models/Fee.js
import mongoose from "mongoose";

const emiSchema = new mongoose.Schema({
  month:     { type: String, required: true },                 // "2026-08"
  amount:    { type: Number, required: true, min: 1 },
  status:    { type: String, enum: ["paid", "pending"], default: "pending" },
  paidDate:  { type: Date, default: null },
  receiptNo: { type: String, default: null, trim: true },
});

const feeSchema = new mongoose.Schema(
  {
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "Student", required: true, unique: true },
    name:  { type: String, required: true, trim: true },
    regNo: { type: String, required: true, trim: true },
    phone: { type: String, trim: true },

    courseId: { type: mongoose.Schema.Types.ObjectId, ref: "Course", required: true },
    course:   { type: String, required: true, trim: true },

    total:           { type: Number, required: true, min: 0 },
    discountPercent: { type: Number, default: 0, min: 0, max: 100 },
    discount:        { type: Number, default: 0, min: 0 },
    final:           { type: Number, required: true, min: 0 },

    emis: { type: [emiSchema], validate: (v) => v.length > 0 },
  },
  { timestamps: true }
);

export default mongoose.model("Fee", feeSchema);
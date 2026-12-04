// controllers/feeController.js
import mongoose from "mongoose";
import Fee from "../models/feeSchema.js";

// ==========================================
// HELPERS
// ==========================================
const currentMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

// ek plan ke totals (paid, dues, last paid...) EMI se nikalta hai
const summarize = (fee) => {
  const paidEmis = fee.emis.filter((e) => e.status === "paid");
  const paid = paidEmis.reduce((s, e) => s + e.amount, 0);
  const lastEmi = [...paidEmis].sort((a, b) => new Date(a.paidDate) - new Date(b.paidDate)).pop();

  return {
    paid,
    dues: fee.final - paid,
    paidCount: paidEmis.length,
    emiCount: fee.emis.length,
    lastPaid: lastEmi ? lastEmi.paidDate : null,
    lastReceipt: lastEmi ? lastEmi.receiptNo : null,
    completed: fee.final - paid <= 0,
    overdueCount: fee.emis.filter((e) => e.status !== "paid" && e.month < currentMonth()).length,
  };
};

// ek EMI ki payment details check karta hai (paid ho to receipt + date zaroori)
const cleanEmi = (e) => {
  const paid = e.status === "paid";
  return {
    ...(e._id ? { _id: e._id } : {}),
    month: e.month,
    amount: Number(e.amount),
    status: paid ? "paid" : "pending",
    paidDate: paid ? new Date(e.paidDate) : null,
    receiptNo: paid ? String(e.receiptNo || "").trim() : null,
  };
};

const checkPaidEmi = (e) => {
  if (!e.receiptNo) throw new Error(`Receipt number is required for ${e.month}.`);
  if (!e.paidDate || isNaN(e.paidDate)) throw new Error(`Payment date is required for ${e.month}.`);
  if (e.paidDate > new Date()) throw new Error(`Payment date cannot be in the future (${e.month}).`);
};

// receipt number kisi aur plan/EMI me use to nahi ho raha
const assertReceiptsFree = async (receiptNos, { feeId = null, emiId = null } = {}) => {
  if (!receiptNos.length) return;

  const fees = await Fee.find({
    ...(feeId ? { _id: { $ne: feeId } } : {}),
    "emis.receiptNo": { $in: receiptNos },
  });
  if (fees.length) throw new Error("A receipt number you entered is already used.");

  // PATCH me: usi plan ki dusri EMI me bhi check
  if (feeId && emiId) {
    const same = await Fee.findOne({
      _id: feeId,
      emis: { $elemMatch: { _id: { $ne: emiId }, receiptNo: { $in: receiptNos } } },
    });
    if (same) throw new Error("This receipt number is already used in this plan.");
  }
};

// create / update ke liye poora payload validate karke DB format me badalta hai
const buildData = async (body, editingId = null) => {
  const { studentId, name, regNo, phone, courseId, course, courseFee, discountPercent, emis } = body;

  if (!isValidId(studentId) || !isValidId(courseId)) throw new Error("Student and course are required.");
  if (!name || !regNo || !course) throw new Error("Student and course details are missing.");
  if (!Array.isArray(emis) || emis.length === 0) throw new Error("Add at least one EMI.");

  const total = Number(courseFee);
  if (!(total > 0)) throw new Error("Invalid course fee.");

  const percent = Math.min(Math.max(Number(discountPercent) || 0, 0), 100);
  const discount = Math.round((total * percent) / 100); // server par dobara calculate
  const final = total - discount;

  const cleanEmis = emis.map(cleanEmi);

  if (cleanEmis.some((e) => !e.month || !(e.amount > 0))) throw new Error("Every EMI needs a month and amount.");
  if (new Set(cleanEmis.map((e) => e.month)).size !== cleanEmis.length) throw new Error("Each EMI must be in a different month.");

  const sum = cleanEmis.reduce((s, e) => s + e.amount, 0);
  if (sum !== final) throw new Error(`EMI total (${sum}) must equal final amount (${final}).`);

  const paidRows = cleanEmis.filter((e) => e.status === "paid");
  paidRows.forEach(checkPaidEmi);

  const receipts = paidRows.map((e) => e.receiptNo.toLowerCase());
  if (new Set(receipts).size !== receipts.length) throw new Error("Duplicate receipt number in this plan.");

  await assertReceiptsFree(paidRows.map((e) => e.receiptNo), { feeId: editingId });

  return { studentId, name: name.trim(), regNo: regNo.trim(), phone, courseId, course: course.trim(), total, discountPercent: percent, discount, final, emis: cleanEmis };
};

const sendError = (res, error, fallback) => {
  if (error?.code === 11000) return res.status(400).json({ message: "This student already has a fee plan." });
  console.error(fallback, error);
  res.status(400).json({ message: error.message || fallback });
};

// ==========================================
// GET /api/fees
// optional query: ?search=priya&status=pending|completed|overdue
// ==========================================
export const getFees = async (req, res) => {
  try {
    const { search = "", status = "" } = req.query;

    const filter = {};
    if (search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ name: rx }, { regNo: rx }, { course: rx }, { "emis.receiptNo": rx }];
    }

    let fees = await Fee.find(filter).sort({ createdAt: -1 });

    if (status) {
      fees = fees.filter((f) => {
        const s = summarize(f);
        if (status === "completed") return s.completed;
        if (status === "pending") return !s.completed;
        if (status === "overdue") return s.overdueCount > 0;
        return true;
      });
    }

    res.json({ fees, count: fees.length });
  } catch (error) {
    console.error("getFees error:", error);
    res.status(500).json({ message: "Failed to load fee records." });
  }
};

// ==========================================
// GET /api/fees/summary   (dashboard cards ke liye)
// ==========================================
export const getFeeSummary = async (req, res) => {
  try {
    const fees = await Fee.find();

    const result = fees.reduce(
      (acc, f) => {
        const s = summarize(f);
        acc.totalFees += f.total;
        acc.totalDiscount += f.discount;
        acc.finalAmount += f.final;
        acc.collected += s.paid;
        acc.dues += s.dues;
        acc.overdueEmis += s.overdueCount;
        if (s.completed) acc.completedStudents += 1;
        else acc.pendingStudents += 1;
        return acc;
      },
      { students: fees.length, totalFees: 0, totalDiscount: 0, finalAmount: 0, collected: 0, dues: 0, overdueEmis: 0, completedStudents: 0, pendingStudents: 0 }
    );

    res.json({ summary: result });
  } catch (error) {
    console.error("getFeeSummary error:", error);
    res.status(500).json({ message: "Failed to load fee summary." });
  }
};

// ==========================================
// GET /api/fees/:id
// ==========================================
export const getFeeById = async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: "Invalid fee plan id." });

    const fee = await Fee.findById(req.params.id);
    if (!fee) return res.status(404).json({ message: "Fee plan not found." });

    res.json({ fee, summary: summarize(fee) });
  } catch (error) {
    console.error("getFeeById error:", error);
    res.status(500).json({ message: "Failed to load fee plan." });
  }
};

// ==========================================
// POST /api/fees
// ==========================================
export const createFee = async (req, res) => {
  try {
    if (isValidId(req.body.studentId)) {
      const exists = await Fee.findOne({ studentId: req.body.studentId });
      if (exists) return res.status(400).json({ message: "This student already has a fee plan." });
    }

    const data = await buildData(req.body);
    const fee = await Fee.create(data);

    res.status(201).json({ fee, summary: summarize(fee) });
  } catch (error) {
    sendError(res, error, "Fee plan creation failed.");
  }
};

// ==========================================
// PUT /api/fees/:id   (poora plan + EMI paid/not paid edit)
// ==========================================
export const updateFee = async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: "Invalid fee plan id." });

    const data = await buildData(req.body, req.params.id);
    delete data.studentId; // student change nahi hota

    const fee = await Fee.findByIdAndUpdate(req.params.id, data, { new: true, runValidators: true });
    if (!fee) return res.status(404).json({ message: "Fee plan not found." });

    res.json({ fee, summary: summarize(fee) });
  } catch (error) {
    sendError(res, error, "Fee plan update failed.");
  }
};

// ==========================================
// PATCH /api/fees/:id/emis/:emiId
// sirf ek EMI ko Paid / Not Paid karne ke liye (quick action)
// body: { status: "paid", receiptNo, paidDate }  ya  { status: "pending" }
// ==========================================
export const updateEmiPayment = async (req, res) => {
  try {
    const { id, emiId } = req.params;
    if (!isValidId(id) || !isValidId(emiId)) return res.status(400).json({ message: "Invalid id." });

    const fee = await Fee.findById(id);
    if (!fee) return res.status(404).json({ message: "Fee plan not found." });

    const emi = fee.emis.id(emiId);
    if (!emi) return res.status(404).json({ message: "EMI not found." });

    const next = cleanEmi({ month: emi.month, amount: emi.amount, ...req.body });

    if (next.status === "paid") {
      checkPaidEmi(next);
      await assertReceiptsFree([next.receiptNo], { feeId: id, emiId });
    }

    emi.status = next.status;
    emi.paidDate = next.paidDate;
    emi.receiptNo = next.receiptNo;
    await fee.save();

    res.json({ fee, summary: summarize(fee) });
  } catch (error) {
    sendError(res, error, "Payment update failed.");
  }
};

// ==========================================
// DELETE /api/fees/:id
// ==========================================
export const deleteFee = async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ message: "Invalid fee plan id." });

    const fee = await Fee.findByIdAndDelete(req.params.id);
    if (!fee) return res.status(404).json({ message: "Fee plan not found." });

    res.json({ message: "Fee plan deleted." });
  } catch (error) {
    console.error("deleteFee error:", error);
    res.status(500).json({ message: "Fee plan deletion failed." });
  }
};
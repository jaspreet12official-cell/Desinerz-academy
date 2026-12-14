import { useState, useEffect, useCallback, useMemo } from "react";

import Button from "../../components/ui/Button";
import SearchInput from "../../components/ui/SearchInput";
import DataTable from "../../components/ui/DataTable";
import Modal from "../../components/ui/Modal";
import InputField from "../../components/ui/InputField";
import SelectField from "../../components/ui/SelectField";
import { ICONS } from "../../config/icons";
import { fmt } from "../../utils/format";

import { FiTrash2, FiPlus, FiEye, FiEdit2 } from "react-icons/fi";

import { getFees, createFee, updateFee, deleteFee } from "../../services/feeServices.js";
import { getStudents } from "../../services/studentService.js"; // -> { students: [{ _id, name, registrationNo, phone, ... }] }
import { getCourses } from "../../services/courseServices.js"; // -> { courses: [{ _id, name, fee }] }

// ==========================================
// HELPERS
// ==========================================
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const toMonthValue = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

const monthText = (value) => {
  if (!value) return "";
  const [y, m] = value.split("-");
  return `${MONTH_NAMES[Number(m) - 1]} ${y}`;
};

const currentMonthValue = () => toMonthValue(new Date());

const formatDate = (iso) => {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

// input type="date" ke liye YYYY-MM-DD
const toDateInput = (v) => (v ? String(v).slice(0, 10) : "");
const todayISO = () => new Date().toISOString().slice(0, 10);

// pichle 12 + aane wale 24 mahine
const monthOptions = (() => {
  const now = new Date();
  return Array.from({ length: 37 }, (_, i) => {
    const value = toMonthValue(new Date(now.getFullYear(), now.getMonth() - 12 + i, 1));
    return { value, label: monthText(value) };
  });
})();

// purane (range se bahar) mahine bhi dropdown me dikhe
const optionsFor = (month) =>
  month && !monthOptions.some((m) => m.value === month)
    ? [...monthOptions, { value: month, label: monthText(month) }].sort((a, b) => a.value.localeCompare(b.value))
    : monthOptions;

const nextMonthValue = () => {
  const n = new Date();
  return toMonthValue(new Date(n.getFullYear(), n.getMonth() + 1, 1));
};

const statusOptions = [
  { label: "Paid", value: "paid" },
  { label: "Not Paid", value: "pending" },
];

// ---- colors: Pending = yellow, Paid/Completed = green ----
const YELLOW = { bg: "#FEF9C3", text: "#854D0E" };
const GREEN = { bg: "#DCFCE7", text: "#15803D" };

function Pill({ tone, children }) {
  return (
    <span
      className="inline-block px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap"
      style={{ background: tone.bg, color: tone.text }}
    >
      {children}
    </span>
  );
}

const isPaid = (emi) => emi.status === "paid";
const isOverdue = (emi) => !isPaid(emi) && emi.month < currentMonthValue();

// ---- field-name safe getters (backend ke alag naam ho to bhi chale) ----
const getRegNo = (o) => o?.registrationNo ?? o?.regNo ?? o?.registrationNumber ?? "";
const getCourseFee = (c) => Number(c?.fee ?? c?.fees ?? c?.courseFee ?? c?.price ?? c?.totalFee ?? 0) || 0;

// student ka course dhundo: id se, object se ya naam se
const findStudentCourseId = (s, courses) => {
  if (!s) return null;
  const direct =
    (typeof s.courseId === "object" ? s.courseId?._id : s.courseId) ||
    (typeof s.course === "object" ? s.course?._id : null);
  if (direct && courses.some((c) => String(c._id) === String(direct))) return direct;

  // string course: id ho sakti hai ya name
  const raw = typeof s.course === "string" ? s.course : s.courseName || "";
  if (raw) {
    const byId = courses.find((c) => String(c._id) === String(raw));
    if (byId) return byId._id;
    const byName = courses.find((c) => (c.name || "").toLowerCase() === raw.toLowerCase());
    if (byName) return byName._id;
  }
  return null;
};

// backend fee record ko ek standard shape me badlo
const normalizeFee = (r) => {
  const studentObj = r.studentId && typeof r.studentId === "object" ? r.studentId : null;
  const courseObj = r.courseId && typeof r.courseId === "object" ? r.courseId : null;

  const total = Number(r.total ?? r.courseFee ?? r.fee ?? 0) || 0;
  const discount = Number(r.discount ?? r.discountAmount ?? 0) || 0;
  const final = Number(r.final ?? r.finalAmount ?? total - discount) || 0;

  return {
    ...r,
    studentId: studentObj ? studentObj._id : r.studentId,
    name: r.name ?? r.studentName ?? studentObj?.name ?? "",
    regNo: getRegNo(r) || getRegNo(studentObj),
    phone: r.phone ?? studentObj?.phone ?? "",
    courseId: courseObj ? courseObj._id : r.courseId,
    course: typeof r.course === "object" ? r.course?.name || "" : r.course ?? courseObj?.name ?? "",
    total,
    discount,
    final,
    discountPercent: r.discountPercent ?? 0,
    emis: (r.emis || []).map((e) => ({ ...e, amount: Number(e.amount) || 0 })),
  };
};

// totals EMI se auto calculate hote hain
const summarize = (rec) => {
  const emis = rec.emis || [];
  const paidEmis = emis.filter(isPaid).sort((a, b) => String(a.paidDate).localeCompare(String(b.paidDate)));
  const paid = paidEmis.reduce((s, e) => s + e.amount, 0);
  const dues = rec.final - paid;
  const last = paidEmis[paidEmis.length - 1] || null;
  return {
    paid,
    dues,
    paidCount: paidEmis.length,
    lastPaid: last ? last.paidDate : null,
    lastReceipt: last ? last.receiptNo : null,
    allReceipts: paidEmis.map((e) => e.receiptNo).filter(Boolean),
    completed: dues <= 0 && emis.length > 0,
  };
};

// pehli EMI hamesha manual. Jo EMI user ne khud edit ki wo fixed (manual),
// bachi hui fees sirf untouched (auto) EMIs me barabar split hoti hai.
const autoSplit = (rows, finalAmount) => {
  if (rows.length < 2) return rows;
  const isManual = (r, i) => i === 0 || r.manual;
  const manualSum = rows.reduce((sum, r, i) => (isManual(r, i) ? sum + (Number(r.amount) || 0) : sum), 0);
  const autoIdx = rows.map((r, i) => (isManual(r, i) ? -1 : i)).filter((i) => i >= 0);
  if (autoIdx.length === 0) return rows;

  const rest = Math.max(finalAmount - manualSum, 0);
  const n = autoIdx.length;
  const base = Math.floor(rest / n);
  const extra = rest - base * n;
  const lastAuto = autoIdx[n - 1];
  return rows.map((r, i) => (autoIdx.includes(i) ? { ...r, amount: String(i === lastAuto ? base + extra : base) } : r));
};

const initialForm = {
  studentId: "",
  studentName: "",
  regNo: "",
  phone: "",
  courseId: "",
  courseFee: "",
  discountPercent: "",
};

// Generate unique ID (works on HTTP/LAN also)
const generateId = () =>
  globalThis.crypto?.randomUUID?.() ||
  `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const newEmiRow = (month) => ({
  key: generateId(),
  month,
  amount: "",
  manual: false,
  status: "pending",
  receiptNo: "",
  paidDate: "",
});
// ==========================================
// PAGE
// ==========================================
export default function FeeStructurePage() {
  const [records, setRecords] = useState([]);
  const [students, setStudents] = useState([]);
  const [courses, setCourses] = useState([]);
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [saving, setSaving] = useState(false);

  // add / edit modal
  const [isOpen, setIsOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(initialForm);
  const [emiRows, setEmiRows] = useState([]);
  const [errors, setErrors] = useState({});

  // view modal
  const [viewId, setViewId] = useState(null);
  const viewed = records.find((r) => r._id === viewId) || null;

  // ==========================================
  // FETCH
  // ==========================================
  const fetchFees = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMessage("");
      const data = await getFees();
      setRecords((data.fees || []).map(normalizeFee));
    } catch (error) {
      console.error("Fetch fees error:", error);
      setErrorMessage(error.response?.data?.message || "Failed to load fee records.");
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchStudents = useCallback(async () => {
    try {
      const data = await getStudents();
      setStudents(data.students || []);
    } catch (error) {
      console.error("Fetch students error:", error);
    }
  }, []);

  const fetchCourses = useCallback(async () => {
    try {
      const data = await getCourses();
      setCourses(data.courses || []);
    } catch (error) {
      console.error("Fetch courses error:", error);
    }
  }, []);

  useEffect(() => {
    fetchFees();
    fetchStudents();
    fetchCourses();
  }, [fetchFees, fetchStudents, fetchCourses]);

  // ==========================================
  // OPTIONS
  // ==========================================
  // add mode me sirf wahi students jinka plan abhi nahi bana
  const studentOptions = students
    .filter((s) => !records.some((r) => String(r.studentId) === String(s._id)))
    .map((s) => ({ label: `${s.name} (${getRegNo(s) || "-"})`, value: s._id }));

  const courseOptions = courses.map((c) => ({ label: c.name, value: c._id }));

  // ==========================================
  // CALCULATIONS
  // ==========================================
  const calc = useMemo(() => {
    const fee = Number(form.courseFee) || 0;
    const percent = Math.min(Math.max(Number(form.discountPercent) || 0, 0), 100);
    const discountAmount = Math.round((fee * percent) / 100);
    return { fee, percent, discountAmount, finalAmount: fee - discountAmount };
  }, [form.courseFee, form.discountPercent]);

  // add mode: manual EMIs fixed, baaki automatic split
  const splitKey = emiRows.map((r, i) => (i === 0 || r.manual ? `m${r.amount}` : "a")).join("|");
  useEffect(() => {
    if (isEditing || emiRows.length < 2) return;
    setEmiRows((prev) => {
      const next = autoSplit(prev, calc.finalAmount);
      return next.every((r, i) => r.amount === prev[i].amount) ? prev : next;
    });
  }, [isEditing, emiRows.length, splitKey, calc.finalAmount]);

  const emiTotal = emiRows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  const remaining = calc.finalAmount - emiTotal;
  const paidTotal = emiRows.filter((r) => r.status === "paid").reduce((s, r) => s + (Number(r.amount) || 0), 0);

  // ==========================================
  // FORM HANDLERS
  // ==========================================
  const clearError = (name) => setErrors((p) => ({ ...p, [name]: "" }));

  const applyCourse = (courseId) => {
    const c = courses.find((x) => String(x._id) === String(courseId));
    setForm((p) => ({
      ...p,
      courseId: c ? c._id : "",
      courseFee: c ? getCourseFee(c) : "",
    }));
  };

  const handleStudent = (e) => {
    const s = students.find((x) => String(x._id) === String(e.target.value));
    clearError("studentId");

    if (!s) {
      setForm((p) => ({ ...p, studentId: "", studentName: "", regNo: "", phone: "" }));
      return;
    }

    setForm((p) => ({
      ...p,
      studentId: s._id,
      studentName: s.name,
      regNo: getRegNo(s),
      phone: s.phone ?? "",
    }));

    const cid = findStudentCourseId(s, courses);
    if (cid) {
      applyCourse(cid);
      clearError("courseId");
    }
  };

  const handleCourse = (e) => {
    applyCourse(e.target.value);
    clearError("courseId");
  };

  const handleDiscount = (e) => {
    let v = e.target.value;
    if (v !== "" && Number(v) > 100) v = "100";
    if (v !== "" && Number(v) < 0) v = "0";
    setForm((p) => ({ ...p, discountPercent: v }));
  };

  const addEmi = () => {
    setEmiRows((p) => {
      const last = p[p.length - 1];
      let next = nextMonthValue();
      if (last) {
        const [y, m] = last.month.split("-").map(Number);
        next = toMonthValue(new Date(y, m, 1)); // last month ke baad wala
      }
      return [...p, newEmiRow(next)];
    });
    clearError("emi");
  };

  const changeEmi = (key, field, value) => {
    setEmiRows((p) =>
      p.map((r) => {
        if (r.key !== key) return r;
        const next = { ...r, [field]: value };
        // amount khud type kiya = manual (fixed); khali kiya = wapas auto
        if (field === "amount") next.manual = value !== "";
        // Paid choose karte hi date default aaj ki, Not Paid par receipt/date clear
        if (field === "status") {
          if (value === "paid" && !next.paidDate) next.paidDate = todayISO();
          if (value === "pending") {
            next.receiptNo = "";
            next.paidDate = "";
          }
        }
        return next;
      })
    );
    clearError("emi");
  };

  const removeEmi = (key) => setEmiRows((p) => p.filter((r) => r.key !== key));

  const splitEqually = () => {
    const n = emiRows.length;
    if (!n || calc.finalAmount <= 0) return;
    const base = Math.floor(calc.finalAmount / n);
    const extra = calc.finalAmount - base * n;
    setEmiRows((p) => p.map((r, i) => ({ ...r, amount: String(i === n - 1 ? base + extra : base) })));
    clearError("emi");
  };

  // ==========================================
  // OPEN / CLOSE MODAL
  // ==========================================
  const resetModal = () => {
    setIsOpen(false);
    setIsEditing(false);
    setEditingId(null);
    setForm(initialForm);
    setEmiRows([]);
    setErrors({});
  };

  const handleAdd = () => {
    setIsEditing(false);
    setEditingId(null);
    setForm(initialForm);
    setEmiRows([]);
    setErrors({});
    setIsOpen(true);
  };

  const handleEdit = (rec) => {
    setIsEditing(true);
    setEditingId(rec._id);
    setForm({
      studentId: rec.studentId,
      studentName: rec.name,
      regNo: rec.regNo ?? "",
      phone: rec.phone ?? "",
      courseId: rec.courseId || "",
      courseFee: rec.total,
      discountPercent: rec.discountPercent ?? "",
    });
    setEmiRows(
      (rec.emis || []).map((e) => ({
        key: e._id || generateId(),
        _id: e._id,
        month: e.month,
        amount: String(e.amount),
        status: e.status === "paid" ? "paid" : "pending",
        receiptNo: e.receiptNo || "",
        paidDate: toDateInput(e.paidDate),
      }))
    );
    setErrors({});
    setIsOpen(true);
  };

  // ==========================================
  // VALIDATE + SAVE
  // ==========================================
  const validate = () => {
    const e = {};
    if (!form.studentId) e.studentId = "Please select a student";
    if (!form.courseId) e.courseId = "Please select a course";

    if (emiRows.length === 0) {
      e.emi = "Add at least one EMI month";
    } else if (emiRows.some((r) => !r.month || !r.amount || Number(r.amount) <= 0)) {
      e.emi = "Select a month and enter an amount for every EMI";
    } else if (Number(emiRows[0].amount) > calc.finalAmount) {
      e.emi = `First EMI cannot be more than the final amount (${fmt(calc.finalAmount)})`;
    } else if (new Set(emiRows.map((r) => r.month)).size !== emiRows.length) {
      e.emi = "Each EMI must be in a different month";
    } else if (emiTotal !== calc.finalAmount) {
      e.emi = `EMI total (${fmt(emiTotal)}) must equal final amount (${fmt(calc.finalAmount)})`;
    } else {
      const paidRows = emiRows.filter((r) => r.status === "paid");
      const otherReceipts = new Set(
        records
          .filter((r) => r._id !== editingId)
          .flatMap((r) => (r.emis || []).map((x) => (x.receiptNo || "").toLowerCase()))
          .filter(Boolean)
      );
      const seen = new Set();

      for (const r of paidRows) {
        const no = r.receiptNo.trim().toLowerCase();
        if (!no) { e.emi = `Receipt number is required for ${monthText(r.month)}`; break; }
        if (!r.paidDate) { e.emi = `Payment date is required for ${monthText(r.month)}`; break; }
        if (r.paidDate > todayISO()) { e.emi = `Payment date cannot be in the future (${monthText(r.month)})`; break; }
        if (otherReceipts.has(no) || seen.has(no)) { e.emi = `Receipt number "${r.receiptNo}" is already used`; break; }
        seen.add(no);
      }
    }

    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSave = async () => {
    if (!validate()) return;

    const selectedCourse = courses.find((c) => String(c._id) === String(form.courseId));

    const payload = {
      studentId: form.studentId,
      name: form.studentName,
      regNo: form.regNo,
      registrationNo: form.regNo,
      phone: form.phone,
      courseId: form.courseId,
      course: selectedCourse?.name || "",
      courseFee: calc.fee,
      discountPercent: calc.percent,
      discountAmount: calc.discountAmount,
      finalAmount: calc.finalAmount,
      emis: [...emiRows]
        .sort((a, b) => a.month.localeCompare(b.month))
        .map((r) => ({
          ...(r._id ? { _id: r._id } : {}),
          month: r.month,
          amount: Number(r.amount),
          status: r.status,
          paidDate: r.status === "paid" ? r.paidDate : null,
          receiptNo: r.status === "paid" ? r.receiptNo.trim() : null,
        })),
    };

    try {
      setSaving(true);
      if (isEditing) await updateFee(editingId, payload);
      else await createFee(payload);
      await fetchFees();
      resetModal();
    } catch (error) {
      console.error("Save fee error:", error);
      alert(error.response?.data?.message || (isEditing ? "Update failed." : "EMI plan creation failed."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (rec) => {
    if (!window.confirm(`Delete the fee plan of "${rec.name}"? This cannot be undone.`)) return;
    try {
      await deleteFee(rec._id);
      await fetchFees();
    } catch (error) {
      console.error("Delete fee error:", error);
      alert(error.response?.data?.message || "Fee plan deletion failed.");
    }
  };

  // ==========================================
  // TABLE
  // ==========================================
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records
      .map((r) => ({ ...r, ...summarize(r) }))
      .filter((r) => !q || [r.name, r.regNo, r.course].some((v) => String(v || "").toLowerCase().includes(q)));
  }, [records, search]);

  const columns = [
    {
      key: "name",
      header: "Student",
      nowrap: true,
      render: (r) => (
        <div>
          <div className="text-sm font-medium text-gray-800">{r.name}</div>
          <div className="text-xs font-mono text-gray-500">{r.regNo}</div>
        </div>
      ),
    },
    { key: "course", header: "Course", nowrap: true, cellClass: "text-sm text-gray-600" },
    { key: "total", header: "Total Fees", nowrap: true, align: "right", cellClass: "text-sm text-gray-700 font-medium", render: (r) => fmt(r.total) },
    {
      key: "discount",
      header: "Discount",
      nowrap: true,
      align: "right",
      cellClass: "text-sm text-gray-500",
      render: (r) =>
        r.discount > 0 ? (
          <span>
            {fmt(r.discount)} <span className="text-xs text-gray-400">({r.discountPercent}%)</span>
          </span>
        ) : (
          <span style={{ color: "#9CA3AF" }}>—</span>
        ),
    },
    { key: "final", header: "Final Amount", nowrap: true, align: "right", cellClass: "text-sm font-semibold text-gray-800", render: (r) => fmt(r.final) },
    {
      key: "paid",
      header: "Paid",
      nowrap: true,
      align: "right",
      cellClass: "text-sm font-medium",
      render: (r) =>
        r.paid > 0 ? (
          <span style={{ color: GREEN.text }}>
            {fmt(r.paid)} <span className="text-xs text-gray-400 font-normal">({r.paidCount}/{r.emis.length})</span>
          </span>
        ) : (
          <span style={{ color: "#9CA3AF" }}>—</span>
        ),
    },
    {
      key: "dues",
      header: "Dues",
      nowrap: true,
      align: "right",
      cellClass: "text-sm font-medium",
      render: (r) =>
        r.dues > 0 ? <span style={{ color: YELLOW.text }}>{fmt(r.dues)}</span> : <span style={{ color: GREEN.text }}>Cleared</span>,
    },
    { key: "lastPaid", header: "Last Paid", nowrap: true, cellClass: "text-xs text-gray-500", render: (r) => formatDate(r.lastPaid) },
    {
      key: "status",
      header: "Status",
      nowrap: true,
      render: (r) => <Pill tone={r.completed ? GREEN : YELLOW}>{r.completed ? "Completed" : "Pending"}</Pill>,
    },
    {
      key: "actions",
      header: "Actions",
      render: (r) => (
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setViewId(r._id)} title="View fee structure" className="p-2 text-gray-600 hover:bg-gray-100 rounded-md transition">
            <FiEye size={17} />
          </button>
          <button type="button" onClick={() => handleEdit(r)} title="Edit fee plan" className="p-2 text-purple-600 hover:bg-purple-50 rounded-md transition">
            <FiEdit2 size={17} />
          </button>
          <button type="button" onClick={() => handleDelete(r)} title="Delete fee plan" className="p-2 text-red-500 hover:bg-red-50 rounded-md transition">
            <FiTrash2 size={17} />
          </button>
        </div>
      ),
    },
  ];

  const viewedSummary = viewed ? summarize(viewed) : null;

  // ==========================================
  // UI
  // ==========================================
  return (
    <div className="space-y-4">
      {/* TOP TOOLBAR */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <SearchInput placeholder="Search by name, reg no or course…" value={search} onChange={(e) => setSearch(e.target.value)} />

        <div className="flex flex-wrap items-center gap-2">
          <Button icon={ICONS.plus} onClick={handleAdd}>
            Add EMI
          </Button>
          <Button variant="outline" icon={ICONS.download}>
            Export
          </Button>
        </div>
      </div>

      {/* TABLE */}
      {loading ? (
        <p className="text-sm text-gray-500">Loading fee records...</p>
      ) : errorMessage ? (
        <div className="space-y-2">
          <p className="text-sm text-red-500">{errorMessage}</p>
          <Button onClick={fetchFees}>Retry</Button>
        </div>
      ) : (
        <DataTable columns={columns} data={rows} rowKey="_id" scroll />
      )}

      {/* ===================================== */}
      {/* VIEW FEE STRUCTURE MODAL (read only) */}
      {/* ===================================== */}
      <Modal
        isOpen={!!viewed}
        onClose={() => setViewId(null)}
        title={viewed ? `Fee Structure — ${viewed.name}` : "Fee Structure"}
        onSave={() => setViewId(null)}
        onDiscard={() => setViewId(null)}
        saveText="Done"
        discardText="Close"
        size="max-w-4xl"
      >
        {viewed && (
          <div className="space-y-4">
            <section className="border border-gray-200 rounded-lg p-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Info label="Student" value={viewed.name} />
                <Info label="Registration No." value={viewed.regNo} />
                <Info label="Contact No." value={viewed.phone} />
                <Info label="Course" value={viewed.course} />
                <Info label="Total Fees" value={fmt(viewed.total)} />
                <Info label={`Discount (${viewed.discountPercent}%)`} value={viewed.discount > 0 ? fmt(viewed.discount) : "—"} />
              </div>
            </section>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Stat label="Final Amount" value={fmt(viewed.final)} />
              <Stat label={`Paid (${viewedSummary.paidCount}/${viewed.emis.length} EMIs)`} value={fmt(viewedSummary.paid)} color={GREEN.text} />
              <Stat label="Dues" value={viewedSummary.dues > 0 ? fmt(viewedSummary.dues) : "Cleared"} color={viewedSummary.dues > 0 ? YELLOW.text : GREEN.text} />
            </div>

            <section className="border border-gray-200 rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-200">
                <h3 className="text-sm font-semibold text-gray-800">EMI Schedule</h3>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 text-xs font-medium text-gray-500">
                    <tr>
                      <th className="text-left px-4 py-2 w-16">S.No</th>
                      <th className="text-left px-4 py-2">EMI Month</th>
                      <th className="text-right px-4 py-2">Amount</th>
                      <th className="text-left px-4 py-2">Payment Date</th>
                      <th className="text-left px-4 py-2">Receipt No.</th>
                      <th className="text-left px-4 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {viewed.emis.map((e, i) => (
                      <tr key={e._id || i} className="border-t border-gray-100">
                        <td className="px-4 py-3 text-gray-500">{i + 1}</td>
                        <td className="px-4 py-3 font-medium text-gray-800 whitespace-nowrap">{monthText(e.month)}</td>
                        <td className="px-4 py-3 text-right font-medium text-gray-800">{fmt(e.amount)}</td>
                        <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{isPaid(e) ? formatDate(e.paidDate) : "—"}</td>
                        <td className="px-4 py-3 text-xs font-mono text-gray-600">{isPaid(e) && e.receiptNo ? e.receiptNo : "—"}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Pill tone={isPaid(e) ? GREEN : YELLOW}>{isPaid(e) ? "Paid" : "Pending"}</Pill>
                          {isOverdue(e) && <span className="ml-2 text-xs text-red-500">Overdue</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </Modal>

      {/* ===================================== */}
      {/* ADD / EDIT EMI MODAL */}
      {/* ===================================== */}
      <Modal
        isOpen={isOpen}
        onClose={resetModal}
        title={isEditing ? "Edit EMI Plan" : "Add EMI Plan"}
        onSave={handleSave}
        onDiscard={resetModal}
        saveText={saving ? "Saving..." : isEditing ? "Update EMI Plan" : "Save EMI Plan"}
        discardText="Discard"
        size="max-w-5xl"
      >
        <div className="space-y-4">
          {/* STUDENT */}
          <section className="border border-gray-200 rounded-lg p-4 space-y-3">
            <h3 className="text-sm font-semibold text-gray-800">Student Details</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {isEditing ? (
                <InputField label="Student" name="studentName" value={form.studentName} onChange={() => {}} disabled />
              ) : (
                <SelectField
                  label="Student"
                  name="studentId"
                  value={form.studentId}
                  onChange={handleStudent}
                  placeholder={studentOptions.length === 0 ? "All students have a plan" : "Select student"}
                  required
                  error={errors.studentId}
                  options={studentOptions}
                />
              )}
              <InputField label="Registration No." name="regNo" value={form.regNo} onChange={() => {}} placeholder="Auto-filled" disabled />
              <InputField label="Contact No." name="phone" value={form.phone} onChange={() => {}} placeholder="Auto-filled" disabled />
            </div>
          </section>

          {/* COURSE + DISCOUNT */}
          <section className="border border-gray-200 rounded-lg p-4 space-y-3">
            <h3 className="text-sm font-semibold text-gray-800">Course & Discount</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <SelectField
                label="Course Name"
                name="courseId"
                value={form.courseId}
                onChange={handleCourse}
                placeholder="Select course"
                required
                error={errors.courseId}
                options={courseOptions}
              />
              <InputField label="Course Fees" name="courseFee" value={form.courseFee ? fmt(form.courseFee) : ""} onChange={() => {}} placeholder="Auto-filled" disabled />
              <InputField label="Discount (%)" name="discountPercent" type="number" value={form.discountPercent} onChange={handleDiscount} placeholder="0" />

              <InputField label="Discount Amount" name="discountAmount" value={calc.fee ? fmt(calc.discountAmount) : ""} onChange={() => {}} placeholder="Auto-calculated" disabled />
              <InputField label="Amount After Discount" name="finalAmount" value={calc.fee ? fmt(calc.finalAmount) : ""} onChange={() => {}} placeholder="Auto-calculated" disabled />
              <InputField label="Total EMIs" name="emiCount" value={emiRows.length ? String(emiRows.length) : ""} onChange={() => {}} placeholder="0" disabled />
            </div>
          </section>

          {/* EMI PLAN */}
          <section className="border border-gray-200 rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-gray-800">EMI Plan</h3>
              <div className="flex items-center gap-2">
                {isEditing && emiRows.length > 1 && calc.finalAmount > 0 && (
                  <button type="button" onClick={splitEqually} className="text-sm text-gray-600 hover:underline">
                    Split equally
                  </button>
                )}
                <button
                  type="button"
                  onClick={addEmi}
                  className="inline-flex items-center gap-1 text-sm font-medium text-purple-600 hover:bg-purple-50 rounded-md px-2 py-1 transition"
                >
                  <FiPlus size={16} /> EMI Month
                </button>
              </div>
            </div>

            {emiRows.length === 0 ? (
              <p className="text-sm text-gray-500">Click “+ EMI Month” to add the first installment.</p>
            ) : (
              <div className="space-y-3">
                <div className="overflow-x-auto">
                  <div className={`space-y-3 ${isEditing ? "min-w-[820px]" : ""}`}>
                    {/* header */}
                    <div
                      className="grid gap-3 text-xs font-medium text-gray-500 px-1"
                      style={{ gridTemplateColumns: isEditing ? "3rem 1.3fr 1fr 1fr 1.2fr 1.2fr 2.5rem" : "4rem 1fr 1fr 2.5rem" }}
                    >
                      <span>S.No</span>
                      <span>EMI Month</span>
                      <span>Amount</span>
                      {isEditing && (
                        <>
                          <span>Status</span>
                          <span>Receipt No.</span>
                          <span>Payment Date</span>
                        </>
                      )}
                      <span />
                    </div>

                    {emiRows.map((r, i) => {
                      const paid = r.status === "paid";
                      return (
                        <div
                          key={r.key}
                          className="grid gap-3 items-center"
                          style={{ gridTemplateColumns: isEditing ? "3rem 1.3fr 1fr 1fr 1.2fr 1.2fr 2.5rem" : "4rem 1fr 1fr 2.5rem" }}
                        >
                          <span className="text-sm font-medium text-gray-700 bg-gray-50 rounded-md py-2 text-center">{i + 1}</span>
                          <SelectField name={`month-${r.key}`} value={r.month} onChange={(e) => changeEmi(r.key, "month", e.target.value)} placeholder="Select month" options={optionsFor(r.month)} />
                          <InputField
                            name={`amount-${r.key}`}
                            type="number"
                            value={r.amount}
                            onChange={(e) => changeEmi(r.key, "amount", e.target.value)}
                            placeholder={!isEditing && i > 0 ? "Auto" : "Amount"}
                          />

                          {isEditing && (
                            <>
                              <SelectField name={`status-${r.key}`} value={r.status} onChange={(e) => changeEmi(r.key, "status", e.target.value)} options={statusOptions} />
                              <InputField
                                name={`receipt-${r.key}`}
                                value={r.receiptNo}
                                onChange={(e) => changeEmi(r.key, "receiptNo", e.target.value)}
                                placeholder={paid ? "Receipt no." : "—"}
                                disabled={!paid}
                              />
                              <InputField
                                name={`date-${r.key}`}
                                type="date"
                                value={r.paidDate}
                                onChange={(e) => changeEmi(r.key, "paidDate", e.target.value)}
                                disabled={!paid}
                              />
                            </>
                          )}

                          <button type="button" onClick={() => removeEmi(r.key)} title="Remove EMI" className="p-2 text-red-500 hover:bg-red-50 rounded-md transition">
                            <FiTrash2 size={17} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* summary */}
                <div className="flex flex-wrap justify-between gap-2 text-sm bg-gray-50 rounded-md px-3 py-2">
                  <span className="text-gray-600">
                    EMI total: <span className="font-medium text-gray-800">{fmt(emiTotal)}</span>
                    {isEditing && (
                      <span className="ml-3">
                        Paid: <span className="font-medium" style={{ color: GREEN.text }}>{fmt(paidTotal)}</span>
                      </span>
                    )}
                  </span>
                  <span className="font-medium" style={{ color: remaining === 0 ? GREEN.text : "#DC2626" }}>
                    {remaining === 0
                      ? "Fully allocated"
                      : remaining > 0
                        ? `${fmt(remaining)} left to allocate`
                        : `${fmt(Math.abs(remaining))} over the final amount`}
                  </span>
                </div>
              </div>
            )}

            {!isEditing && emiRows.length > 0 && (
              <p className="text-xs text-gray-500">
                Enter the first EMI amount manually. The remaining fees are split equally across the other months automatically. You can edit any EMI amount; the rest will adjust. Clear an amount to make it automatic again.
              </p>
            )}

            {errors.emi && <p className="text-sm text-red-500">{errors.emi}</p>}
          </section>
        </div>
      </Modal>
    </div>
  );
}

// ==========================================
// SMALL PRESENTATION HELPERS
// ==========================================
function Info({ label, value }) {
  return (
    <div>
      <div className="text-xs text-gray-500">{label}</div>
      <div className="text-sm font-medium text-gray-800">{value}</div>
    </div>
  );
}

function Stat({ label, value, color }) {
  return (
    <div className="border border-gray-200 rounded-lg px-4 py-3">
      <div className="text-xs text-gray-500">{label}</div>
      <div className="text-lg font-semibold" style={{ color: color || "#1F2937" }}>
        {value}
      </div>
    </div>
  );
}
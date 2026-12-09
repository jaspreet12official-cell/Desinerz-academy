import { useState, useEffect, useCallback } from "react";

import { Button, SearchInput, DataTable } from "../../components/ui";

import { FiEye, FiEdit2, FiTrash2, FiFileText, FiX, FiCamera } from "react-icons/fi";

import {
  getStudents,
  getStudentById,
  createStudent,
  updateStudent,
  deleteStudent,
} from "../../services/studentService";

import { getCourses } from "../../services/courseServices.js";
import { getFees } from "../../services/feeServices.js";
import { fmt } from "../../utils/format";

// ==========================================
// PHOTO HELPER: JPG / PNG / WEBP / HEIC -> chhota JPEG (~70KB)
// HEIC ke liye: npm install heic2any
// ==========================================
const PHOTO_ACCEPT = ".jpg,.jpeg,.png,.webp,.heic,.heif,image/jpeg,image/png,image/webp,image/heic,image/heif";
const MAX_INPUT_MB = 15;
const MAX_SIDE = 480;
const TARGET_BYTES = 70 * 1024;

const isHeic = (file) => /hei[cf]/i.test(file.type || "") || /\.(heic|heif)$/i.test(file.name || "");
const canvasToBlob = (canvas, quality) => new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
const blobToDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read image"));
    reader.readAsDataURL(blob);
  });

async function prepareStudentPhoto(file) {
  if (!file) throw new Error("No file selected");
  const okType = /^image\/(jpe?g|png|webp)$/i.test(file.type || "") || isHeic(file);
  if (!okType) throw new Error("Only JPG, PNG, WEBP or HEIC images are allowed");
  if (file.size > MAX_INPUT_MB * 1024 * 1024) throw new Error(`Image must be under ${MAX_INPUT_MB} MB`);

  let source = file;
  if (isHeic(file)) {
    try {
      const { default: heic2any } = await import("heic2any");
      const out = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.8 });
      source = Array.isArray(out) ? out[0] : out;
    } catch {
      throw new Error("Could not read this HEIC image. Please try a JPG.");
    }
  }

  let bitmap;
  try {
    bitmap = await createImageBitmap(source);
  } catch {
    throw new Error("This image could not be opened");
  }

  let scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  let blob = null;

  for (let attempt = 0; attempt < 4; attempt++) {
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bitmap, 0, 0, w, h);

    for (const q of [0.85, 0.75, 0.65, 0.55, 0.45]) {
      blob = await canvasToBlob(canvas, q);
      if (blob && blob.size <= TARGET_BYTES) break;
    }
    if (blob && blob.size <= TARGET_BYTES) break;
    scale *= 0.8;
  }

  bitmap.close?.();
  if (!blob) throw new Error("Could not process image");
  const dataUrl = await blobToDataUrl(blob);
  return { dataUrl, sizeKB: Math.round(blob.size / 1024) };
}

// ==========================================
// FEE HELPERS (fee modal ke liye)
// ==========================================
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthText = (v) => {
  if (!v) return "";
  const [y, m] = v.split("-");
  return `${MONTH_NAMES[Number(m) - 1]} ${y}`;
};
const currentMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

const YELLOW = { bg: "#FEF9C3", text: "#854D0E" };
const GREEN = { bg: "#DCFCE7", text: "#15803D" };

// backend ke alag field names ho to bhi chale
const normalizeFee = (r) => {
  const total = Number(r.total ?? r.courseFee ?? r.fee ?? 0) || 0;
  const discount = Number(r.discount ?? r.discountAmount ?? 0) || 0;
  const final = Number(r.final ?? r.finalAmount ?? total - discount) || 0;
  return {
    ...r,
    studentId: r.studentId && typeof r.studentId === "object" ? r.studentId._id : r.studentId,
    course: typeof r.course === "object" ? r.course?.name || "" : r.course || "",
    total,
    discount,
    final,
    discountPercent: r.discountPercent ?? 0,
    emis: (r.emis || []).map((e) => ({ ...e, amount: Number(e.amount) || 0 })),
  };
};

function Pill({ tone, children }) {
  return (
    <span
      className="inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium"
      style={{ background: tone.bg, color: tone.text }}
    >
      {children}
    </span>
  );
}

function Stat({ label, value, color }) {
  return (
    <div className="rounded-lg border border-gray-200 px-4 py-3">
      <div className="text-xs text-gray-500">{label}</div>
      <div className="text-base font-semibold" style={{ color: color || "#1F2937" }}>
        {value}
      </div>
    </div>
  );
}

const statusTabs = [
  { label: "Active", value: "Active" },
  { label: "Pending", value: "Pending" },
  { label: "Inactive", value: "Inactive" },
];

const initialForm = {
  registrationNo: "",
  name: "",
  email: "",
  phone: "",
  parentName: "",
  parentContact: "",
  aadhaarNo: "",
  courseId: "",
  enrollmentDate: "",
  status: "Active",
  photo: "",
  motherName: "",
  fatherOccupation: "",
  dateOfBirth: "",
  gender: "",
  maritalStatus: "",
  bloodGroup: "",
  education: "",
  address: "",
  admissionDate: "",
};

const GENDER_OPTIONS = ["Male", "Female", "Other"];
const MARITAL_OPTIONS = ["Single", "Married", "Divorced", "Widowed"];
const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const getStatusClass = (status) => {
  switch (status) {
    case "Active":
      return "bg-green-50 text-green-700";
    case "Pending":
      return "bg-amber-50 text-amber-700";
    default:
      return "bg-gray-100 text-gray-600";
  }
};

const getInitials = (name = "") =>
  name
    .trim()
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");

const formatDate = (date) => {
  if (!date) return "";
  const parsedDate = new Date(date);
  if (Number.isNaN(parsedDate.getTime())) return "";
  return parsedDate.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

const formatDateForInput = (date) => {
  if (!date) return "";
  const parsedDate = new Date(date);
  if (Number.isNaN(parsedDate.getTime())) return "";
  return parsedDate.toISOString().split("T")[0];
};

// photo ho to photo, warna initials
function Avatar({ photo, name, size = 36 }) {
  const style = { width: size, height: size };
  if (photo) {
    return (
      <img
        src={photo}
        alt={name}
        style={style}
        className="shrink-0 rounded-full border border-gray-200 object-cover"
      />
    );
  }
  return (
    <div
      style={{ ...style, fontSize: size * 0.38 }}
      className="flex shrink-0 items-center justify-center rounded-full bg-violet-100 font-semibold text-violet-700"
    >
      {getInitials(name)}
    </div>
  );
}

function Field({ label, className = "", children }) {
  return (
    <div className={className}>
      <label className="mb-1.5 block text-sm font-medium text-gray-700">{label}</label>
      {children}
    </div>
  );
}

function Section({ title, children }) {
  return (
    <section className="space-y-3">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">{title}</h4>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

export default function EnrollmentPage() {
  const [students, setStudents] = useState([]);
  const [courses, setCourses] = useState([]);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [activeTab, setActiveTab] = useState("Active");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [counts, setCounts] = useState({ Active: 0, Pending: 0, Inactive: 0 });

  const [modalMode, setModalMode] = useState("");
  const [selectedStudent, setSelectedStudent] = useState(null);

  const [formData, setFormData] = useState(initialForm);

  // fee modal state
  const [feeRecord, setFeeRecord] = useState(null);
  const [feeLoading, setFeeLoading] = useState(false);
  const [feeError, setFeeError] = useState("");

  // photo upload state
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [photoInfo, setPhotoInfo] = useState("");

  // ==========================================
  // LOAD COURSES
  // ==========================================
  const loadCourses = useCallback(async () => {
    try {
      const response = await getCourses();
      setCourses(response.courses || []);
    } catch (error) {
      console.error("Courses loading error:", error);
    }
  }, []);

  // ==========================================
  // LOAD STATUS COUNTS (sirf start par aur save/delete ke baad)
  // ==========================================
  const loadCounts = useCallback(async () => {
    try {
      const [active, pending, inactive] = await Promise.all([
        getStudents({ status: "Active" }),
        getStudents({ status: "Pending" }),
        getStudents({ status: "Inactive" }),
      ]);

      setCounts({
        Active: active.count || 0,
        Pending: pending.count || 0,
        Inactive: inactive.count || 0,
      });
    } catch (error) {
      console.error("Counts loading error:", error);
    }
  }, []);

  // ==========================================
  // LOAD STUDENTS (tab + search)
  // ==========================================
  const loadStudents = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await getStudents({ status: activeTab, search: debouncedSearch });
      setStudents(response.students || []);
    } catch (error) {
      setError(error.response?.data?.message || "Unable to load students");
    } finally {
      setLoading(false);
    }
  }, [activeTab, debouncedSearch]);

  // search type karne ke 300ms baad hi API call
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    loadCourses();
    loadCounts();
  }, [loadCourses, loadCounts]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  // ==========================================
  // MODAL HANDLERS
  // ==========================================
  const resetPhotoState = () => {
    setPhotoBusy(false);
    setPhotoError("");
    setPhotoInfo("");
  };

  const closeModal = () => {
    setModalMode("");
    setSelectedStudent(null);
    setFormData(initialForm);
    setError("");
    setFeeRecord(null);
    setFeeError("");
    resetPhotoState();
  };

  const openCreateModal = () => {
    setSelectedStudent(null);
    setFormData(initialForm);
    setError("");
    resetPhotoState();
    setModalMode("create");
  };

  // VIEW STUDENT
  const openViewModal = async (student) => {
    try {
      setError("");
      const response = await getStudentById(student._id);
      setSelectedStudent(response.student);
      setModalMode("view");
    } catch (error) {
      setError(error.response?.data?.message || "Unable to load student details");
    }
  };

  // EDIT STUDENT
  const openEditModal = async (student) => {
    try {
      setError("");
      resetPhotoState();

      const response = await getStudentById(student._id);
      const data = response.student;

      setSelectedStudent(data);

      setFormData({
        registrationNo: data.registrationNo || "",
        name: data.name || "",
        email: data.email || "",
        phone: data.phone || "",
        parentName: data.parentName || "",
        parentContact: data.parentContact || "",
        aadhaarNo: data.aadhaarNo || "",
        courseId: data.courseId?._id || data.courseId || "",
        enrollmentDate: formatDateForInput(data.enrollmentDate),
        status: data.status || "Active",
        photo: data.photo || "",
        motherName: data.motherName || "",
        fatherOccupation: data.fatherOccupation || "",
        dateOfBirth: formatDateForInput(data.dateOfBirth),
        gender: data.gender || "",
        maritalStatus: data.maritalStatus || "",
        bloodGroup: data.bloodGroup || "",
        education: data.education || "",
        address: data.address || "",
        admissionDate: formatDateForInput(data.admissionDate),
      });

      setModalMode("edit");
    } catch (error) {
      setError(error.response?.data?.message || "Unable to load student for editing");
    }
  };

  // FEE STRUCTURE (is student ka EMI plan)
  const openFeeModal = async (student) => {
    setSelectedStudent(student);
    setFeeRecord(null);
    setFeeError("");
    setError("");
    setFeeLoading(true);
    setModalMode("fee");

    try {
      const res = await getFees();
      const found = (res.fees || [])
        .map(normalizeFee)
        .find((r) => String(r.studentId) === String(student._id));
      setFeeRecord(found || null);
    } catch (err) {
      setFeeError(err.response?.data?.message || "Unable to load fee details");
    } finally {
      setFeeLoading(false);
    }
  };

  // DELETE STUDENT
  const openDeleteModal = (student) => {
    setSelectedStudent(student);
    setError("");
    setModalMode("delete");
  };

  // ==========================================
  // FORM HANDLERS
  // ==========================================
  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((previous) => ({ ...previous, [name]: value }));
  };

  // PHOTO: JPG / PNG / WEBP / HEIC -> chhota JPEG (~70KB)
  const handlePhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // same file dobara choose karne ke liye
    if (!file) return;

    try {
      setPhotoBusy(true);
      setPhotoError("");
      setPhotoInfo("");
      const { dataUrl, sizeKB } = await prepareStudentPhoto(file);
      setFormData((previous) => ({ ...previous, photo: dataUrl }));
      setPhotoInfo(`Photo ready (${sizeKB} KB)`);
    } catch (err) {
      setPhotoError(err.message || "Could not process image");
    } finally {
      setPhotoBusy(false);
    }
  };

  const removePhoto = () => {
    setFormData((previous) => ({ ...previous, photo: "" }));
    setPhotoInfo("");
    setPhotoError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (photoBusy) return;

    try {
      setSaving(true);
      setError("");

      // khali dates ("") ko backend khud handle karta hai
      const payload = { ...formData };

      let saved;

      if (modalMode === "create") {
        saved = await createStudent(payload);
      }

      if (modalMode === "edit") {
        saved = await updateStudent(selectedStudent._id, payload);
      }

      // photo bheji thi par server ne store nahi ki
      const photoLost = payload.photo && saved?.student && !saved.student.photo;

      closeModal();
      await Promise.all([loadStudents(), loadCounts()]);

      if (photoLost) {
        alert("Student saved, but the photo was NOT stored by the server. Check the backend Student schema (photo field) and express.json limit.");
      }
    } catch (error) {
      setError(error.response?.data?.message || "Unable to save student");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    try {
      setSaving(true);
      setError("");
      await deleteStudent(selectedStudent._id);
      closeModal();
      await Promise.all([loadStudents(), loadCounts()]);
    } catch (error) {
      setError(error.response?.data?.message || "Unable to delete student");
    } finally {
      setSaving(false);
    }
  };

  // ==========================================
  // TABLE COLUMNS
  // ==========================================
  const columns = [
    {
      key: "registrationNo",
      header: "Reg No.",
      cellClass: "text-xs font-mono text-gray-500",
    },

    {
      key: "name",
      header: "Student",
      render: (student) => (
        <div>
          <p className="text-sm font-medium text-gray-800">{student.name}</p>
          <p className="text-xs text-gray-500">{student.phone}</p>
        </div>
      ),
    },

    {
      key: "courseId",
      header: "Course",
      render: (student) => <span className="text-sm text-gray-600">{student.courseId?.name || "—"}</span>,
    },

    {
      key: "enrollmentDate",
      header: "Enrollment Date",
      render: (student) => (
        <span className="text-sm text-gray-500">{formatDate(student.enrollmentDate) || "—"}</span>
      ),
    },

    {
      key: "status",
      header: "Status",
      render: (student) => (
        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${getStatusClass(student.status)}`}>
          {student.status}
        </span>
      ),
    },

    {
      key: "feeStructure",
      header: "Fee Structure",
      render: (student) => (
        <button
          type="button"
          onClick={() => openFeeModal(student)}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-violet-700 hover:text-violet-900"
        >
          <FiFileText size={15} />
          View Fee
        </button>
      ),
    },

    {
      key: "actions",
      header: "Actions",
      render: (student) => (
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="View Student"
            onClick={() => openViewModal(student)}
            className="rounded-md p-2 text-gray-500 hover:bg-violet-50 hover:text-violet-700"
          >
            <FiEye size={17} />
          </button>

          <button
            type="button"
            title="Edit Student"
            onClick={() => openEditModal(student)}
            className="rounded-md p-2 text-gray-500 hover:bg-blue-50 hover:text-blue-700"
          >
            <FiEdit2 size={17} />
          </button>

          <button
            type="button"
            title="Delete Student"
            onClick={() => openDeleteModal(student)}
            className="rounded-md p-2 text-gray-500 hover:bg-red-50 hover:text-red-600"
          >
            <FiTrash2 size={17} />
          </button>
        </div>
      ),
    },
  ];

  const inputClass =
    "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-violet-500";
  const labelClass = "mb-1.5 block text-sm font-medium text-gray-700";

  // ==========================================
  // RENDER
  // ==========================================
  return (
    <div className="max-w-6xl space-y-4">
      {/* TOP TOOLBAR */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SearchInput
          placeholder="Search by name, contact or reg no..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <Button icon="plus" onClick={openCreateModal}>
          Add Student
        </Button>
      </div>

      {/* STATUS TABS */}
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-200">
        {statusTabs.map((tab) => {
          const isActive = activeTab === tab.value;

          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => setActiveTab(tab.value)}
              className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition ${
                isActive
                  ? "border-violet-600 text-violet-700"
                  : "border-transparent text-gray-500 hover:text-gray-800"
              }`}
            >
              {tab.label}

              <span
                className={`rounded-full px-2 py-0.5 text-xs ${
                  isActive ? "bg-violet-100 text-violet-700" : "bg-gray-100 text-gray-500"
                }`}
              >
                {counts[tab.value]}
              </span>
            </button>
          );
        })}
      </div>

      {/* ERROR */}
      {error && !modalMode && (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      {/* STUDENT TABLE */}
      {loading ? (
        <div className="rounded-lg border border-gray-200 bg-white p-10 text-center text-sm text-gray-500">
          Loading students...
        </div>
      ) : students.length === 0 ? (
        <div className="rounded-lg border border-gray-200 bg-white p-10 text-center">
          <p className="text-sm font-medium text-gray-700">No students found</p>
          <p className="mt-1 text-xs text-gray-500">Try another search or select a different status.</p>
        </div>
      ) : (
        <DataTable columns={columns} data={students} rowKey="_id" />
      )}

      {/* ======================================
          STUDENT MODAL
      ====================================== */}
      {modalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={closeModal}
        >
          <div
            className={`flex max-h-[92vh] w-full flex-col overflow-hidden rounded-xl bg-white shadow-xl ${["view", "fee", "create", "edit"].includes(modalMode) ? "max-w-3xl" : "max-w-2xl"}`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* MODAL HEADER */}
            <div className="flex shrink-0 items-center justify-between border-b border-gray-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold text-gray-800">
                  {modalMode === "create" && "Add Student"}
                  {modalMode === "view" && "Student Details"}
                  {modalMode === "edit" && "Edit Student"}
                  {modalMode === "delete" && "Delete Student"}
                  {modalMode === "fee" && "Fee Structure"}
                </h2>

                <p className="mt-1 text-sm text-gray-500">
                  {modalMode === "view" && "Student information (read-only)"}
                  {modalMode === "edit" && "Update student information"}
                  {modalMode === "create" && "Enter student information"}
                  {modalMode === "delete" && "Confirm student deletion"}
                  {modalMode === "fee" && selectedStudent && `${selectedStudent.name} (${selectedStudent.registrationNo || "—"})`}
                </p>
              </div>

              <button
                type="button"
                onClick={closeModal}
                className="rounded-md p-2 text-gray-500 hover:bg-gray-100"
                aria-label="Close modal"
              >
                <FiX size={20} />
              </button>
            </div>

            {/* MODAL ERROR */}
            {error && (
              <div className="mx-6 mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
            )}

            {/* VIEW MODAL */}
            {modalMode === "view" && selectedStudent && (
              <>
                <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
                  <div className="mb-5 flex items-center gap-3">
                    <Avatar photo={selectedStudent.photo} name={selectedStudent.name} size={64} />

                    <div>
                      <h3 className="font-semibold text-gray-800">{selectedStudent.name}</h3>
                      <p className="text-sm text-gray-500">{selectedStudent.registrationNo}</p>
                    </div>

                    <span
                      className={`ml-auto rounded-full px-3 py-1 text-xs font-medium ${getStatusClass(
                        selectedStudent.status
                      )}`}
                    >
                      {selectedStudent.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {[
                      // [label, value, fullWidth, optional]  (optional + khali = dikhega hi nahi)
                      ["Registration Number", selectedStudent.registrationNo],
                      ["Student Name", selectedStudent.name],
                      ["Date of Birth", formatDate(selectedStudent.dateOfBirth), false, true],
                      ["Gender", selectedStudent.gender, false, true],
                      ["Blood Group", selectedStudent.bloodGroup, false, true],
                      ["Marital Status", selectedStudent.maritalStatus, false, true],
                      ["Education", selectedStudent.education, false, true],
                      ["Email", selectedStudent.email, false, true],
                      ["Contact Number", selectedStudent.phone],
                      ["Father / Guardian Name", selectedStudent.parentName],
                      ["Mother Name", selectedStudent.motherName, false, true],
                      ["Father Occupation", selectedStudent.fatherOccupation, false, true],
                      ["Parent Contact", selectedStudent.parentContact],
                      ["Aadhaar Number", selectedStudent.aadhaarNo],
                      ["Course", selectedStudent.courseId?.name],
                      ["Enrollment Date", formatDate(selectedStudent.enrollmentDate)],
                      ["Date of Admission", formatDate(selectedStudent.admissionDate), false, true],
                      ["Address", selectedStudent.address, true, true],
                    ]
                      .filter(([, value, , optional]) => !optional || value)
                      .map(([label, value, full]) => (
                      <div
                        key={label}
                        className={`rounded-lg border border-gray-100 bg-gray-50 p-3 ${full ? "sm:col-span-3" : ""}`}
                      >
                        <p className="mb-1 text-xs text-gray-500">{label}</p>
                        <p className="break-words text-sm font-medium text-gray-800">{value || "—"}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end gap-2 border-t border-gray-200 px-6 py-4">
                  <button
                    type="button"
                    onClick={() => openFeeModal(selectedStudent)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 px-4 py-2 text-sm font-medium text-violet-700 hover:bg-violet-50"
                  >
                    <FiFileText size={15} />
                    View Fee
                  </button>

                  <button
                    type="button"
                    onClick={closeModal}
                    className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    Close
                  </button>
                </div>
              </>
            )}

            {/* CREATE / EDIT MODAL */}
            {(modalMode === "create" || modalMode === "edit") && (
              <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
                <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
                  {/* PHOTO */}
                  <div className="mb-5 flex items-center gap-4">
                    <Avatar photo={formData.photo} name={formData.name} size={80} />

                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <label
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 ${
                            photoBusy ? "pointer-events-none opacity-60" : ""
                          }`}
                        >
                          <FiCamera size={15} />
                          {photoBusy ? "Processing..." : formData.photo ? "Change Photo" : "Upload Photo"}
                          <input
                            type="file"
                            accept={PHOTO_ACCEPT}
                            onChange={handlePhoto}
                            disabled={photoBusy}
                            className="hidden"
                          />
                        </label>

                        {formData.photo && !photoBusy && (
                          <button
                            type="button"
                            onClick={removePhoto}
                            className="text-sm font-medium text-red-500 hover:underline"
                          >
                            Remove
                          </button>
                        )}
                      </div>

                      <p className="text-xs text-gray-500">
                        JPG, PNG or HEIC. The photo is automatically resized to a small size.
                      </p>
                      {photoInfo && <p className="text-xs text-green-600">{photoInfo}</p>}
                      {photoError && <p className="text-xs text-red-600">{photoError}</p>}
                    </div>
                  </div>

                  <div className="space-y-6">
                    <Section title="Student Details">
                      <Field label="Registration Number *">
                        <input name="registrationNo" value={formData.registrationNo} 
                        onChange={handleChange}
                        // required 
                        className={inputClass} placeholder="Enter registration number" />
                      </Field>
                      <Field label="Student Name *">
                        <input name="name" value={formData.name} onChange={handleChange} required className={inputClass} placeholder="Enter student name" />
                      </Field>
                      <Field label="Date of Birth">
                        <input type="date" name="dateOfBirth" value={formData.dateOfBirth} onChange={handleChange} max={formatDateForInput(new Date())} className={inputClass} />
                      </Field>
                      <Field label="Gender">
                        <select name="gender" value={formData.gender} onChange={handleChange} className={`${inputClass} bg-white`}>
                          <option value="">Select Gender</option>
                          {GENDER_OPTIONS.map((g) => (
                            <option key={g} value={g}>{g}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Blood Group">
                        <select name="bloodGroup" value={formData.bloodGroup} onChange={handleChange} className={`${inputClass} bg-white`}>
                          <option value="">Select Blood Group</option>
                          {BLOOD_GROUPS.map((g) => (
                            <option key={g} value={g}>{g}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Marital Status">
                        <select name="maritalStatus" value={formData.maritalStatus} onChange={handleChange} className={`${inputClass} bg-white`}>
                          <option value="">Select Marital Status</option>
                          {MARITAL_OPTIONS.map((m) => (
                            <option key={m} value={m}>{m}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Education">
                        <input name="education" value={formData.education} onChange={handleChange} className={inputClass} placeholder="e.g. 12th, B.A., B.Tech" />
                      </Field>
                      <Field label="Email">
                        <input type="email" name="email" value={formData.email} onChange={handleChange} className={inputClass} placeholder="Enter email" />
                      </Field>
                      <Field label="Contact Number *">
                        <input type="tel" name="phone" value={formData.phone} onChange={handleChange} required className={inputClass} placeholder="Enter contact number" />
                      </Field>
                      <Field label="Aadhaar Number *">
                        <input type="text" name="aadhaarNo" 
                        value={formData.aadhaarNo} onChange={handleChange}
                        // required 
                      maxLength={12} pattern="[0-9]{12}" className={inputClass} placeholder="12-digit Aadhaar number" />
                      </Field>
                      <Field label="Address" className="sm:col-span-2">
                        <textarea name="address" value={formData.address} onChange={handleChange} rows={2} className={inputClass} placeholder="Enter full address" />
                      </Field>
                    </Section>

                    <Section title="Parent Details">
                      <Field label="Father / Guardian Name *">
                        <input name="parentName" value={formData.parentName} onChange={handleChange} required className={inputClass} placeholder="Enter father / guardian name" />
                      </Field>
                      <Field label="Mother Name">
                        <input name="motherName" value={formData.motherName} onChange={handleChange} className={inputClass} placeholder="Enter mother name" />
                      </Field>
                      <Field label="Father Occupation">
                        <input name="fatherOccupation" value={formData.fatherOccupation} onChange={handleChange} className={inputClass} placeholder="Enter father occupation" />
                      </Field>
                      <Field label="Parent Contact *">
                        <input type="tel" name="parentContact" value={formData.parentContact} onChange={handleChange} required className={inputClass} placeholder="Enter parent contact" />
                      </Field>
                    </Section>

                    <Section title="Course & Admission">
                      <Field label="Course *">
                        <select name="courseId" value={formData.courseId} onChange={handleChange} required className={`${inputClass} bg-white`}>
                          <option value="">Select Course</option>
                          {courses.map((course) => (
                            <option key={course._id} value={course._id}>{course.name}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Status *">
                        <select name="status" value={formData.status} onChange={handleChange} required className={`${inputClass} bg-white`}>
                          <option value="Active">Active</option>
                          <option value="Pending">Pending</option>
                          <option value="Inactive">Inactive</option>
                        </select>
                      </Field>
                      <Field label="Enrollment Date">
                        <input type="date" name="enrollmentDate" value={formData.enrollmentDate} onChange={handleChange} className={inputClass} />
                      </Field>
                      <Field label="Date of Admission">
                        <input type="date" name="admissionDate" value={formData.admissionDate} onChange={handleChange} className={inputClass} />
                      </Field>
                    </Section>
                  </div>
                </div>

                {/* FORM FOOTER */}
                <div className="flex justify-end gap-2 border-t border-gray-200 px-6 py-4">
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={saving}
                    className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    Discard
                  </button>

                  <button
                    type="submit"
                    disabled={saving || photoBusy}
                    className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-700 disabled:opacity-50"
                  >
                    {saving ? "Saving..." : modalMode === "create" ? "Create Student" : "Save Changes"}
                  </button>
                </div>
              </form>
            )}

            {/* FEE STRUCTURE MODAL */}
            {modalMode === "fee" && (
              <>
                <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
                  {feeLoading ? (
                    <p className="py-8 text-center text-sm text-gray-500">Loading fee details...</p>
                  ) : feeError ? (
                    <p className="py-8 text-center text-sm text-red-600">{feeError}</p>
                  ) : !feeRecord ? (
                    <div className="py-8 text-center">
                      <p className="text-sm font-medium text-gray-700">No EMI plan created for this student yet</p>
                      <p className="mt-1 text-xs text-gray-500">Create one from the Fee Structure page.</p>
                    </div>
                  ) : (
                    (() => {
                      const emis = [...feeRecord.emis].sort((a, b) => a.month.localeCompare(b.month));
                      const paidEmis = emis.filter((e) => e.status === "paid");
                      const paid = paidEmis.reduce((sum, e) => sum + e.amount, 0);
                      const dues = feeRecord.final - paid;
                      const nextDue = emis.find((e) => e.status !== "paid");
                      const thisMonth = currentMonth();

                      return (
                        <div className="space-y-4">
                          <div className="flex items-center gap-3">
                            <Avatar photo={selectedStudent?.photo} name={selectedStudent?.name} size={48} />
                            <div>
                              <p className="text-sm font-semibold text-gray-800">{selectedStudent?.name}</p>
                              <p className="text-xs text-gray-500">
                                {feeRecord.course || selectedStudent?.courseId?.name || "—"}
                                {selectedStudent?.phone ? ` • ${selectedStudent.phone}` : ""}
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                            <Stat label="Total Fees" value={fmt(feeRecord.total)} />
                            <Stat
                              label={`Discount (${feeRecord.discountPercent}%)`}
                              value={feeRecord.discount > 0 ? fmt(feeRecord.discount) : "—"}
                            />
                            <Stat label="Final Amount" value={fmt(feeRecord.final)} />
                            <Stat
                              label={`Paid (${paidEmis.length}/${emis.length})`}
                              value={fmt(paid)}
                              color={GREEN.text}
                            />
                          </div>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <Stat
                              label="Dues"
                              value={dues > 0 ? fmt(dues) : "Cleared"}
                              color={dues > 0 ? YELLOW.text : GREEN.text}
                            />
                            <Stat
                              label="Next EMI"
                              value={nextDue ? `${monthText(nextDue.month)} — ${fmt(nextDue.amount)}` : "All EMIs paid"}
                              color={nextDue ? undefined : GREEN.text}
                            />
                          </div>

                          <div className="overflow-hidden rounded-lg border border-gray-200">
                            <div className="border-b border-gray-200 px-4 py-3">
                              <h3 className="text-sm font-semibold text-gray-800">EMI Structure</h3>
                            </div>
                            <div className="overflow-x-auto">
                              <table className="w-full text-sm">
                                <thead className="bg-gray-50 text-xs font-medium text-gray-500">
                                  <tr>
                                    <th className="w-14 px-4 py-2 text-left">S.No</th>
                                    <th className="px-4 py-2 text-left">EMI Month</th>
                                    <th className="px-4 py-2 text-right">Amount</th>
                                    <th className="px-4 py-2 text-left">Payment Date</th>
                                    <th className="px-4 py-2 text-left">Receipt No.</th>
                                    <th className="px-4 py-2 text-left">Status</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {emis.map((e, i) => {
                                    const isPaidEmi = e.status === "paid";
                                    const overdue = !isPaidEmi && e.month < thisMonth;
                                    return (
                                      <tr key={e._id || i} className="border-t border-gray-100">
                                        <td className="px-4 py-3 text-gray-500">{i + 1}</td>
                                        <td className="whitespace-nowrap px-4 py-3 font-medium text-gray-800">
                                          {monthText(e.month)}
                                        </td>
                                        <td className="px-4 py-3 text-right font-medium text-gray-800">{fmt(e.amount)}</td>
                                        <td className="whitespace-nowrap px-4 py-3 text-gray-600">
                                          {isPaidEmi ? formatDate(e.paidDate) || "—" : "—"}
                                        </td>
                                        <td className="px-4 py-3 font-mono text-xs text-gray-600">
                                          {isPaidEmi && e.receiptNo ? e.receiptNo : "—"}
                                        </td>
                                        <td className="whitespace-nowrap px-4 py-3">
                                          <Pill tone={isPaidEmi ? GREEN : YELLOW}>{isPaidEmi ? "Paid" : "Pending"}</Pill>
                                          {overdue && <span className="ml-2 text-xs text-red-500">Overdue</span>}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        </div>
                      );
                    })()
                  )}
                </div>

                <div className="flex justify-end border-t border-gray-200 px-6 py-4">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    Close
                  </button>
                </div>
              </>
            )}

            {/* DELETE CONFIRMATION MODAL */}
            {modalMode === "delete" && selectedStudent && (
              <>
                <div className="px-6 py-6">
                  <p className="text-sm text-gray-600">
                    Are you sure you want to delete{" "}
                    <span className="font-semibold text-gray-800">{selectedStudent.name}</span>?
                  </p>
                  <p className="mt-2 text-sm text-red-600">This action cannot be undone.</p>
                </div>

                <div className="flex justify-end gap-2 border-t border-gray-200 px-6 py-4">
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={saving}
                    className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={saving}
                    className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    {saving ? "Deleting..." : "Delete Student"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
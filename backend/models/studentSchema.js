import mongoose from "mongoose";

// khali string ("") ko undefined bana do, taaki optional unique field (email) me
// do students ka khali email "duplicate" na maana jaye
const emptyToUndefined = (value) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const studentSchema = new mongoose.Schema(
  {
    // ---------- PHOTO ----------
    photo: {
      type: String, // base64 data URL (frontend ~70KB tak chhoti karke bhejta hai)
      default: "",
      maxlength: [400000, "Photo is too large"],
    },

    // ---------- UNIQUE FIELDS ----------
    registrationNo: {
      type: String,
      //required: true,
      unique: true,
      trim: true,
    },

    email: {
      type: String,
      trim: true,
      lowercase: true,
      unique: true,
      sparse: true, // email optional hai, par ho to unique
      set: emptyToUndefined,
    },

    phone: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    parentContact: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    aadhaarNo: {
      type: String,
     // required: true,
      unique: true,
      select: false,
      trim: true,
      validate: {
        validator: (value) => /^\d{12}$/.test(value),
        message: "Aadhaar number must contain exactly 12 digits",
      },
    },

    // ---------- BASIC ----------
    name: {
      type: String,
      required: true,
      trim: true,
    },

    parentName: {
      type: String,
      required: true,
      trim: true,
    },

    // ---------- NEW FIELDS (sab optional) ----------
    motherName: { type: String, trim: true, default: "" },

    fatherOccupation: { type: String, trim: true, default: "" },

    dateOfBirth: { type: Date },

    gender: {
      type: String,
      enum: ["", "Male", "Female", "Other"],
      default: "",
    },

    maritalStatus: {
      type: String,
      enum: ["", "Single", "Married", "Divorced", "Widowed"],
      default: "",
    },

    bloodGroup: {
      type: String,
      enum: ["", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"],
      default: "",
    },

    education: { type: String, trim: true, default: "" },

    address: { type: String, trim: true, default: "" },

    admissionDate: { type: Date },

    // ---------- COURSE / STATUS ----------
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: true,
    },

    enrollmentDate: {
      type: Date,
      default: Date.now,
    },

    status: {
      type: String,
      enum: ["Active", "Pending", "Inactive"],
      default: "Active",
    },
  },
  {
    timestamps: true,
  }
);

const Student = mongoose.model("Student", studentSchema);

export default Student;
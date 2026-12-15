
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { studentLogin } from "../../services/studentAuthServices.js";

export default function StudentLogin() {
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    name: "",
    registrationNo: "",
    dob: "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));

    setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      setLoading(true);
      setError("");

      const response = await studentLogin(formData);

      if (response.success) {
        navigate("/student/profile", {
          state: {
            dashboard: response.dashboard,
          },
        });
      } else {
        setError(response.message || "Login failed.");
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to login. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-lg p-8">

        {/* Header */}
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-purple-100 text-purple-700 rounded-2xl flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
            D
          </div>

          <h1 className="text-2xl font-bold text-gray-900">
            Student Portal
          </h1>

          <p className="text-sm text-gray-500 mt-2">
            Login to access your student dashboard
          </p>
        </div>

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-5">

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Student Name
            </label>

            <input
              type="text"
              name="name"
              value={formData.name}
              onChange={handleChange}
              placeholder="Enter your full name"
              required
              className="w-full px-4 py-3 border border-gray-300 rounded-lg outline-none focus:border-purple-600 focus:ring-2 focus:ring-purple-100"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Registration Number
            </label>

            <input
              type="text"
              name="registrationNo"
              value={formData.registrationNo}
              onChange={handleChange}
              placeholder="Enter registration number"
              required
              className="w-full px-4 py-3 border border-gray-300 rounded-lg outline-none focus:border-purple-600 focus:ring-2 focus:ring-purple-100"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Date of Birth
            </label>

            <input
              type="text"
              name="dob"
              value={formData.dob}
              onChange={handleChange}
              placeholder="DDMMYYYY"
              maxLength={8}
              required
              className="w-full px-4 py-3 border border-gray-300 rounded-lg outline-none focus:border-purple-600 focus:ring-2 focus:ring-purple-100"
            />

            <p className="text-xs text-gray-400 mt-2">
              Enter your DOB in DDMMYYYY format.
            </p>
          </div>

          {/* Error Message */}
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-lg p-3">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-purple-700 hover:bg-purple-800 disabled:bg-purple-400 text-white font-semibold py-3 rounded-lg transition duration-200"
          >
            {loading ? "Please wait..." : "Login to Dashboard"}
          </button>

        </form>

        <p className="text-center text-xs text-gray-400 mt-8">
          © {new Date().getFullYear()} Designerz Academy. All rights reserved.
        </p>

      </div>
    </div>
  );
}

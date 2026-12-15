
import { Routes, Route, Navigate } from "react-router-dom";

import StudentLogin from "../pages/studentAuth/studentLogin";
import StudentProfile from "../pages/studentAuth/studentProfile";

export default function StudentRoutes() {
  return (
    <Routes>
      {/* Default Student Route */}
      <Route
        path="/"
        element={<Navigate to="login" replace />}
      />

      {/* Student Login */}
      <Route
        path="login"
        element={<StudentLogin />}
      />

      {/* Student Profile */}
      <Route
        path="profile"
        element={<StudentProfile />}
      />

      {/* Invalid Student Route */}
      <Route
        path="*"
        element={<Navigate to="login" replace />}
      />
    </Routes>
  );
}

import { Cabinet, Doctor } from "../models/index.js";
import { AppError } from "./errorHandler.js";

export async function requireDoctorAccess(req, _res, next) {
  try {
    const doctorId =
      req.params.doctorId || req.body.medecin || req.query.medecin;
    if (!doctorId) {
      throw new AppError(400, "Missing doctor identifier", "BAD_REQUEST");
    }

    const doctor = await Doctor.findById(doctorId)
      .select("_id user cabinet valide")
      .lean();
    if (!doctor) {
      throw new AppError(404, "Doctor not found", "NOT_FOUND");
    }

    const { id, role } = req.user;

    if (role === "admin") {
      req.doctor = doctor;
      return next();
    }

    if (role === "medecin" && doctor.user.toString() === id) {
      req.doctor = doctor;
      return next();
    }

    if (role === "secretaire") {
      const ownsCabinet = await Cabinet.exists({
        _id: doctor.cabinet,
        secretaires: id,
      });
      if (ownsCabinet) {
        req.doctor = doctor;
        return next();
      }
    }

    throw new AppError(
      403,
      "Not authorized for this doctor or cabinet",
      "FORBIDDEN",
    );
  } catch (err) {
    next(err);
  }
}

export function forbidConsultationNotes(req, _res, next) {
  if (req.user?.role !== "medecin") {
    return next(
      new AppError(
        403,
        "Consultation notes are reserved to the doctor",
        "FORBIDDEN",
      ),
    );
  }
  next();
}

import mongoose from "mongoose";

const patientSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    titulaire: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    dateNaissance: { type: Date, required: true },
    absences: [{ type: Date }],
  },
  { timestamps: true },
);

export default mongoose.model("Patient", patientSchema);

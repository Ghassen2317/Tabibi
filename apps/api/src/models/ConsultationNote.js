import mongoose from "mongoose";

const consultationNoteSchema = new mongoose.Schema(
  {
    appointment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Appointment",
      required: true,
      unique: true,
    },
    medecin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Doctor",
      required: true,
      index: true,
    },
    contenu: { type: String, required: true, trim: true },
  },
  { timestamps: true },
);

export default mongoose.model("ConsultationNote", consultationNoteSchema);

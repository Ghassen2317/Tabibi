import mongoose from "mongoose";

const doctorSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    specialite: { type: String, required: true, trim: true, index: true },
    numeroOrdre: { type: String, required: true, unique: true, trim: true },
    cabinet: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Cabinet",
      required: true,
      index: true,
    },
    tarif: { type: Number, required: true, min: 0 },
    langues: [{ type: String, trim: true }],
    conventionne: { type: Boolean, default: false, index: true },
    valide: { type: Boolean, default: false, index: true },
  },
  { timestamps: true },
);

export default mongoose.model("Doctor", doctorSchema);

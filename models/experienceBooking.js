const mongoose = require("mongoose");
const Schema = mongoose.Schema;

const experienceBookingSchema = new Schema({
    experience: {
        type: Schema.Types.ObjectId,
        ref: "Experience",
        required: true,
    },
    guest: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },
    date: {
        type: Date,
        required: true,
    },
    guestCount: {
        type: Number,
        required: true,
        min: 1,
        default: 1,
    },
    pricePerGuest: {
        type: Number,
        required: true,
        min: 0,
    },
    totalPrice: {
        type: Number,
        required: true,
        min: 0,
    },
    status: {
        type: String,
        enum: ["pending", "confirmed", "cancelled", "completed"],
        default: "confirmed",
    },
    specialRequests: {
        type: String,
        default: "",
    },
    reviewed: {
        type: Boolean,
        default: false,
    },
    createdAt: {
        type: Date,
        default: Date.now,
    },
});

experienceBookingSchema.index({ experience: 1, date: 1 });
experienceBookingSchema.index({ guest: 1 });
experienceBookingSchema.index({ status: 1 });

module.exports = mongoose.model("ExperienceBooking", experienceBookingSchema);

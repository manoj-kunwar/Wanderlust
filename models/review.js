const mongoose = require("mongoose");
const Schema = mongoose.Schema;

const reviewSchema = new Schema({
    rating: {
        type: Number,
        min: 1,
        max: 5,
        required: true,
    },
    cleanliness: {
        type: Number,
        min: 1,
        max: 5,
        default: 5,
    },
    location: {
        type: Number,
        min: 1,
        max: 5,
        default: 5,
    },
    communication: {
        type: Number,
        min: 1,
        max: 5,
        default: 5,
    },
    value: {
        type: Number,
        min: 1,
        max: 5,
        default: 5,
    },
    accuracy: {
        type: Number,
        min: 1,
        max: 5,
        default: 5,
    },
    comment: {
        type: String,
        required: true,
        trim: true,
    },
    verifiedStay: {
        type: Boolean,
        default: false,
    },
    listing: {
        type: Schema.Types.ObjectId,
        ref: "Listing",
    },
    booking: {
        type: Schema.Types.ObjectId,
        ref: "Booking",
    },
    author: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },
    createdAt: {
        type: Date,
        default: Date.now,
    },
});

reviewSchema.index({ listing: 1 });
reviewSchema.index({ author: 1 });

module.exports = mongoose.model("Review", reviewSchema);
const mongoose = require("mongoose");
const Schema = mongoose.Schema;

const experienceSchema = new Schema({
    title: {
        type: String,
        required: true,
        trim: true,
    },
    description: {
        type: String,
        required: true,
    },
    location: {
        type: String,
        required: true,
    },
    country: {
        type: String,
        required: true,
        default: "India",
    },
    price: {
        type: Number,
        required: true,
        min: 0,
    },
    duration: {
        type: String,
        default: "3 hours",
    },
    capacity: {
        type: Number,
        default: 10,
        min: 1,
    },
    image: {
        url: {
            type: String,
            default: "https://images.unsplash.com/photo-1521336575822-6da63fb45455?auto=format&fit=crop&w=1200&q=80",
        },
        filename: {
            type: String,
            default: "experience_img",
        },
    },
    host: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },
    category: {
        type: String,
        enum: [
            "adventure", "water-sports", "cooking", "city-tours",
            "hiking", "boat-tours", "photography", "workshops", "wellness"
        ],
        default: "adventure",
    },
    rating: {
        type: Number,
        default: 0,
    },
    reviewsCount: {
        type: Number,
        default: 0,
    },
    geometry: {
        type: {
            type: String,
            enum: ["Point"],
            default: "Point",
        },
        coordinates: {
            type: [Number],
            default: [73.8567, 15.2993],
        },
    },
    included: {
        type: [String],
        default: ["Expert local guide", "All necessary equipment", "Safety gear"],
    },
    createdAt: {
        type: Date,
        default: Date.now,
    },
});

experienceSchema.index({ title: "text", location: "text", category: 1 });
experienceSchema.index({ category: 1 });
experienceSchema.index({ price: 1 });

module.exports = mongoose.model("Experience", experienceSchema);

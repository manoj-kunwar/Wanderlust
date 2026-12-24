const mongoose = require("mongoose");
const Schema = mongoose.Schema;
const Review = require("./review.js");

const listingSchema = new Schema({
    title: {
        type: String,
        required: true,
        trim: true,
    },
    description: {
        type: String,
        default: "",
    },
    image: {
        url: {
            type: String,
            default: "https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=1200&q=80",
        },
        filename: {
            type: String,
            default: "listingimage",
        },
    },
    price: {
        type: Number,
        required: true,
        min: 0,
    },
    location: {
        type: String,
        required: true,
        trim: true,
    },
    country: {
        type: String,
        required: true,
        trim: true,
    },
    reviews: [
        {
            type: Schema.Types.ObjectId,
            ref: "Review",
        },
    ],
    owner: {
        type: Schema.Types.ObjectId,
        ref: "User",
    },
    geometry: {
        type: {
            type: String,
            enum: ["Point"],
            default: "Point",
        },
        coordinates: {
            type: [Number],
            default: [73.8567, 15.2993], // default coordinate fallback
        },
    },
    category: {
        type: String,
        enum: [
            "trending", "rooms", "iconic-cities", "mountains", "castles",
            "amazing-pools", "camping", "farms", "arctic", "domes", "boats",
            "adventure", "beach", "luxury", "budget", "family", "couples",
            "solo", "nature", "food"
        ],
        default: "trending",
    },
    guests: {
        type: Number,
        default: 2,
        min: 1,
    },
    bedrooms: {
        type: Number,
        default: 1,
        min: 0,
    },
    beds: {
        type: Number,
        default: 1,
        min: 1,
    },
    bathrooms: {
        type: Number,
        default: 1,
        min: 0,
    },
    amenities: {
        type: [String],
        default: ["Wifi", "Kitchen", "Free parking", "Air conditioning", "Dedicated workspace"],
    },
    ecoScore: {
        type: Number,
        default: 80,
        min: 0,
        max: 100,
    },
    ecoFeatures: {
        type: [String],
        default: ["Solar energy", "Water conservation", "Local organic produce", "Waste recycling"],
    },
    cancellationPolicy: {
        type: String,
        default: "Flexible — Free cancellation up to 48 hours before check-in",
    },
    houseRules: {
        type: [String],
        default: ["No smoking inside", "Quiet hours after 10 PM", "Self check-in available"],
    },
    safetyInfo: {
        type: [String],
        default: ["Smoke detector installed", "First aid kit on site", "Fire extinguisher present"],
    },
    blockedDates: {
        type: [Date],
        default: [],
    },
    isVerified: {
        type: Boolean,
        default: false,
    },
    status: {
        type: String,
        enum: ["active", "pending", "suspended"],
        default: "active",
    },
    createdAt: {
        type: Date,
        default: Date.now,
    },
});

listingSchema.virtual("host").get(function() {
    return this.owner;
});

listingSchema.index({ title: "text", location: "text", country: "text", description: "text" });
listingSchema.index({ category: 1 });
listingSchema.index({ price: 1 });
listingSchema.index({ owner: 1 });
listingSchema.index({ ecoScore: 1 });
listingSchema.index({ status: 1 });

listingSchema.post("findOneAndDelete", async (listing) => {
    if (listing) {
        await Review.deleteMany({ _id: { $in: listing.reviews } });
    }
});

module.exports = mongoose.model("Listing", listingSchema);
const mongoose = require("mongoose");
const Schema = mongoose.Schema;

const activitySchema = new Schema({
    time: {
        type: String,
        default: "09:00",
    },
    title: {
        type: String,
        required: true,
        trim: true,
    },
    description: {
        type: String,
        default: "",
    },
    category: {
        type: String,
        enum: ["stay", "activity", "food", "attraction", "transport", "relaxation"],
        default: "activity",
    },
    location: {
        type: String,
        default: "",
    },
    coordinates: {
        type: [Number],
        default: [], // [lng, lat]
    },
    cost: {
        type: Number,
        default: 0,
    },
    notes: {
        type: String,
        default: "",
    },
    isCompleted: {
        type: Boolean,
        default: false,
    },
    listing: {
        type: Schema.Types.ObjectId,
        ref: "Listing",
    },
    experience: {
        type: Schema.Types.ObjectId,
        ref: "Experience",
    },
    votes: [
        {
            type: Schema.Types.ObjectId,
            ref: "User",
        },
    ],
    comments: [
        {
            user: {
                type: Schema.Types.ObjectId,
                ref: "User",
            },
            text: {
                type: String,
                required: true,
                trim: true,
            },
            createdAt: {
                type: Date,
                default: Date.now,
            },
        },
    ],
});

const dayItinerarySchema = new Schema({
    day: {
        type: Number,
        required: true,
    },
    theme: {
        type: String,
        default: "",
    },
    activities: [activitySchema],
});

const voteOptionSchema = new Schema({
    category: {
        type: String,
        enum: ["Destination", "Accommodation", "Activities", "Restaurants"],
        default: "Activities",
    },
    title: {
        type: String,
        required: true,
        trim: true,
    },
    description: {
        type: String,
        default: "",
    },
    voters: [
        {
            type: Schema.Types.ObjectId,
            ref: "User",
        },
    ],
});

const tripCommentSchema = new Schema({
    user: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },
    text: {
        type: String,
        required: true,
        trim: true,
    },
    createdAt: {
        type: Date,
        default: Date.now,
    },
});

const tripSchema = new Schema({
    creator: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },
    title: {
        type: String,
        required: true,
        trim: true,
    },
    destination: {
        type: String,
        required: true,
        trim: true,
    },
    startDate: {
        type: Date,
    },
    endDate: {
        type: Date,
    },
    days: {
        type: Number,
        default: 3,
        min: 1,
    },
    travelers: {
        type: Number,
        default: 2,
        min: 1,
    },
    startingLocation: {
        type: String,
        default: "",
    },
    travelStyle: {
        type: String,
        default: "Balanced",
    },
    interests: {
        type: [String],
        default: [],
    },
    budget: {
        total: {
            type: Number,
            default: 25000,
        },
        currency: {
            type: String,
            default: "INR",
        },
        estimated: {
            type: Number,
            default: 0,
        },
        remaining: {
            type: Number,
            default: 0,
        },
        breakdown: {
            accommodation: { type: Number, default: 0 },
            transport: { type: Number, default: 0 },
            food: { type: Number, default: 0 },
            activities: { type: Number, default: 0 },
            miscellaneous: { type: Number, default: 0 },
        },
    },
    recommendedStay: {
        listing: {
            type: Schema.Types.ObjectId,
            ref: "Listing",
        },
        name: { type: String, default: "" },
        pricePerNight: { type: Number, default: 0 },
        location: { type: String, default: "" },
        rating: { type: Number, default: 0 },
        imageUrl: { type: String, default: "" },
    },
    itinerary: [dayItinerarySchema],
    isCollaborative: {
        type: Boolean,
        default: false,
    },
    members: [
        {
            user: {
                type: Schema.Types.ObjectId,
                ref: "User",
            },
            role: {
                type: String,
                enum: ["owner", "editor", "viewer"],
                default: "editor",
            },
            joinedAt: {
                type: Date,
                default: Date.now,
            },
        },
    ],
    votes: [voteOptionSchema],
    comments: [tripCommentSchema],
    preferences: {
        foodPreference: {
            type: String,
            default: "Any",
        },
        accommodationPreference: {
            type: String,
            default: "Any",
        },
        activityPreference: {
            type: String,
            default: "Balanced",
        },
    },
    weather: {
        summary: { type: String, default: "" },
        temp: { type: String, default: "" },
        forecast: { type: Array, default: [] },
    },
    createdAt: {
        type: Date,
        default: Date.now,
    },
});

tripSchema.index({ creator: 1 });
tripSchema.index({ "members.user": 1 });
tripSchema.index({ destination: 1 });

module.exports = mongoose.model("Trip", tripSchema);

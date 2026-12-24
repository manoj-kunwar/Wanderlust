const mongoose = require("mongoose");
const Schema = mongoose.Schema;

const wishlistSchema = new Schema({
    user: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },
    name: {
        type: String,
        required: true,
        trim: true,
        default: "My Favorites",
    },
    description: {
        type: String,
        default: "",
    },
    icon: {
        type: String,
        default: "❤️",
    },
    listings: [
        {
            type: Schema.Types.ObjectId,
            ref: "Listing",
        },
    ],
    isPublic: {
        type: Boolean,
        default: false,
    },
    createdAt: {
        type: Date,
        default: Date.now,
    },
});

wishlistSchema.index({ user: 1 });
wishlistSchema.index({ isPublic: 1 });

module.exports = mongoose.model("Wishlist", wishlistSchema);

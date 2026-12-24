const Experience = require("../models/experience");
const ExperienceBooking = require("../models/experienceBooking");
const Notification = require("../models/notification");
const mbxGeocoding = require('@mapbox/mapbox-sdk/services/geocoding');
const { responsiveImage } = require("../utils/images");
const mapToken = process.env.MAP_TOKEN;
const geocodingClient = mapToken ? mbxGeocoding({ accessToken: mapToken }) : null;

// Browse experiences with filters
module.exports.index = async (req, res) => {
    const { category, search, maxPrice } = req.query;
    let filter = {};

    if (category && category !== "all") {
        filter.category = category;
    }

    if (search && search.trim() !== "") {
        const regex = new RegExp(search.trim(), "i");
        filter.$or = [
            { title: regex },
            { location: regex },
            { description: regex }
        ];
    }

    if (maxPrice && !isNaN(Number(maxPrice))) {
        filter.price = { $lte: Number(maxPrice) };
    }

    // Cards don't render host details, so skip the extra populate/round-trip.
    const experiences = await Experience.find(filter)
        .sort({ createdAt: -1 })
        .lean();

    res.render("experiences/index", {
        experiences,
        category: category || "all",
        search: search || "",
        maxPrice: maxPrice || ""
    });
};

// Form to host a new experience
module.exports.renderNewForm = (req, res) => {
    res.render("experiences/new");
};

// Create experience
module.exports.createExperience = async (req, res) => {
    let geometry = { type: "Point", coordinates: [73.8567, 15.2993] };

    if (geocodingClient && req.body.experience.location) {
        try {
            let response = await geocodingClient.forwardGeocode({
                query: `${req.body.experience.location}, ${req.body.experience.country || 'India'}`,
                limit: 1
            }).send();
            if (response && response.body && response.body.features && response.body.features.length > 0) {
                geometry = response.body.features[0].geometry;
            }
        } catch (e) {
            console.log("Experience geocoding error:", e.message);
        }
    }

    let url = "https://images.unsplash.com/photo-1521336575822-6da63fb45455?auto=format&fit=crop&w=1200&q=80";
    let filename = "exp_default";

    if (typeof req.file !== "undefined") {
        url = req.file.path;
        filename = req.file.filename;
    } else if (req.body.experience.image && typeof req.body.experience.image === "string" && req.body.experience.image.trim() !== "") {
        url = req.body.experience.image.trim();
    }

    const exp = new Experience(req.body.experience);
    exp.host = req.user._id;
    exp.image = { url, filename };
    exp.geometry = geometry;
    exp.rating = 0;
    exp.reviewsCount = 0;

    if (typeof req.body.experience.included === "string") {
        exp.included = req.body.experience.included.split(",").map(i => i.trim()).filter(Boolean);
    }

    await exp.save();
    req.flash("success", "Your Experience is now live on Wanderlust!");
    res.redirect(`/experiences/${exp._id}`);
};

// View single experience
module.exports.showExperience = async (req, res) => {
    const { id } = req.params;
    const experience = await Experience.findById(id)
        .populate("host", "username isVerifiedHost")
        .lean();

    if (!experience) {
        req.flash("error", "Experience not found.");
        return res.redirect("/experiences");
    }

    const isHost = req.user && experience.host && experience.host._id.equals(req.user._id);

    const heroUrl = (experience.image && experience.image.url)
        ? experience.image.url
        : "https://images.unsplash.com/photo-1502680390469-be75c86b636f?auto=format&fit=crop&w=1600&q=80";
    res.locals.preloadImage = responsiveImage(heroUrl, {
        widths: [640, 960, 1400],
        sizes: "(max-width: 991px) 100vw, 960px",
        quality: 68,
    });

    res.render("experiences/show", {
        experience,
        isHost,
        mapToken: process.env.MAP_TOKEN || ""
    });
};

// Book an experience (creates persistent ExperienceBooking)
module.exports.bookExperience = async (req, res) => {
    const { id } = req.params;
    const { guests, date, specialRequests } = req.body;

    const experience = await Experience.findById(id).populate("host");
    if (!experience) {
        req.flash("error", "Experience not found.");
        return res.redirect("/experiences");
    }

    const guestCount = Math.max(1, Number(guests) || 1);
    const bookingDate = date ? new Date(date) : new Date();
    const totalPrice = experience.price * guestCount;

    // Create persistent ExperienceBooking record
    const expBooking = new ExperienceBooking({
        experience: experience._id,
        guest: req.user._id,
        date: bookingDate,
        guestCount,
        pricePerGuest: experience.price,
        totalPrice,
        status: "confirmed",
        specialRequests: specialRequests || "",
    });

    await expBooking.save();

    // Send notifications to host and traveler
    await Notification.create({
        user: experience.host._id,
        sender: req.user._id,
        title: "New Experience Booking! 🎒",
        message: `${req.user.username} booked "${experience.title}" for ${guestCount} guest(s).`,
        link: `/host/bookings`,
        type: "booking"
    });

    await Notification.create({
        user: req.user._id,
        sender: experience.host._id,
        title: "Experience Confirmed! ✨",
        message: `Your reservation for "${experience.title}" on ${bookingDate.toLocaleDateString()} is confirmed!`,
        link: `/trips`,
        type: "booking"
    });

    req.flash("success", `You're going! Successfully booked "${experience.title}" for ₹${totalPrice.toLocaleString("en-IN")}. View your voucher in My Trips.`);
    res.redirect("/trips");
};

// Edit experience form
module.exports.renderEditForm = async (req, res) => {
    const { id } = req.params;
    const experience = await Experience.findById(id);

    if (!experience) {
        req.flash("error", "Experience not found.");
        return res.redirect("/experiences");
    }

    if (!experience.host.equals(req.user._id)) {
        req.flash("error", "You do not have permission to edit this experience.");
        return res.redirect(`/experiences/${id}`);
    }

    res.render("experiences/edit", { experience });
};

// Update experience
module.exports.updateExperience = async (req, res) => {
    const { id } = req.params;
    const experience = await Experience.findById(id);

    if (!experience) {
        req.flash("error", "Experience not found.");
        return res.redirect("/experiences");
    }

    if (!experience.host.equals(req.user._id)) {
        req.flash("error", "You do not have permission to edit this experience.");
        return res.redirect(`/experiences/${id}`);
    }

    Object.assign(experience, req.body.experience);

    if (typeof req.file !== "undefined") {
        experience.image = { url: req.file.path, filename: req.file.filename };
    }

    if (typeof req.body.experience.included === "string") {
        experience.included = req.body.experience.included.split(",").map(i => i.trim()).filter(Boolean);
    }

    await experience.save();
    req.flash("success", "Experience updated!");
    res.redirect(`/experiences/${id}`);
};

// Delete experience
module.exports.destroy = async (req, res) => {
    const { id } = req.params;
    const experience = await Experience.findById(id);

    if (!experience) {
        req.flash("error", "Experience not found.");
        return res.redirect("/experiences");
    }

    if (!experience.host.equals(req.user._id)) {
        req.flash("error", "You do not have permission to delete this experience.");
        return res.redirect(`/experiences/${id}`);
    }

    await Experience.findByIdAndDelete(id);
    req.flash("success", "Experience deleted successfully.");
    res.redirect("/host/experiences");
};

const Notification = require("../models/notification");

module.exports.index = async (req, res) => {
    const notifications = await Notification.find({ user: req.user._id })
        .populate("sender")
        .sort({ createdAt: -1 });

    res.render("notifications/index", { notifications });
};

module.exports.markAsRead = async (req, res) => {
    const { id } = req.params;
    const notification = await Notification.findOne({ _id: id, user: req.user._id });

    if (notification) {
        notification.read = true;
        await notification.save();
        return res.redirect(notification.link || "/notifications");
    }

    res.redirect("/notifications");
};

module.exports.markAllRead = async (req, res) => {
    await Notification.updateMany(
        { user: req.user._id, read: false },
        { $set: { read: true } }
    );

    req.flash("success", "All notifications marked as read.");
    res.redirect("/notifications");
};

module.exports.clearAll = async (req, res) => {
    await Notification.deleteMany({ user: req.user._id });
    req.flash("success", "Notification inbox cleared.");
    res.redirect("/notifications");
};

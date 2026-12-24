const Message = require("../models/message");
const User = require("../models/user");
const Listing = require("../models/listing");
const Notification = require("../models/notification");

// Inbox of conversations
module.exports.index = async (req, res) => {
    // Find all messages where user is sender or recipient
    const messages = await Message.find({
        $or: [{ sender: req.user._id }, { recipient: req.user._id }]
    })
        .populate("sender")
        .populate("recipient")
        .populate("listing")
        .sort({ createdAt: -1 });

    // Group into conversations by conversationId
    const conversationsMap = new Map();
    messages.forEach(msg => {
        if (!conversationsMap.has(msg.conversationId)) {
            const otherUser = msg.sender._id.equals(req.user._id) ? msg.recipient : msg.sender;
            conversationsMap.set(msg.conversationId, {
                conversationId: msg.conversationId,
                otherUser,
                listing: msg.listing,
                lastMessage: msg,
                unreadCount: (!msg.read && msg.recipient._id.equals(req.user._id)) ? 1 : 0
            });
        } else {
            const conv = conversationsMap.get(msg.conversationId);
            if (!msg.read && msg.recipient._id.equals(req.user._id)) {
                conv.unreadCount += 1;
            }
        }
    });

    const conversations = Array.from(conversationsMap.values());
    res.render("messages/index", { conversations });
};

// View single conversation thread with strict participant verification
module.exports.showConversation = async (req, res) => {
    const { conversationId } = req.params;

    const messages = await Message.find({ conversationId })
        .populate("sender")
        .populate("recipient")
        .populate("listing")
        .sort({ createdAt: 1 });

    if (messages.length === 0) {
        req.flash("error", "Conversation not found.");
        return res.redirect("/messages");
    }

    // Verify logged-in user is an active participant in this conversation
    const isParticipant = messages.some(
        m => (m.sender && m.sender._id.equals(req.user._id)) ||
             (m.recipient && m.recipient._id.equals(req.user._id))
    );

    if (!isParticipant) {
        req.flash("error", "Access denied. You are not a participant in this conversation.");
        return res.redirect("/messages");
    }

    // Mark messages sent to current user as read
    await Message.updateMany(
        { conversationId, recipient: req.user._id, read: false },
        { $set: { read: true } }
    );

    const firstMsg = messages[0];
    const otherUser = firstMsg.sender._id.equals(req.user._id) ? firstMsg.recipient : firstMsg.sender;
    const listing = messages.find(m => m.listing)?.listing || null;

    res.render("messages/show", {
        conversationId,
        messages,
        otherUser,
        listing
    });
};

// Start or send message
module.exports.sendMessage = async (req, res) => {
    const { recipientId, listingId, text, conversationId } = req.body;

    if (!text || text.trim() === "") {
        req.flash("error", "Message cannot be empty.");
        return res.redirect(conversationId ? `/messages/${conversationId}` : "/messages");
    }

    const recipient = await User.findById(recipientId);
    if (!recipient) {
        req.flash("error", "Recipient not found.");
        return res.redirect("/messages");
    }

    // If conversationId provided, verify sender was already participant or creating new
    let convId = conversationId;
    if (!convId) {
        const ids = [req.user._id.toString(), recipient._id.toString()].sort();
        convId = `conv_${ids[0]}_${ids[1]}`;
    }

    const newMsg = new Message({
        conversationId: convId,
        sender: req.user._id,
        recipient: recipient._id,
        listing: listingId || null,
        text: text.trim()
    });

    await newMsg.save();

    // Create notification for recipient
    await Notification.create({
        user: recipient._id,
        sender: req.user._id,
        title: `New message from ${req.user.username} 💬`,
        message: text.length > 60 ? `${text.substring(0, 60)}...` : text,
        link: `/messages/${convId}`,
        type: "message"
    });

    res.redirect(`/messages/${convId}`);
};

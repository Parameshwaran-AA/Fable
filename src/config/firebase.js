const admin = require("firebase-admin");

const initFirebase = () => {
  if (admin.apps.length) return admin;

  try {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
      }),
    });
    console.log("✅ Firebase Admin initialized");
  } catch (err) {
    console.error("❌ Firebase init error:", err.message);
  }

  return admin;
};

const getFirebase = () => admin;

// Send push notification to a user's devices
const sendNotification = async (fcmToken, title, body, data = {}) => {
  try {
    await admin.messaging().send({
      token: fcmToken,
      notification: { title, body },
      data,
    });
  } catch (err) {
    console.error("Push notification error:", err.message);
  }
};

// Send notification to a topic (e.g. all followers of an author)
const sendTopicNotification = async (topic, title, body, data = {}) => {
  try {
    await admin.messaging().send({
      topic,
      notification: { title, body },
      data,
    });
  } catch (err) {
    console.error("Topic notification error:", err.message);
  }
};

module.exports = initFirebase;
module.exports.getFirebase = getFirebase;
module.exports.sendNotification = sendNotification;
module.exports.sendTopicNotification = sendTopicNotification;

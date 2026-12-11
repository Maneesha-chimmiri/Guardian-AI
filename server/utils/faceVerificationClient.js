// Calls the ML service's face-match endpoint (Feature 3). Unlike
// crimeMatcher.js's similarity check - which fails OPEN to "no match" since a
// missed merge is low-stakes - this fails CLOSED: if the ML service is
// unreachable, the caller must NOT treat that as a pass. It returns
// available:false so policeVerificationController.js can leave the
// application 'pending' for manual admin review instead of silently
// approving an unverified face.
const axios = require('axios');

const verifyFaceMatch = async (idCardImage, selfieImage) => {
  try {
    const { data } = await axios.post(
      `${process.env.ML_SERVICE_URL}/face/verify`,
      { id_card_image: idCardImage, selfie_image: selfieImage },
      { timeout: 15000 }
    );
    return { available: true, match: data.match, score: data.score, error: data.error || null };
  } catch (err) {
    console.error('[faceVerificationClient] face verification service unavailable:', err.message);
    return { available: false, match: false, score: null, error: 'service_unavailable' };
  }
};

module.exports = { verifyFaceMatch };
